// The editor's map of a text adventure (issue #2917): the whole game, laid out without playing it
// (layout.ts), drawn by the player's SVG map renderer (renderer.ts) as the player would see it,
// with what only the editor shows on top: names for rooms with no label, hidden exits, rooms that
// overlap, where a disagreeing exit would put a room, and the selected room. Clicking a room
// selects it. Rooms and exits can be added on it (see below), but moving rooms waits for QV7.
//
// It shows one level at a time, as the player's map does, with the rest faded, and the editor's
// own drawing only on the level shown, so names on other levels don't pile up. The host gives
// the choice of level its own controls (levels, setLevel), and its own styles for the map's
// classes (v2.css has the player's). The editor-only drawing takes its colours from these
// custom properties, where set: --qv-map-name, --qv-map-hidden-exit, --qv-map-warning and
// --qv-map-selection.
//
// Room names are drawn at the same size on screen whatever the zoom, so zooming in gives them
// more room: each is fitted to its room (fitLabel) again after the zoom changes, and hovering
// over a room shows its whole name.
//
// What's in each room (issue #3147) is listed under its name the same way, once the room is big
// enough on screen (fitObjects), and clicking one selects it (onSelectObject). Until then, or in a
// room with a label of its own or another room inside it, a count in its corner says how many
// there are, and hovering over it lists them, once the room is big enough for that. Scenery and hidden objects are muted, as the player
// doesn't see them listed, and characters are in bold.
//
// With options.editable, the author can add rooms and exits on it (issue #3142): the selected
// room has a handle on each side and corner with no exit yet, and a bar for up, down, in and out.
// Clicking one asks the host (onAddExit) to make an exit that way, to a new room or one that
// exists; dragging a side or corner handle onto another room connects the two (onConnect).
// Clicking an exit's line selects it (onSelectExit), and Delete, or the button beside it, asks
// the host to delete it (onDeleteExit). The handles are buttons, so they can be reached with Tab.
// It's topology only: moving rooms and changing exits' lengths wait for QV7 (#3138).

import { type ExitHandle, LEVEL_DIRECTIONS, exitHandles } from './editor-edits.ts';
import {
    type FittedObject, type Scene, type SceneContents, type SceneLine, type SceneOptions, type SceneRoom,
    PLAYER_BORDER, PLAYER_RADIUS, buildScene, exitAt, findReturnExit, fitLabel, fitObjects, levelBounds, objectAt, roomAt, sameBox,
} from './editor-scene.ts';
import type { Direction, MapData, MapObject } from './layout.ts';
import { createView } from './renderer.ts';
import type { MapView } from './types.ts';

export interface EditorMapStrings {
    map: string;
    zoomIn: string;
    zoomOut: string;
    /**
     * The tooltip on a room the player's map puts in a known place: where its top-left corner and
     * its middle are, in grid squares, for drawing on the map.
     */
    roomPosition(room: string, x: string, y: string, middleX: string, middleY: string): string;
    /** The tooltip on a room that overlaps another. */
    overlaps(room: string): string;
    /** The tooltip where an exit would put a room that's somewhere else. */
    exitConflict(room: string, from: string, direction: string): string;
    /** The tooltip on an exit and its return exit that don't match. */
    pairMismatch(from: string, direction: string, backFrom: string, backDirection: string): string;
    /** The tooltip where a room inside this one would put it, when it's somewhere else. */
    insideConflict(room: string, child: string): string;
    /** A direction's name, in the game's own words. */
    direction(direction: Direction): string;
    /** A handle that adds an exit, and a room, that way. */
    addExit(direction: string, room: string): string;
    /** A handle that adds an exit to the room already where a new room that way would go. */
    addExitTo(direction: string, room: string, to: string): string;
    /** The bar of up, down, in and out. */
    addExitBar: string;
    /** The button beside a selected exit. */
    deleteExit(direction: string, room: string): string;
    /** The last line of a room's objects, when there are more than fit. */
    moreObjects(count: number): string;
    /** The tooltip on an object listed in a room. */
    object(object: MapObject): string;
    /** The tooltip on the count of what's in a room: each object's tooltip, a line each. */
    roomObjects(room: string, objects: string[]): string;
}

/** A handle was clicked: the host asks which room the exit should lead to, and makes it. */
export interface AddExitRequest {
    room: string;
    direction: Direction;
    /** The room already where a new room that way would go, to offer first. */
    occupant?: string;
    /** The handle, to put a popup beside and give focus back to. */
    anchor: HTMLElement;
}

export interface EditorMapOptions extends SceneOptions {
    strings?: Partial<EditorMapStrings>;
    /** A room was clicked on the map; again when it was selected already. */
    onSelect?(room: string, again: boolean): void;
    /** An object listed in a room was clicked; again when it was selected already. */
    onSelectObject?(object: string, again: boolean): void;
    /** Shows the handles for adding rooms and exits, and lets exits be selected and deleted. */
    editable?: boolean;
    /** An exit's line was clicked on the map. */
    onSelectExit?(exit: string): void;
    onAddExit?(request: AddExitRequest): void;
    /** A handle was dragged onto another room: an exit that way from room to it. */
    onConnect?(room: string, direction: Direction, to: string): void;
    onDeleteExit?(exit: string): void;
}

export interface EditorMap {
    /** Lays out and draws the game, keeping the level, selection and view from last time. */
    show(data: MapData): Scene;
    /** What's drawn, or null before show. */
    readonly scene: Scene | null;
    /** The level shown. */
    readonly level: number;
    setLevel(z: number): void;
    /**
     * Outlines a room, or nothing. reveal switches to its level and centres on it. object picks
     * out one of the objects listed in it, when the selection is one.
     */
    select(room: string | null, options?: { reveal?: boolean; object?: string | null }): void;
    /**
     * Switches to the level of the scene's conflict at index and centres on where the exit would
     * put the room. Selecting the exit shows its own room, which can be on another level (#3250).
     */
    revealConflict(index: number): void;
    /**
     * Picks out an exit's line, and its return exit's. An exit with no line (up, down, in and out)
     * outlines its room instead. reveal is as for select.
     */
    selectExit(exit: string, options?: { reveal?: boolean }): void;
    /** Zooms to the level's rooms. */
    fit(): void;
    destroy(): void;
}

const DEFAULT_STRINGS: EditorMapStrings = {
    map: 'Map',
    zoomIn: 'Zoom in',
    zoomOut: 'Zoom out',
    roomPosition: (room, x, y, middleX, middleY) => `${room}\nTop-left corner: ${x}, ${y}\nMiddle: ${middleX}, ${middleY}`,
    overlaps: room => `${room} overlaps another room`,
    exitConflict: (room, from, direction) => `The exit ${direction} from ${from} would put ${room} here`,
    insideConflict: (room, child) => `${child} is inside ${room}, which would put ${room} here`,
    pairMismatch: (from, direction, backFrom, backDirection) =>
        `The exit ${direction} from ${from} and the exit ${backDirection} back from ${backFrom} don't match`,
    direction: direction => direction,
    addExit: (direction, room) => `Add an exit ${direction} from ${room}`,
    addExitTo: (direction, room, to) => `Add an exit ${direction} from ${room} to ${to}`,
    addExitBar: 'Add an exit',
    deleteExit: (direction, room) => `Delete the exit ${direction} from ${room}`,
    moreObjects: count => `and ${count} more`,
    object: object => {
        const notes = [
            object.character ? 'character' : null,
            object.scenery ? 'scenery' : null,
            object.visible ? null : 'hidden',
        ].filter(Boolean);
        return `${object.alias ? `${object.name} (${object.alias})` : object.name}${notes.length ? ` - ${notes.join(', ')}` : ''}`;
    },
    roomObjects: (room, objects) => `${room}:\n${objects.join('\n')}`,
};

// Handles' and buttons' distance from what they belong to, in screen pixels
const HANDLE_GAP_PX = 4;
// How near an exit's line a click picks it, in screen pixels
const EXIT_HIT_PX = 8;
// How far a handle moves before it's a drag
const DRAG_PX = 4;

const SVG_NS = 'http://www.w3.org/2000/svg';

// Room names, in screen pixels
const NAME_FONT_PX = 11;
const NAME_LINE_PX = 13;
const NAME_PADDING_PX = 3;
const NAME_FONT = 'system-ui, sans-serif';
// Between a room's name and what's in it
const OBJECTS_GAP_PX = 2;
// The count of what's in a room, in its top-right corner
const COUNT_RADIUS_PX = 7;
const COUNT_FONT_PX = 9;

let measureContext: CanvasRenderingContext2D | null = null;
function measure(text: string, weight: number): number {
    measureContext ??= document.createElement('canvas').getContext('2d');
    if (!measureContext) return text.length * NAME_FONT_PX * 0.6;
    measureContext.font = `${weight} ${NAME_FONT_PX}px ${NAME_FONT}`;
    return measureContext.measureText(text).width;
}
const measureName = (text: string) => measure(text, 400);
// As if in bold, which characters and the name over a list are, so whatever's listed fits
const measureObject = (text: string) => measure(text, 600);

// What the editor writes in a room: its name, if it has no label of its own, and what's in it,
// fitted to it at the zoom by #fitText
interface RoomText {
    room: SceneRoom;
    /** Along the top, whether or not it lists anything. */
    top: boolean;
    name: SVGTextElement | null;
    contents: SceneContents | null;
    list: SVGGElement | null;
    count: SVGGElement | null;
    /** What's listed, and where, in grid squares, for clicking on. */
    lines: FittedObject[];
    linesTop: number;
    lineHeight: number;
}

function svg<K extends keyof SVGElementTagNameMap>(name: K, attributes: Record<string, string | number> = {}): SVGElementTagNameMap[K] {
    const element = document.createElementNS(SVG_NS, name);
    for (const [key, value] of Object.entries(attributes)) element.setAttribute(key, String(value));
    return element;
}

// A position in grid squares as a script would have it, whatever the language: 0.5, not 0,5
function coordinate(value: number): string {
    return String(Math.round(value * 1000) / 1000 + 0);
}

function titled<T extends SVGElement>(element: T, text: string): T {
    const title = svg('title');
    title.textContent = text;
    element.append(title);
    return element;
}

class EditorMapView implements EditorMap {
    readonly #map: MapView;
    readonly #options: EditorMapOptions;
    readonly #strings: EditorMapStrings;
    #scene: Scene | null = null;
    #level = 0;
    #selected: string | null = null;
    #selection: SVGRectElement | null = null;
    #selectedObject: string | null = null;
    #texts: RoomText[] = [];
    #textZoom = 0;
    #textFrame = 0;
    #data: MapData | null = null;
    #selectedExit: string | null = null;
    #exitHighlight: SVGGElement | null = null;
    // The handles and buttons, over the map
    readonly #controls: HTMLDivElement;
    #handles: { handle: ExitHandle; button: HTMLButtonElement }[] = [];
    #deleteButton: HTMLButtonElement | null = null;
    #dragging: { handle: ExitHandle; pointer: number; start: { x: number; y: number }; moved: boolean; line: SVGGElement | null } | null = null;
    #suppressClick = false;

    constructor(container: HTMLElement, options: EditorMapOptions) {
        this.#options = options;
        this.#strings = { ...DEFAULT_STRINGS, ...options.strings };
        this.#map = createView(container, {
            gridSquareClicked: () => {},
            animate: () => false,
            strings: () => this.#strings,
            clicked: (x, y) => this.#clicked(x, y),
            viewChanged: () => {
                this.#scheduleText();
                this.#placeControls();
            },
        });
        container.classList.add('qv-editor-map');
        // After the map and before its zoom buttons, so Tab goes from the map to the handles
        this.#controls = document.createElement('div');
        this.#controls.className = 'qv-editor-map-controls';
        this.#controls.style.cssText = 'position: absolute; inset: 0; pointer-events: none; overflow: hidden';
        container.querySelector('svg')?.after(this.#controls);
        container.addEventListener('keydown', e => this.#keyDown(e));
    }

    get scene(): Scene | null {
        return this.#scene;
    }

    get level(): number {
        return this.#level;
    }

    show(data: MapData): Scene {
        const first = this.#scene === null;
        const view = first ? null : this.#map.view();
        const scene = buildScene(data, this.#options);
        this.#scene = scene;
        this.#data = data;
        if (this.#selectedExit && !data.exits.some(e => e.name === this.#selectedExit)) this.#selectedExit = null;

        const map = this.#map;
        map.call('clearAllLayers', []);
        map.call('setScale', [scene.scale]);
        for (const [name, args] of scene.calls) map.call(name, args);
        this.#drawEditorLayer(scene);

        if (first || !scene.levels.includes(this.#level)) {
            // The lowest level with a room on it: the lowest level can have only a conflict (#3250)
            this.#level = scene.start?.z ?? Math.min(...scene.rooms.map(r => r.z), Infinity);
            if (!Number.isFinite(this.#level)) this.#level = scene.levels[0] ?? 0;
        }
        this.setLevel(this.#level);
        if (view) {
            map.setView(view);
        } else {
            this.fit();
        }
        this.#drawSelection();
        this.#fitText(true);
        this.#drawControls();
        return scene;
    }

    setLevel(z: number): void {
        this.#level = z;
        this.#map.showLevel(z);
        for (const level of this.#scene?.levels ?? []) {
            this.#map.overlay(level).setAttribute('display', level === z ? 'inline' : 'none');
        }
        this.#drawControls();
    }

    select(room: string | null, options: { reveal?: boolean; object?: string | null } = {}): void {
        this.#selected = room;
        this.#selectedExit = null;
        const object = options.object ?? null;
        if (object !== this.#selectedObject) {
            this.#selectedObject = object;
            this.#fitText(true);
        }
        this.#drawSelection();
        const at = room ? this.#room(room) : undefined;
        if (at && options.reveal) {
            if (at.z !== this.#level) this.setLevel(at.z);
            this.#map.centreOn(at.x + at.width / 2, at.y + at.length / 2);
        }
        this.#drawControls();
    }

    revealConflict(index: number): void {
        const conflict = this.#scene?.conflicts[index];
        if (!conflict) return;
        if (conflict.z !== this.#level) this.setLevel(conflict.z);
        this.#map.centreOn(conflict.x + conflict.width / 2, conflict.y + conflict.length / 2);
    }

    selectExit(exit: string, options: { reveal?: boolean } = {}): void {
        const line = this.#line(exit);
        const room = this.#data?.exits.find(e => e.name === exit)?.room ?? null;
        if (!line) {
            this.select(room, options);
            return;
        }
        this.#selected = null;
        this.#selectedExit = exit;
        if (this.#selectedObject) {
            this.#selectedObject = null;
            this.#fitText(true);
        }
        this.#drawSelection();
        if (options.reveal) {
            if (line.z !== this.#level) this.setLevel(line.z);
            this.#map.centreOn((line.x1 + line.x2) / 2, (line.y1 + line.y2) / 2);
        }
        this.#drawControls();
    }

    fit(): void {
        const scene = this.#scene;
        if (!scene) return;
        const bounds = levelBounds(scene, this.#level) ?? scene.bounds;
        this.#map.fit(bounds.minX, bounds.minY, bounds.maxX, bounds.maxY);
    }

    destroy(): void {
        if (this.#textFrame) cancelAnimationFrame(this.#textFrame);
        this.#controls.remove();
        this.#map.destroy();
    }

    // At most once a frame, however fast the wheel turns
    #scheduleText(): void {
        if (this.#textFrame || !this.#scene) return;
        this.#textFrame = requestAnimationFrame(() => {
            this.#textFrame = 0;
            this.#fitText(false);
        });
    }

    // Fits each room's name, and what's in it, to the room at the current zoom, in lines
    // NAME_FONT_PX high on screen: a list under the name if there's space, or else a count.
    #fitText(force: boolean): void {
        const scene = this.#scene;
        if (!scene) return;
        const zoom = this.#map.view().zoom;
        if (!force && zoom === this.#textZoom) return;
        this.#textZoom = zoom;
        const s = scene.scale;
        const toMap = (px: number) => px / zoom;
        for (const entry of this.#texts) {
            const { room, name, contents } = entry;
            const width = room.width * s * zoom - 2 * NAME_PADDING_PX;
            const height = room.length * s * zoom - 2 * NAME_PADDING_PX;

            // A list has the name above it in at most two lines, and the rest of the room: in the
            // start room, the rest below the player's dot in its middle
            let nameLines: string[] = [];
            let listed: FittedObject[] | null = null;
            let linesTopPx = NAME_PADDING_PX;
            if (contents?.listable) {
                // In bold, as a heading
                nameLines = name ? fitLabel(room.name, width, height, NAME_LINE_PX, measureObject, 2) : [];
                if (nameLines.length > 0) linesTopPx += nameLines.length * NAME_LINE_PX + OBJECTS_GAP_PX;
                // Below the player's dot, in the start room or a room drawn over it
                if (scene.start && sameBox(room, scene.start)) {
                    const belowDot = (room.length * s / 2 + PLAYER_RADIUS + PLAYER_BORDER / 2) * zoom + OBJECTS_GAP_PX;
                    linesTopPx = Math.max(linesTopPx, belowDot);
                }
                listed = fitObjects(contents.objects, width, height + NAME_PADDING_PX - linesTopPx,
                    NAME_LINE_PX, measureObject, this.#strings.moreObjects);
            }
            // Only once it fits in a corner, clear of the middle
            const countSize = 2 * (2 * COUNT_RADIUS_PX + NAME_PADDING_PX);
            const counted = contents !== null && listed === null
                && Math.min(room.width, room.length) * s * zoom >= countSize;
            if (!listed) {
                // Clear of the count, on both sides so a name in the middle stays there
                const countSpace = counted ? 2 * (2 * COUNT_RADIUS_PX + OBJECTS_GAP_PX) : 0;
                nameLines = name ? fitLabel(room.name, width - countSpace, height, NAME_LINE_PX, measureName) : [];
            }

            const x = (room.x + room.width / 2) * s;
            if (name) {
                const firstY = entry.top || listed
                    ? room.y * s + toMap(NAME_PADDING_PX + NAME_LINE_PX / 2)
                    : (room.y + room.length / 2) * s - toMap(((nameLines.length - 1) * NAME_LINE_PX) / 2);
                name.setAttribute('font-size', String(toMap(NAME_FONT_PX)));
                name.setAttribute('font-weight', listed ? '600' : '400');
                name.replaceChildren(...nameLines.map((line, i) => {
                    const tspan = svg('tspan', { x, y: firstY + toMap(i * NAME_LINE_PX), 'dominant-baseline': 'central' });
                    tspan.textContent = line;
                    return tspan;
                }));
            }

            entry.lines = listed ?? [];
            entry.linesTop = room.y + toMap(linesTopPx) / s;
            entry.lineHeight = toMap(NAME_LINE_PX) / s;
            entry.list?.replaceChildren(...entry.lines.map((line, i) => this.#objectLine(
                line, contents!, x, room.y * s + toMap(linesTopPx + (i + 0.5) * NAME_LINE_PX), toMap(NAME_FONT_PX))));

            if (entry.count) {
                entry.count.setAttribute('display', counted ? 'inline' : 'none');
                const cx = (room.x + room.width) * s - toMap(NAME_PADDING_PX + COUNT_RADIUS_PX);
                const cy = room.y * s + toMap(NAME_PADDING_PX + COUNT_RADIUS_PX);
                const [circle, text] = [entry.count.querySelector('circle')!, entry.count.querySelector('text')!];
                circle.setAttribute('cx', String(cx));
                circle.setAttribute('cy', String(cy));
                circle.setAttribute('r', String(toMap(COUNT_RADIUS_PX)));
                text.setAttribute('x', String(cx));
                text.setAttribute('y', String(cy));
                text.setAttribute('font-size', String(toMap(COUNT_FONT_PX)));
            }
        }
    }

    #objectLine(line: FittedObject, contents: SceneContents, x: number, y: number, fontSize: number): SVGTextElement {
        const object = line.object !== undefined ? contents.objects.find(o => o.name === line.object) : undefined;
        const classes = ['qv-editor-map-object'];
        let style = `font-family: ${NAME_FONT}; fill: var(--qv-map-object, #374151)`;
        if (!object) {
            classes.push('qv-editor-map-object-more');
            style = `font-family: ${NAME_FONT}; fill: var(--qv-map-name, #6b7280); font-style: italic`;
        } else {
            if (object.character) {
                classes.push('qv-editor-map-object-character');
                style += '; font-weight: 600';
            }
            if (object.scenery || !object.visible) {
                classes.push('qv-editor-map-object-muted');
                style += '; opacity: 0.55; font-style: italic';
            }
            if (object.name === this.#selectedObject) {
                classes.push('qv-editor-map-object-selected');
                style += '; fill: var(--qv-map-selection, #2563eb); text-decoration: underline';
            }
            style += '; cursor: pointer';
        }
        const text = svg('text', {
            class: classes.join(' '), x, y, 'font-size': fontSize,
            'text-anchor': 'middle', 'dominant-baseline': 'central', style,
        });
        text.textContent = line.text;
        if (object) {
            text.dataset.object = object.name;
            return titled(text, this.#strings.object(object));
        }
        return text;
    }

    #room(name: string): SceneRoom | undefined {
        return this.#scene?.rooms.find(r => r.name === name);
    }

    #line(exit: string): SceneLine | undefined {
        return this.#scene?.exitLines.find(l => l.exit === exit);
    }

    #clicked(x: number, y: number): void {
        const scene = this.#scene;
        if (!scene) return;
        for (const entry of this.#texts) {
            if (entry.room.z !== this.#level || entry.lines.length === 0) continue;
            const object = objectAt(entry.lines, entry.room, entry.linesTop, entry.lineHeight, x, y);
            if (!object) continue;
            const again = object === this.#selectedObject;
            this.select(entry.room.name, { object });
            this.#options.onSelectObject?.(object, again);
            return;
        }
        const room = roomAt(scene, x, y, this.#level);
        if (room) {
            const again = room === this.#selected;
            this.select(room);
            this.#options.onSelect?.(room, again);
            return;
        }
        if (!this.#options.editable) return;
        const exit = exitAt(scene, x, y, this.#level, EXIT_HIT_PX / (scene.scale * this.#map.view().zoom));
        if (!exit) return;
        this.selectExit(exit);
        this.#options.onSelectExit?.(exit);
    }

    #keyDown(e: KeyboardEvent): void {
        if ((e.key !== 'Delete' && e.key !== 'Backspace') || !this.#selectedExit || !this.#options.editable) return;
        // Only from the map itself or its own buttons, not a field the host put over it
        const target = e.target as Element | null;
        if (!target || !(target.closest('svg') || target.closest('.qv-editor-map-controls'))) return;
        e.preventDefault();
        this.#options.onDeleteExit?.(this.#selectedExit);
    }

    // Names, what's in rooms, hidden exits and warnings go in each level's overlay, so they fade with it.
    #drawEditorLayer(scene: Scene): void {
        const s = scene.scale;
        const box = (r: SceneRoom, inset: number) => ({
            x: r.x * s + inset, y: r.y * s + inset,
            width: Math.max(0, r.width * s - 2 * inset), height: Math.max(0, r.length * s - 2 * inset),
        });

        for (const line of scene.hiddenExits) {
            this.#map.overlay(line.z).append(svg('line', {
                class: 'qv-editor-map-hidden-exit',
                x1: line.x1 * s, y1: line.y1 * s, x2: line.x2 * s, y2: line.y2 * s,
                style: 'stroke: var(--qv-map-hidden-exit, #9ca3af); stroke-width: 1; stroke-dasharray: 3 3',
            }));
        }

        // Under everything else: something to hover over for each room's whole name, and where
        // it is for the Drawing commands, the innermost room on top
        for (const room of scene.rooms) {
            const tooltip = room.position
                ? this.#strings.roomPosition(room.name, coordinate(room.position.x), coordinate(room.position.y),
                    coordinate(room.position.x + room.width / 2), coordinate(room.position.y + room.length / 2))
                : room.name;
            this.#map.overlay(room.z).append(titled(svg('rect', {
                class: 'qv-editor-map-room', 'data-room': room.name, ...box(room, 0),
                style: 'fill: transparent',
            }), tooltip));
        }

        // Filled in by #fitText, which fits them to the zoom
        const unlabelled = new Map(scene.unlabelled.map(r => [r.name, r]));
        const contents = new Map(scene.contents.map(c => [c.room.name, c]));
        this.#texts = scene.rooms.filter(r => unlabelled.has(r.name) || contents.has(r.name)).map(room => {
            const overlay = this.#map.overlay(room.z);
            let name: SVGTextElement | null = null;
            if (unlabelled.has(room.name)) {
                name = svg('text', {
                    class: 'qv-editor-map-name', 'data-room': room.name, 'text-anchor': 'middle',
                    style: `fill: var(--qv-map-name, #6b7280); font-family: ${NAME_FONT}; pointer-events: none`,
                });
                overlay.append(name);
            }
            const inRoom = contents.get(room.name) ?? null;
            let list: SVGGElement | null = null;
            let count: SVGGElement | null = null;
            if (inRoom) {
                list = svg('g', { class: 'qv-editor-map-objects', 'data-room': room.name });
                count = titled(svg('g', { class: 'qv-editor-map-count', 'data-room': room.name, display: 'none' }),
                    this.#strings.roomObjects(room.name, inRoom.objects.map(o => this.#strings.object(o))));
                const label = svg('text', {
                    'text-anchor': 'middle', 'dominant-baseline': 'central',
                    style: `fill: var(--qv-map-count-text, white); font-family: ${NAME_FONT}; font-weight: 600`,
                });
                label.textContent = String(inRoom.objects.length);
                count.append(svg('circle', { style: 'fill: var(--qv-map-count, #6b7280)' }), label);
                overlay.append(list, count);
            }
            return {
                room, top: unlabelled.get(room.name)?.top ?? false, name, contents: inRoom, list, count,
                lines: [], linesTop: 0, lineHeight: 0,
            };
        });

        for (const room of scene.overlapping) {
            this.#map.overlay(room.z).append(titled(svg('rect', {
                class: 'qv-editor-map-overlap', ...box(room, 2),
                style: 'fill: none; stroke: var(--qv-map-warning, #dc2626); stroke-width: 2; stroke-dasharray: 4 2',
            }), this.#strings.overlaps(room.name)));
        }

        // An exit and its return exit that don't match: both their lines, over the ones the
        // player's map draws, or the two rooms for a pair with no lines (up, down, in and out)
        for (const pair of scene.mismatchedPairs) {
            const tooltip = this.#strings.pairMismatch(pair.exit.from, pair.exit.direction, pair.back.from, pair.back.direction);
            for (const line of pair.lines) {
                const g = svg('g', { class: 'qv-editor-map-pair', 'data-exit': line.exit });
                const ends = { x1: line.x1 * s, y1: line.y1 * s, x2: line.x2 * s, y2: line.y2 * s };
                g.append(
                    svg('line', { ...ends, style: 'stroke: var(--qv-map-warning, #dc2626); stroke-width: 3; stroke-dasharray: 5 3' }),
                    // Wider than it looks, so it's easy to hover over
                    svg('line', { ...ends, style: 'stroke: transparent; stroke-width: 10' }),
                );
                this.#map.overlay(line.z).append(titled(g, tooltip));
            }
            if (pair.lines.length === 0) {
                for (const room of pair.rooms) {
                    this.#map.overlay(room.z).append(titled(svg('rect', {
                        class: 'qv-editor-map-pair', ...box(room, 2),
                        style: 'fill: none; stroke: var(--qv-map-warning, #dc2626); stroke-width: 2; stroke-dasharray: 5 3',
                    }), tooltip));
                }
            }
        }

        for (const conflict of scene.conflicts) {
            const tooltip = conflict.exit
                ? this.#strings.exitConflict(conflict.name, conflict.exit.from, conflict.exit.direction)
                : this.#strings.insideConflict(conflict.name, conflict.child ?? '');
            this.#map.overlay(conflict.z).append(titled(svg('rect', {
                class: 'qv-editor-map-conflict', ...box(conflict, 0),
                style: 'fill: color-mix(in srgb, var(--qv-map-warning, #dc2626) 12%, transparent); '
                    + 'stroke: var(--qv-map-warning, #dc2626); stroke-width: 1.5; stroke-dasharray: 2 3',
            }), tooltip));
        }
    }

    // The selected exit's line, and its return exit's, which is usually the same line
    #drawExitSelection(exit: string): void {
        const scene = this.#scene;
        const data = this.#data;
        const line = this.#line(exit);
        if (!scene || !data || !line) return;
        const s = scene.scale;
        const mapExit = data.exits.find(e => e.name === exit);
        const back = mapExit ? findReturnExit(data, mapExit) : undefined;
        const backLine = back ? this.#line(back.name) : undefined;
        const g = svg('g', { class: 'qv-editor-map-exit-selection', 'data-exit': exit, style: 'pointer-events: none' });
        for (const l of [line, backLine]) {
            if (!l || l.z !== line.z) continue;
            g.append(svg('line', {
                x1: l.x1 * s, y1: l.y1 * s, x2: l.x2 * s, y2: l.y2 * s,
                style: 'stroke: var(--qv-map-selection, #2563eb); stroke-width: 4; stroke-linecap: round; opacity: 0.8',
            }));
        }
        this.#exitHighlight = g;
        this.#map.overlay(line.z).append(g);
    }

    // The handles for the selected room, or the delete button for the selected exit
    #drawControls(): void {
        if (this.#dragging) return;
        this.#controls.replaceChildren();
        this.#handles = [];
        this.#deleteButton = null;
        const scene = this.#scene;
        const data = this.#data;
        if (!this.#options.editable || !scene || !data) return;
        const strings = this.#strings;

        if (this.#selectedExit) {
            const exit = data.exits.find(e => e.name === this.#selectedExit);
            const line = this.#line(this.#selectedExit);
            if (exit && line && line.z === this.#level) {
                const label = strings.deleteExit(exit.alias || (exit.direction ? strings.direction(exit.direction) : ''), exit.room);
                const button = this.#button('qv-editor-map-delete-exit', '×', label);
                button.dataset.exit = exit.name;
                button.addEventListener('click', () => this.#options.onDeleteExit?.(exit.name));
                this.#deleteButton = button;
                this.#controls.append(button);
            }
        }

        const room = this.#selected ? this.#room(this.#selected) : undefined;
        if (room && room.z === this.#level) {
            const handles = exitHandles(data, scene, room.name);
            const bar = document.createElement('div');
            bar.className = 'qv-editor-map-level-bar';
            bar.setAttribute('role', 'group');
            bar.setAttribute('aria-label', strings.addExitBar);
            bar.style.cssText = 'position: absolute; left: 0.5rem; bottom: 0.5rem; pointer-events: auto';
            const barLabel = document.createElement('span');
            barLabel.className = 'qv-editor-map-level-bar-label';
            barLabel.textContent = strings.addExitBar;
            barLabel.setAttribute('aria-hidden', 'true');
            bar.append(barLabel);
            for (const handle of handles.filter(h => !LEVEL_DIRECTIONS.includes(h.direction))) {
                const button = this.#handleButton(room.name, handle, '+');
                button.style.position = 'absolute';
                this.#controls.append(button);
                this.#handles.push({ handle, button });
            }
            for (const direction of LEVEL_DIRECTIONS) {
                const handle = handles.find(h => h.direction === direction);
                const button = handle
                    ? this.#handleButton(room.name, handle, strings.direction(direction))
                    : this.#button('qv-editor-map-handle', strings.direction(direction), strings.addExit(strings.direction(direction), room.name));
                button.dataset.direction = direction;
                // A way that has an exit already: there, but not usable, so the bar doesn't jump about
                if (!handle) button.disabled = true;
                bar.append(button);
            }
            this.#controls.append(bar);
        }
        this.#placeControls();
    }

    #button(className: string, text: string, label: string): HTMLButtonElement {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = className;
        button.textContent = text;
        button.title = label;
        button.setAttribute('aria-label', label);
        button.style.pointerEvents = 'auto';
        return button;
    }

    #handleButton(room: string, handle: ExitHandle, text: string): HTMLButtonElement {
        const strings = this.#strings;
        const direction = strings.direction(handle.direction);
        const label = handle.occupant
            ? strings.addExitTo(direction, room, handle.occupant)
            : strings.addExit(direction, room);
        const button = this.#button('qv-editor-map-handle', text, label);
        button.dataset.direction = handle.direction;
        if (handle.occupant) {
            button.dataset.occupant = handle.occupant;
            button.classList.add('qv-editor-map-handle-occupied');
        }
        button.addEventListener('click', () => {
            if (this.#suppressClick) {
                this.#suppressClick = false;
                return;
            }
            this.#options.onAddExit?.({ room, direction: handle.direction, occupant: handle.occupant, anchor: button });
        });
        // Up, down, in and out are clicked, not dragged: they have no side to drag from
        if (handle.x !== undefined) {
            button.addEventListener('pointerdown', e => this.#dragStart(e, handle, button));
            button.addEventListener('pointermove', e => this.#dragMove(e));
            button.addEventListener('pointerup', e => this.#dragEnd(e, room));
            button.addEventListener('pointercancel', () => this.#dragCancel());
        }
        return button;
    }

    // Puts the handles just outside the selected room, wherever the view is. A room smaller on
    // screen than its handles has them spaced out as if it were bigger, so they don't overlap.
    #placeControls(): void {
        const scene = this.#scene;
        if (!scene) return;
        const room = this.#selected ? this.#room(this.#selected) : undefined;
        if (room && this.#handles.length > 0) {
            const topLeft = this.#map.toScreen(room.x, room.y);
            const bottomRight = this.#map.toScreen(room.x + room.width, room.y + room.length);
            const size = this.#handles[0].button.offsetWidth || 22;
            const cx = (topLeft.x + bottomRight.x) / 2;
            const cy = (topLeft.y + bottomRight.y) / 2;
            const halfWidth = Math.max((bottomRight.x - topLeft.x) / 2, size * 0.75) + size / 2 + HANDLE_GAP_PX;
            const halfHeight = Math.max((bottomRight.y - topLeft.y) / 2, size * 0.75) + size / 2 + HANDLE_GAP_PX;
            for (const { handle, button } of this.#handles) {
                button.style.left = `${cx + handle.dx * halfWidth}px`;
                button.style.top = `${cy + handle.dy * halfHeight}px`;
                button.style.transform = 'translate(-50%, -50%)';
            }
        }
        const line = this.#selectedExit ? this.#line(this.#selectedExit) : undefined;
        if (line && this.#deleteButton) {
            const a = this.#map.toScreen(line.x1, line.y1);
            const b = this.#map.toScreen(line.x2, line.y2);
            const length = Math.hypot(b.x - a.x, b.y - a.y) || 1;
            // Beside the middle of the line, not over it, above or to the right
            let nx = -(b.y - a.y) / length;
            let ny = (b.x - a.x) / length;
            if (ny > 0 || (ny === 0 && nx < 0)) {
                nx = -nx;
                ny = -ny;
            }
            const size = this.#deleteButton.offsetWidth || 22;
            const away = size / 2 + HANDLE_GAP_PX;
            this.#deleteButton.style.position = 'absolute';
            this.#deleteButton.style.left = `${(a.x + b.x) / 2 + nx * away}px`;
            this.#deleteButton.style.top = `${(a.y + b.y) / 2 + ny * away}px`;
            this.#deleteButton.style.transform = 'translate(-50%, -50%)';
        }
    }

    // Dragging a handle draws a line from where its exit would start to the pointer, and outlines
    // the room under it; letting go on another room connects them.
    #dragStart(e: PointerEvent, handle: ExitHandle, button: HTMLButtonElement): void {
        if (e.pointerType === 'mouse' && e.button !== 0) return;
        button.setPointerCapture(e.pointerId);
        this.#dragging = { handle, pointer: e.pointerId, start: { x: e.clientX, y: e.clientY }, moved: false, line: null };
    }

    #dragMove(e: PointerEvent): void {
        const drag = this.#dragging;
        const scene = this.#scene;
        if (!drag || !scene || e.pointerId !== drag.pointer) return;
        if (!drag.moved && Math.hypot(e.clientX - drag.start.x, e.clientY - drag.start.y) <= DRAG_PX) return;
        drag.moved = true;
        const s = scene.scale;
        const at = this.#map.toGrid(e.clientX, e.clientY);
        const target = this.#dropTarget(at.x, at.y);
        drag.line?.remove();
        const g = svg('g', { class: 'qv-editor-map-drag', style: 'pointer-events: none' });
        g.append(svg('line', {
            x1: drag.handle.x! * s, y1: drag.handle.y! * s, x2: at.x * s, y2: at.y * s,
            style: 'stroke: var(--qv-map-selection, #2563eb); stroke-width: 2; stroke-dasharray: 4 3',
        }));
        if (target) {
            g.append(svg('rect', {
                class: 'qv-editor-map-drop', 'data-room': target.name,
                x: target.x * s - 2, y: target.y * s - 2, width: target.width * s + 4, height: target.length * s + 4,
                style: 'fill: none; stroke: var(--qv-map-selection, #2563eb); stroke-width: 2; stroke-dasharray: 4 3',
            }));
        }
        this.#map.overlay(this.#level).append(g);
        drag.line = g;
    }

    #dragEnd(e: PointerEvent, room: string): void {
        const drag = this.#dragging;
        if (!drag || e.pointerId !== drag.pointer) return;
        this.#dragCancel();
        if (!drag.moved) return;
        // The click that follows letting go isn't a click on the handle
        this.#suppressClick = true;
        setTimeout(() => { this.#suppressClick = false; }, 0);
        const at = this.#map.toGrid(e.clientX, e.clientY);
        const target = this.#dropTarget(at.x, at.y);
        if (target && target.name !== room) this.#options.onConnect?.(room, drag.handle.direction, target.name);
    }

    #dragCancel(): void {
        this.#dragging?.line?.remove();
        this.#dragging = null;
    }

    #dropTarget(x: number, y: number): SceneRoom | undefined {
        const scene = this.#scene;
        if (!scene) return undefined;
        const name = roomAt(scene, x, y, this.#level);
        return name && name !== this.#selected ? this.#room(name) : undefined;
    }

    #drawSelection(): void {
        this.#selection?.remove();
        this.#selection = null;
        this.#exitHighlight?.remove();
        this.#exitHighlight = null;
        if (this.#selectedExit) this.#drawExitSelection(this.#selectedExit);
        const room = this.#selected ? this.#room(this.#selected) : undefined;
        if (!room || !this.#scene) return;
        const s = this.#scene.scale;
        this.#selection = svg('rect', {
            class: 'qv-editor-map-selection',
            x: room.x * s - 3, y: room.y * s - 3, width: room.width * s + 6, height: room.length * s + 6,
            rx: 3,
            style: 'fill: none; stroke: var(--qv-map-selection, #2563eb); stroke-width: 3; pointer-events: none',
        });
        this.#map.overlay(room.z).append(this.#selection);
    }
}

export function createEditorMap(container: HTMLElement, options: EditorMapOptions = {}): EditorMap {
    return new EditorMapView(container, options);
}
