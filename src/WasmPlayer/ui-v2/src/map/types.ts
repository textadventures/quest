// What v2's main bundle (../map.ts) and its lazily loaded map renderer (map.js, built from
// main.ts here) share. Type-only, so neither bundle carries the other's code.

/** What the renderer needs from the rest of v2. */
export interface MapHost {
    /** A click on a grid square, while the game wants them (QuestUI.map.respondToClicks). */
    gridSquareClicked(x: number, y: number): void;
    /** Whether to animate the player's dot and recentring (not under reduced motion or a walkthrough). */
    animate(): boolean;
    /** Translated labels for the map and its zoom buttons. */
    strings(): { map: string; zoomIn: string; zoomOut: string };
    /**
     * Any click on the map that isn't a drag, in grid squares at the current scale (not rounded
     * to a square), whether or not the game wants clicks. The editor's map selects rooms with it.
     */
    clicked?(x: number, y: number): void;
    /** The view has moved or zoomed (MapView.view() says where to); the editor's map refits room names to the zoom. */
    viewChanged?(): void;
}

export interface MapRenderer {
    /** A QuestUI.map member by name, with its arguments as 610 CoreGrid passes them. */
    call(name: string, args: unknown[]): void;
}

/** What the editor's map (editor-map.ts) uses, beyond the calls CoreGrid makes. */
export interface MapView extends MapRenderer {
    /** Pixels per grid square, as setScale last left it. */
    readonly scale: number;
    /** Makes a level the current one, fading the rest as drawing a room on it does, and brings it to the front. */
    showLevel(z: number): void;
    /** Zooms and centres so the box (in grid squares) fills the map, as far as the zoom allows. */
    fit(minX: number, minY: number, maxX: number, maxY: number): void;
    /** Centres the map on a point, in grid squares, at the current zoom. */
    centreOn(x: number, y: number): void;
    /** Where the view is, in pixels, to put it back after redrawing (clearAllLayers recentres on the player). */
    view(): { x: number; y: number; zoom: number };
    setView(view: { x: number; y: number; zoom: number }): void;
    /**
     * A group drawn above everything else on a level, for the host's own drawing, in pixels
     * (grid squares times the scale). clearAllLayers removes it with its level.
     */
    overlay(z: number): SVGGElement;
    /** A point on the page (a pointer event's clientX and clientY) in grid squares. */
    toGrid(clientX: number, clientY: number): { x: number; y: number };
    /** A point in grid squares in pixels from the map's top left, at the current view. */
    toScreen(x: number, y: number): { x: number; y: number };
    /** Stops watching the container's size and any animation. */
    destroy(): void;
}

export interface MapModule {
    create(container: HTMLElement, host: MapHost): MapRenderer;
}

declare global {
    interface Window {
        /** Set by map.js once it has loaded. */
        QuestUIV2Map?: MapModule;
    }
}
