// The editor's map of a text adventure (issue #2917): the whole game, laid out without playing it
// (layout.ts), drawn by the player's SVG map renderer (renderer.ts) as the player would see it,
// with what only the editor shows on top: names for rooms with no label, hidden exits, rooms that
// overlap, where a disagreeing exit would put a room, and the selected room. Clicking a room
// selects it. It's read-only: editing on the map waits for QV7's editor.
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

import { type Scene, type SceneOptions, type SceneRoom, buildScene, fitLabel, levelBounds, roomAt } from './editor-scene.ts';
import type { MapData } from './layout.ts';
import { createView } from './renderer.ts';
import type { MapView } from './types.ts';

export interface EditorMapStrings {
    map: string;
    zoomIn: string;
    zoomOut: string;
    /** The tooltip on a room that overlaps another. */
    overlaps(room: string): string;
    /** The tooltip where an exit would put a room that's somewhere else. */
    exitConflict(room: string, from: string, direction: string): string;
    /** The tooltip on an exit and its return exit that don't match. */
    pairMismatch(from: string, direction: string, backFrom: string, backDirection: string): string;
    /** The tooltip where a room inside this one would put it, when it's somewhere else. */
    insideConflict(room: string, child: string): string;
}

export interface EditorMapOptions extends SceneOptions {
    strings?: Partial<EditorMapStrings>;
    /** A room was clicked on the map. */
    onSelect?(room: string): void;
}

export interface EditorMap {
    /** Lays out and draws the game, keeping the level, selection and view from last time. */
    show(data: MapData): Scene;
    /** What's drawn, or null before show. */
    readonly scene: Scene | null;
    /** The level shown. */
    readonly level: number;
    setLevel(z: number): void;
    /** Outlines a room, or nothing. reveal switches to its level and centres on it. */
    select(room: string | null, options?: { reveal?: boolean }): void;
    /** Zooms to the level's rooms. */
    fit(): void;
    destroy(): void;
}

const DEFAULT_STRINGS: EditorMapStrings = {
    map: 'Map',
    zoomIn: 'Zoom in',
    zoomOut: 'Zoom out',
    overlaps: room => `${room} overlaps another room`,
    exitConflict: (room, from, direction) => `The exit ${direction} from ${from} would put ${room} here`,
    insideConflict: (room, child) => `${child} is inside ${room}, which would put ${room} here`,
    pairMismatch: (from, direction, backFrom, backDirection) =>
        `The exit ${direction} from ${from} and the exit ${backDirection} back from ${backFrom} don't match`,
};

const SVG_NS = 'http://www.w3.org/2000/svg';

// Room names, in screen pixels
const NAME_FONT_PX = 11;
const NAME_LINE_PX = 13;
const NAME_PADDING_PX = 3;
const NAME_FONT = 'system-ui, sans-serif';

let measureContext: CanvasRenderingContext2D | null = null;
function measureName(text: string): number {
    measureContext ??= document.createElement('canvas').getContext('2d');
    if (!measureContext) return text.length * NAME_FONT_PX * 0.6;
    measureContext.font = `${NAME_FONT_PX}px ${NAME_FONT}`;
    return measureContext.measureText(text).width;
}

interface NameLabel {
    room: SceneRoom & { top: boolean };
    text: SVGTextElement;
}

function svg<K extends keyof SVGElementTagNameMap>(name: K, attributes: Record<string, string | number> = {}): SVGElementTagNameMap[K] {
    const element = document.createElementNS(SVG_NS, name);
    for (const [key, value] of Object.entries(attributes)) element.setAttribute(key, String(value));
    return element;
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
    #names: NameLabel[] = [];
    #namesZoom = 0;
    #namesFrame = 0;

    constructor(container: HTMLElement, options: EditorMapOptions) {
        this.#options = options;
        this.#strings = { ...DEFAULT_STRINGS, ...options.strings };
        this.#map = createView(container, {
            gridSquareClicked: () => {},
            animate: () => false,
            strings: () => this.#strings,
            clicked: (x, y) => this.#clicked(x, y),
            viewChanged: () => this.#scheduleNames(),
        });
        container.classList.add('qv-editor-map');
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

        const map = this.#map;
        map.call('clearAllLayers', []);
        map.call('setScale', [scene.scale]);
        for (const [name, args] of scene.calls) map.call(name, args);
        this.#drawEditorLayer(scene);

        if (first || !scene.levels.includes(this.#level)) {
            this.#level = scene.start?.z ?? scene.levels[0] ?? 0;
        }
        this.setLevel(this.#level);
        if (view) {
            map.setView(view);
        } else {
            this.fit();
        }
        this.#drawSelection();
        this.#fitNames(true);
        return scene;
    }

    setLevel(z: number): void {
        this.#level = z;
        this.#map.showLevel(z);
        for (const level of this.#scene?.levels ?? []) {
            this.#map.overlay(level).setAttribute('display', level === z ? 'inline' : 'none');
        }
    }

    select(room: string | null, options: { reveal?: boolean } = {}): void {
        this.#selected = room;
        this.#drawSelection();
        const at = room ? this.#room(room) : undefined;
        if (at && options.reveal) {
            if (at.z !== this.#level) this.setLevel(at.z);
            this.#map.centreOn(at.x + at.width / 2, at.y + at.length / 2);
        }
    }

    fit(): void {
        const scene = this.#scene;
        if (!scene) return;
        const bounds = levelBounds(scene, this.#level) ?? scene.bounds;
        this.#map.fit(bounds.minX, bounds.minY, bounds.maxX, bounds.maxY);
    }

    destroy(): void {
        if (this.#namesFrame) cancelAnimationFrame(this.#namesFrame);
        this.#map.destroy();
    }

    // At most once a frame, however fast the wheel turns
    #scheduleNames(): void {
        if (this.#namesFrame || !this.#scene) return;
        this.#namesFrame = requestAnimationFrame(() => {
            this.#namesFrame = 0;
            this.#fitNames(false);
        });
    }

    // Fits each name to its room at the current zoom, in lines NAME_FONT_PX high on screen
    #fitNames(force: boolean): void {
        const scene = this.#scene;
        if (!scene) return;
        const zoom = this.#map.view().zoom;
        if (!force && zoom === this.#namesZoom) return;
        this.#namesZoom = zoom;
        const s = scene.scale;
        const toMap = (px: number) => px / zoom;
        for (const { room, text } of this.#names) {
            const lines = fitLabel(
                room.name,
                room.width * s * zoom - 2 * NAME_PADDING_PX,
                room.length * s * zoom - 2 * NAME_PADDING_PX,
                NAME_LINE_PX, measureName);
            text.setAttribute('font-size', String(toMap(NAME_FONT_PX)));
            const x = (room.x + room.width / 2) * s;
            const firstY = room.top
                ? room.y * s + toMap(NAME_PADDING_PX + NAME_LINE_PX / 2)
                : (room.y + room.length / 2) * s - toMap(((lines.length - 1) * NAME_LINE_PX) / 2);
            text.replaceChildren(...lines.map((line, i) => {
                const tspan = svg('tspan', { x, y: firstY + toMap(i * NAME_LINE_PX), 'dominant-baseline': 'central' });
                tspan.textContent = line;
                return tspan;
            }));
        }
    }

    #room(name: string): SceneRoom | undefined {
        return this.#scene?.rooms.find(r => r.name === name);
    }

    #clicked(x: number, y: number): void {
        const scene = this.#scene;
        if (!scene) return;
        const room = roomAt(scene, x, y, this.#level);
        if (!room) return;
        this.select(room);
        this.#options.onSelect?.(room);
    }

    // Names, hidden exits and warnings go in each level's overlay, so they fade with it.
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

        // Under everything else: something to hover over for each room's whole name, the innermost
        // room on top
        for (const room of scene.rooms) {
            this.#map.overlay(room.z).append(titled(svg('rect', {
                class: 'qv-editor-map-room', 'data-room': room.name, ...box(room, 0),
                style: 'fill: transparent',
            }), room.name));
        }

        // Filled in by #fitNames, which fits them to the zoom
        this.#names = scene.unlabelled.map(room => {
            const text = svg('text', {
                class: 'qv-editor-map-name', 'data-room': room.name, 'text-anchor': 'middle',
                style: `fill: var(--qv-map-name, #6b7280); font-family: ${NAME_FONT}; pointer-events: none`,
            });
            this.#map.overlay(room.z).append(text);
            return { room, text };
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

    #drawSelection(): void {
        this.#selection?.remove();
        this.#selection = null;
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
