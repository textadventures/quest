// Loaded into the Electron app's main process before the app itself (lib/electron.mjs
// passes it with `-r`), so a local e2e run stays out of the way of whatever the person
// running it is doing: every spec launches the app at least once, and each launch would
// otherwise put a window in front of them and take focus.
//
// - On macOS the app becomes an accessory app: no Dock icon, and it isn't made the
//   active app just for launching.
// - Every window is created hidden, made fully transparent and click-through, and then
//   shown without being activated. It still counts as shown, so pages render, run
//   timers and animation frames as usual (backgroundThrottling is off to make sure),
//   and Playwright drives them over CDP, which doesn't need the window to be seen or
//   focused. Transparency works on macOS and Windows; on Linux (CI runs under xvfb)
//   only the focus part applies.
// - show() and focus() don't activate the app, so the app's own focusEditorWindow
//   (main.ts) can't bring a window forward either. On Windows, maximize() (which the
//   app calls to restore a maximized window) can still activate one, but it stays
//   transparent and click-through.
//
// QV_E2E_FOREGROUND=1 skips all this (lib/electron.mjs doesn't load the file), to
// watch a run.
const Module = require('node:module');
const electron = require('electron');
const { app, BrowserWindow } = electron;

if (process.platform === 'darwin') {
    app.setActivationPolicy('accessory');
}

BrowserWindow.prototype.show = BrowserWindow.prototype.showInactive;
BrowserWindow.prototype.focus = function focus() {};

function hide(win) {
    win.setOpacity(0);
    win.setIgnoreMouseEvents(true);
}

class BackgroundWindow extends BrowserWindow {
    constructor(options = {}) {
        const show = options.show !== false;
        super(withBackgroundOptions(options));
        hide(this);
        if (show) this.showInactive();
    }

    // The app's `instanceof BrowserWindow` checks see this class, and have to stay true
    // for the windows Electron makes itself (window.open), which are plain BrowserWindows.
    static [Symbol.hasInstance](value) {
        return value instanceof BrowserWindow;
    }
}
// BrowserWindow.getAllWindows() and friends only count a window whose
// constructor.name is 'BrowserWindow', so the subclass has to keep that name.
Object.defineProperty(BackgroundWindow, 'name', { value: 'BrowserWindow' });

function withBackgroundOptions(options) {
    return {
        ...options,
        show: false,
        skipTaskbar: true,
        webPreferences: { ...options.webPreferences, backgroundThrottling: false },
    };
}

// Windows a page opens with window.open() are made inside Electron, which doesn't go
// through require('electron'). So every "allow" answer from a window-open handler gets
// the same options, which open the window hidden, and the opener's did-create-window
// (which Electron emits right after making that window) makes it transparent and shows
// it without activating it, unless the handler or the page asked for it hidden.
const wantsShow = new WeakMap(); // opener webContents -> its last allowed window's show
function patchWindowOpenHandler(proto) {
    const original = proto.setWindowOpenHandler;
    proto.setWindowOpenHandler = function (handler) {
        if (typeof handler !== 'function') return original.call(this, handler);
        return original.call(this, (details) => {
            const result = handler(details);
            if (result?.action !== 'allow') return result;
            const options = result.overrideBrowserWindowOptions ?? {};
            const featureHidden = /(^|,)\s*show\s*=\s*(no|0|false)\s*(,|$)/i.test(details.features ?? '');
            wantsShow.set(this, options.show ?? !featureHidden);
            return { ...result, overrideBrowserWindowOptions: withBackgroundOptions(options) };
        });
    };
}
app.on('web-contents-created', (_event, contents) => {
    const proto = Object.getPrototypeOf(contents);
    if (!Object.hasOwn(proto, '__qvBackgroundPatched')) {
        proto.__qvBackgroundPatched = true;
        patchWindowOpenHandler(proto);
    }
    contents.on('did-create-window', (win) => {
        hide(win);
        if (wantsShow.get(contents) !== false) win.showInactive();
        wantsShow.delete(contents);
    });
});

// The app reads BrowserWindow off require('electron') where it uses it, so handing it
// a view of the module whose BrowserWindow is the subclass covers every window it makes.
const backgroundElectron = new Proxy(electron, {
    get: (target, name) => (name === 'BrowserWindow' ? BackgroundWindow : Reflect.get(target, name)),
});
const load = Module._load;
Module._load = function (request, ...rest) {
    return request === 'electron' ? backgroundElectron : load.call(this, request, ...rest);
};
