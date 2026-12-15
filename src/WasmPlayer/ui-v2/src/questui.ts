// QuestUI on v2: the 610 UI contract (contract.ts, docs/ui-v2-contract.md).
//
// Every member exists, because 610 Core calls whichever it needs. Calls describe intent, and
// unknown names are ignored.

import type { QuestUIContract, QuestUIMap } from './contract';
import { renderCompass, updateExitStrip } from './compass';
import type { StatusAttribute } from './contract';
import { setStatusAttributes } from './status';
import { sendCommand, sendEvent } from './engine';
import { mapCall, setMapPosition } from './map';
import { addVimeo, addYouTube } from './media';
import { textEffect } from './text-effects';
import { transcript } from './transcript';
import { setPictureFrame } from './picture-frame';
import { addPane, setCommands, setPaneContent, setPaneLabel, setPaneOrder } from './panes';
import { player } from './player';
import { emit, off, on, state } from './state';
import { lists } from './lists';

// Each member is passed on to the map's renderer by name (map.ts), with its arguments as they came.
const forward = (name: string) => (...args: unknown[]): void => mapCall(name, args);

const map: QuestUIMap = {
    show: forward('show'),
    respondToClicks: forward('respondToClicks'),
    setInteractive: forward('setInteractive'),
    setScale: forward('setScale'),
    setZoom: forward('setZoom'),
    setBackground: forward('setBackground'),
    setCentre: forward('setCentre'),
    drawBox: forward('drawBox'),
    drawLabel: forward('drawLabel'),
    drawPlayer: forward('drawPlayer'),
    drawLine: forward('drawLine'),
    drawArrow: forward('drawArrow'),
    drawSquare: forward('drawSquare'),
    drawShape: forward('drawShape'),
    addShapePoint: forward('addShapePoint'),
    drawImage: forward('drawImage'),
    drawSvg: forward('drawSvg'),
    loadSvg: forward('loadSvg'),
    drawGridLines: forward('drawGridLines'),
    showCustomLayer: forward('showCustomLayer'),
    clearCustomLayer: forward('clearCustomLayer'),
    removeDrawing: forward('removeDrawing'),
    clearAllLayers: forward('clearAllLayers'),
    setLevel: forward('setLevel'),
};

// ASL lists and dictionaries arrive as JSON values, but an author's JS may pass a JSON string.
function parsed<T>(value: T | string): T {
    return typeof value === 'string' ? JSON.parse(value) as T : value;
}

export function setLocation(text: string): void {
    const location = text ?? '';
    player()?.setLocation(location);
    emit('locationChanged', { location });
}

export function setInterfaceString(name: string, text: string): void {
    state.interfaceStrings.set(name, text);
    // Core sends the per-list wording after this, so this coming later is a game's own text, for
    // both lists.
    if (name === 'EmptyListLabel') {
        state.interfaceStrings.delete('InventoryEmptyLabel');
        state.interfaceStrings.delete('PlacesObjectsEmptyLabel');
    }
    setPaneLabel(name, text);
    if (name === 'InButtonLabel' || name === 'OutButtonLabel' || name === 'CompassLabel') renderCompass();
    if (name === 'TypeHereLabel') player()?.commandBar?.updatePlaceholder();
    if (name === 'ContinueLabel') player()?.commandBar?.updateContinueLabel();
}

/** Both QuestUI.setCompassDirections and the adapter's: a list, or legacy's ";"-separated string. */
export function setCompassDirections(list: string[] | string): void {
    state.compassDirections = Array.isArray(list) ? list.map(String) : String(list ?? '').split(';');
    renderCompass();
}

export const QuestUI: QuestUIContract = {
    // Engine
    sendCommand,
    sendEvent,
    restart: () => window.RestartGame?.(),

    // Output
    addText: (html) => player()?.output?.addText(String(html)),
    clearScreen: () => player()?.output?.clearScreen(),
    setAlignment: (align) => void player()?.output?.setAlignment(String(align)),
    startSection: (name) => player()?.output?.startSection(String(name)),
    endSection: (name) => player()?.output?.endSection(String(name)),
    hideSection: (name) => player()?.output?.hideSection(String(name)),
    disableSection: (name) => player()?.output?.disableSection(String(name)),
    disableCommandLinks: () => player()?.output?.disableCommandLinks(),
    updateLinks: (kind, data) => player()?.updateLinks(String(kind), parsed(data as object | string)),
    scrollToEnd: () => player()?.output?.scrollToEnd(),
    addYouTube: (id) => addYouTube(String(id ?? '')),
    addVimeo: (id) => addVimeo(String(id ?? '')),
    textEffect: (kind, ...args) => textEffect(String(kind), args),

    // Layout and panes
    setVisible: (part, visible) => player()?.setVisible(String(part), !!visible),
    setPaneOrder: (parts) => setPaneOrder(parsed(parts as string[] | string)),
    setLayoutPreset: (name, narrow) => player()?.setLayoutPreset(String(name), narrow == null ? undefined : String(narrow)),
    setMapPosition: (position) => setMapPosition(String(position ?? '')),
    setPictureFrame: (html) => setPictureFrame(String(html ?? '')),
    setInterfaceString,
    setCompassDirections: (list) => setCompassDirections(parsed(list as string[] | string)),
    setLocation,
    setStatusAttributes: (items) => setStatusAttributes(parsed<StatusAttribute[]>(items)),

    // Theming
    setTokens: (tokens) => player()?.setTokens(parsed(tokens) ?? {}),
    setCommandBarStyle: (css) => player()?.commandBar?.setStyle(String(css ?? '')),
    setCommandBarPreset: (name) => player()?.commandBar?.setPreset(String(name ?? '')),
    setCommandPrompt: (text) => player()?.commandBar?.setPrompt(String(text ?? '')),
    addStylesheet: (url) => addExternalStylesheet(String(url)),

    map,
    transcript,

    // Author hooks
    addPane: (id, title, html) => addPane(String(id), title == null ? undefined : String(title), html == null ? undefined : String(html)),
    setPaneContent: (id, html) => setPaneContent(String(id), String(html ?? '')),
    setCommands: (list) => setCommands(list),
    setCommandsInExitStrip: (on) => {
        state.commandsInExitStrip = !!on;
        updateExitStrip();
    },
    setAutoScroll: (on) => {
        state.autoScroll = !!on;
    },
    setContinueOnClick: (on) => {
        state.continueOnClick = !!on;
    },
    fadePreviousOutput: (enabled) => {
        state.fadePreviousOutput = !!enabled;
        if (!state.fadePreviousOutput) player()?.output?.clearPreviousOutputFade();
    },
    setCommandPlaceholder: (text) => {
        state.commandPlaceholder = text == null ? null : String(text);
        player()?.commandBar?.updatePlaceholder();
    },
    setMapInteractive: (on) => mapCall('setInteractive', [on]),
    lists,
    on,
    off,
};
