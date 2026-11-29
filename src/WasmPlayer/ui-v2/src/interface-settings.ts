// An ASL 700 game's interface settings, applied to v2 (docs/asl-700.md, Semantic output).
//
// A 6.x game's own Core turns its settings into v2's tokens and calls QuestUI itself (Core.aslx's
// InitInterface, and CoreOutput.aslx's InitTextDefaults, AddAccentToken, AddSurfaceTokens and
// AddMenuTokens). That Core is frozen into each published game, so it can't follow v2 when v2
// changes its tokens. An ASL 700 game's Core sends its `interface` element's settings as data
// instead, under the same names as 6.x's game attributes, and this is the v2 part of those
// functions, ported, so v2 decides how to show them. 6.x games are unchanged.
//
// Not ported, since ASL 700 has no legacy UI: the classic interface's branches (classicinterface,
// panestheme). Not yet: settings that name a file in the game (backgroundimage, locationbarimage,
// fontfiles), the map, mid-game colour changes (6.x's uidefaults and midgamebackground), themes,
// and InitUserInterface.

import { QuestUI } from './questui';

type Settings = Record<string, unknown>;

/** Token names this sent last time, so ones a changed setting no longer gives are unset. */
let lastTokens = new Set<string>();
/** Web fonts already added, so a change to another setting doesn't add one again. */
let loadedWebFonts = new Set<string>();

export function resetInterfaceSettings(): void {
    lastTokens = new Set();
    loadedWebFonts = new Set();
}

export function applyInterfaceSettings(s: Settings): void {
    // 6.x's GetColourAttribute: a setting's text, trimmed, or "" when it isn't text.
    const str = (name: string) => (typeof s[name] === 'string' ? (s[name] as string).trim() : '');
    const bool = (name: string) => s[name] === true;
    const num = (name: string) => (typeof s[name] === 'number' ? (s[name] as number) : 0);
    const valueOr = (value: string, fallback: string) => (value.length === 0 ? fallback : value);
    const isDefaultColour = (colour: string, def: string) => colour === '' || colour.toLowerCase() === def;

    const tokens: Record<string, string> = {};
    // 6.x's AddUIToken: a value the game doesn't set is left out, so the UI keeps its own.
    const add = (name: string, value: string) => {
        if (value.length > 0) tokens[name] = value;
    };

    // GetCurrentFontFamily, and the defaults InitTextDefaults records.
    const fontFamily = str('defaultwebfont') ? `'${str('defaultwebfont')}', ${str('defaultfont')}` : str('defaultfont');
    const defaults = {
        font: fontFamily,
        fontsize: num('defaultfontsize') > 0 ? String(num('defaultfontsize')) : '',
        foreground: str('defaultforeground'),
        linkforeground: str('defaultlinkforeground'),
    };

    // HasDefaultColours, HasLightOnlyColours, HasDarkColours, HasSurfaceColours and HasOwnColours.
    const hasDefaultColours = isDefaultColour(defaults.foreground.toLowerCase(), 'black')
        && isDefaultColour(defaults.linkforeground.toLowerCase(), 'blue')
        && isDefaultColour(str('defaultbackground').toLowerCase(), 'white');
    const lightOnly = (name: string, dark: string) => str(name).length > 0 && str(dark).length === 0;
    const hasLightOnlyColours = bool('colourblend') || lightOnly('marginscolour', 'darkmarginscolour')
        || lightOnly('customlocationcolour', 'darkcustomlocationcolour')
        || lightOnly('customlocationtextcolour', 'darkcustomlocationtextcolour');
    const dark = !hasLightOnlyColours && str('darkbackground').length > 0;
    const hasSurfaceColours = bool('colourblend') || str('marginscolour').length > 0
        || str('customlocationcolour').length > 0 || str('customlocationtextcolour').length > 0;
    const hasOwnColours = !hasDefaultColours || bool('setbackgroundopacity') || hasSurfaceColours;

    // FormatTextStyle, for the command bar (GetCommandBarFormat): in full, since an input doesn't
    // inherit the page's font.
    const textStyle = (colour: string) => {
        let style = '';
        if (defaults.font) style += `font-family:${defaults.font};`;
        if (colour) style += `color:${colour};`;
        if (num('defaultfontsize') > 0) style += `font-size:${num('defaultfontsize')}pt;`;
        return style;
    };
    const commandBarFormat = () => {
        const foreground = str('defaultforeground');
        const background = str('defaultbackground');
        if ((isDefaultColour(foreground.toLowerCase(), 'black') && isDefaultColour(background.toLowerCase(), 'white') && !hasOwnColours)
            || (dark && foreground === defaults.foreground)) {
            return textStyle('');
        }
        return `${textStyle(valueOr(foreground, 'Black'))};background:${valueOr(background, 'White')}`;
    };

    // ── InitInterface ──
    if (bool('setcustomwidth')) add('--qv-output-width', `${num('customwidth')}px`);
    if (bool('setcustompadding')) {
        add('--qv-padding-top', `${num('custompaddingtop')}px`);
        add('--qv-padding-bottom', `${num('custompaddingbottom')}px`);
        add('--qv-padding-left', `${num('custompaddingleft')}px`);
        add('--qv-padding-right', `${num('custompaddingright')}px`);
    }
    if (Array.isArray(s.compassdirections)) QuestUI.setCompassDirections(s.compassdirections.map(String));
    // The UI's labels in the game's language, as InitInterface's setInterfaceString calls give them.
    if (s.strings && typeof s.strings === 'object') {
        for (const [name, text] of Object.entries(s.strings as Record<string, unknown>)) QuestUI.setInterfaceString(name, String(text ?? ''));
    }
    // The web font, from Google Fonts as 6.x's engine loads it (WorldModel.GetExternalStylesheets).
    const webFont = str('defaultwebfont');
    if (webFont && !loadedWebFonts.has(webFont)) {
        loadedWebFonts.add(webFont);
        QuestUI.addStylesheet(`https://fonts.googleapis.com/css?family=${webFont.replace(/ /g, '+')}`);
    }

    // AddMenuTokens
    if (!isDefaultColour(str('menubackground').toLowerCase(), 'white') || !isDefaultColour(str('menuforeground').toLowerCase(), 'black')
        || !isDefaultColour(str('menuhoverbackground').toLowerCase(), 'lightgrey') || !isDefaultColour(str('menuhoverforeground').toLowerCase(), 'black')) {
        add('--qv-menu-bg', valueOr(str('menubackground'), 'White'));
        add('--qv-menu-fg', valueOr(str('menuforeground'), 'Black'));
        add('--qv-menu-hover-bg', valueOr(str('menuhoverbackground'), 'LightGrey'));
        add('--qv-menu-hover-fg', valueOr(str('menuhoverforeground'), 'Black'));
    }
    // Quest 5's Arial at 9pt, which most older games store, counts as unset.
    const menuFont = str('menufont').toLowerCase() === 'arial' ? '' : str('menufont');
    add('--qv-menu-font', menuFont);
    if (num('menufontsize') > 0 && num('menufontsize') !== 9) add('--qv-menu-font-size', `${num('menufontsize')}pt`);

    add('--qv-font-ui', str('interfacefont'));
    if (num('interfacefontsize') > 0) add('--qv-font-size-ui', `${num('interfacefontsize')}pt`);
    if (s.underlinehyperlinks === false) add('--qv-link-decoration', 'none');
    QuestUI.setCommandBarStyle(commandBarFormat());
    QuestUI.setVisible('command-bar', s.showcommandbar !== false);

    // ── InitTextDefaults, with AddAccentToken ──
    const suffix = dark ? '-light' : '';
    let accent = str('accentcolour');
    if (hasOwnColours) {
        add(`--qv-bg${suffix}`, valueOr(str('defaultbackground'), 'White'));
        add(`--qv-text${suffix}`, valueOr(defaults.foreground, 'Black'));
        add(`--qv-link${suffix}`, valueOr(defaults.linkforeground, 'Blue'));
        if (accent === '') accent = valueOr(defaults.linkforeground, 'Blue');
    }
    const darkAccent = dark ? valueOr(str('darkaccentcolour'), str('darklinkforeground')) : '';
    if (darkAccent === '') {
        add('--qv-accent', accent);
    } else {
        add('--qv-accent-light', accent);
        add('--qv-accent-dark', darkAccent);
    }
    if (dark) {
        add('--qv-bg-dark', str('darkbackground'));
        add('--qv-text-dark', str('darkforeground'));
        add('--qv-link-dark', str('darklinkforeground'));
    }
    add('--qv-font-body', defaults.font);
    if (defaults.fontsize) add('--qv-font-size', `${defaults.fontsize}pt`);

    // ── AddSurfaceTokens, with AddSchemeToken: the margins, border and location bar ──
    const schemeToken = (name: string, attribute: string, darkAttribute: string, prefix: string) => {
        const light = str(attribute);
        if (dark) {
            const darkValue = valueOr(str(darkAttribute), light);
            if (light) add(`${name}-light`, prefix + light);
            if (darkValue) add(`${name}-dark`, prefix + darkValue);
        } else if (light) {
            add(name, prefix + light);
        }
    };
    schemeToken('--qv-page-bg', 'marginscolour', 'darkmarginscolour', '');
    schemeToken('--qv-border-colour', 'bordercolour', 'darkbordercolour', '');
    schemeToken('--qv-status-bg', 'customlocationcolour', 'darkcustomlocationcolour', '');
    schemeToken('--qv-status-fg', 'customlocationtextcolour', 'darkcustomlocationtextcolour', '');
    schemeToken('--qv-status-border', 'customlocationbordercolour', 'darkcustomlocationbordercolour', '1px solid ');

    // ── The rest of InitInterface ──
    QuestUI.setVisible('location', s.showlocation !== false);
    if (bool('turnoffcompass')) QuestUI.setVisible('compass', false);
    if (bool('turnoffinventory')) QuestUI.setVisible('inventory', false);
    if (bool('turnoffplacesandobjects')) QuestUI.setVisible('objects', false);
    if (bool('statusandcompassattop')) QuestUI.setPaneOrder(['commands', 'customstatus', 'status', 'compass']);
    if (s.showpanes !== false && bool('commandpane')) QuestUI.setVisible('commands', true);
    if (s.showpanes !== false && bool('customstatuspane')) QuestUI.setVisible('customstatus', true);
    if (bool('colourblend')) {
        add('--qv-bg-blend-top', str('colourblendtop'));
        add('--qv-bg-blend-bottom', str('colourblendbottom'));
    }
    if (bool('borderlesscursor')) {
        QuestUI.setCommandBarPreset('borderless');
        // The typed command matches the game's text, unless it follows the scheme with dark colours too.
        if (hasOwnColours && !dark) add('--qv-command-fg', valueOr(str('defaultforeground'), 'Black'));
        QuestUI.setCommandPrompt(typeof s.commandcursor === 'string' ? s.commandcursor : '>');
    } else if (bool('shadowbox')) {
        QuestUI.setCommandBarPreset('shadow');
    }

    // Unset what the last settings gave and these don't.
    const all: Record<string, string> = {};
    for (const name of lastTokens) if (!(name in tokens)) all[name] = '';
    Object.assign(all, tokens);
    lastTokens = new Set(Object.keys(tokens));
    QuestUI.setTokens(all);

    if (s.showborder === false) QuestUI.setVisible('border', false);
    QuestUI.setVisible('panes', s.showpanes !== false);
    // sidepanes, nopanes or bottombar, for every width or for wide ones with another for narrow ones.
    const wide = str('layoutpreset');
    const narrow = str('narrowlayoutpreset');
    if (wide || narrow) QuestUI.setLayoutPreset(wide || 'sidepanes', narrow || wide || 'sidepanes');
}
