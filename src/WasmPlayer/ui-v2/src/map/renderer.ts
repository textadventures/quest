// The map in SVG (#2437), for QuestUI.map on v2. Built as its own script, map.js, which v2 loads
// the first time a game uses the map (../map.ts), since most games never do.
//
// It takes the same calls, with the same arguments, as legacy's Grid_* functions (contract
// decision 3), and keeps legacy's behaviour where 610 CoreGrid relies on it:
//   - Coordinates are grid squares, drawn at the scale in effect when each item is drawn.
//   - Each z-level is a layer. Drawing a room, label or the player makes its level the current
//     one, and every other level is faded to 0.2.
//   - Lines, arrows, grid lines and the custom drawing calls go to the current level, or to the
//     custom layer while the game has shown it (showCustomLayer(true)) and hasn't drawn a room
//     since.
//   - Reusing an id replaces the item, with arrows, squares and shapes sharing one set of ids and
//     SVG symbols and images having one each, as on legacy. Lines and grid lines take an id as an
//     extra last argument (610's Grid_DrawLineWithId and Grid_DrawGridLinesWithId, #3127), sharing
//     arrows' ids, and removeDrawing(id) takes away whatever has that id.
//   - The game's background picture (setBackground, from 610, #3205) goes under everything else on
//     its level. The map keeps it, so clearAllLayers doesn't take it away.
//   - The first room drawn centres the map, as does the player when first drawn; after that the
//     player's dot moves to its new room and the map recentres on it.
// Where legacy's paper.js renderer had bugs, this doesn't copy them (#2437, #2435): the custom
// layer is an overlay above the map rather than a replacement for it, everything pans together
// under one transform, and positions and sizes aren't truncated to whole squares.

import type { MapHost, MapRenderer, MapView } from './types';
import { WheelGestures } from './wheel';

const SVG_NS = 'http://www.w3.org/2000/svg';
const FADED_LEVEL_OPACITY = 0.2;
// Legacy moved the dot, then recentred, each over ten frames.
const MOVE_MS = 170;
// How far a press may move and still count as a click rather than a drag.
const DRAG_THRESHOLD_PX = 4;
const KEY_PAN_PX = 40;
const ZOOM_STEP = 1.25;
const MIN_ZOOM = 0.1;
const MAX_ZOOM = 10;

type IdKind = 'objects' | 'svg' | 'images';
interface Point { x: number; y: number }

let instanceCount = 0;

function num(value: unknown): number {
    const n = typeof value === 'number' ? value : parseFloat(String(value));
    return Number.isFinite(n) ? n : 0;
}

// A colour as the game gives it (any CSS colour), set as an attribute so it can't be anything
// but a value. An empty one draws nothing, as paper.js did.
function colour(value: unknown, fallback = 'none'): string {
    const text = value == null ? '' : String(value).trim();
    return text === '' ? fallback : text;
}

function svg<K extends keyof SVGElementTagNameMap>(name: K, attributes: Record<string, string | number> = {}): SVGElementTagNameMap[K] {
    const element = document.createElementNS(SVG_NS, name);
    for (const [key, value] of Object.entries(attributes)) element.setAttribute(key, String(value));
    return element;
}

// A loaded picture's root <svg> attributes that place or size it, rather than style what's in it.
const ROOT_ONLY_ATTRIBUTES = new Set(['viewBox', 'width', 'height', 'x', 'y', 'id', 'version', 'preserveAspectRatio', 'baseProfile']);

// Marks the <svg> that stands in for a loaded picture's root, so `:root` rules can find it.
const PICTURE_ROOT = 'data-qv-picture-root';

/** Splits a selector list at its top-level commas. */
function splitSelectors(list: string): string[] {
    const parts: string[] = [];
    let depth = 0;
    let quote = '';
    let start = 0;
    for (let i = 0; i < list.length; i++) {
        const c = list[i];
        if (c === '\\') i++;
        else if (quote) {
            if (c === quote) quote = '';
        } else if (c === '"' || c === "'") quote = c;
        else if (c === '(' || c === '[') depth++;
        else if (c === ')' || c === ']') depth--;
        else if (c === ',' && depth === 0) {
            parts.push(list.slice(start, i));
            start = i + 1;
        }
    }
    parts.push(list.slice(start));
    return parts.map((part) => part.trim()).filter(Boolean);
}

/** A name a picture gives a keyframes or font-face rule, renamed to the picture's own. */
type Renames = { keyframes: Map<string, string>; fonts: Map<string, string> };

const unquote = (name: string) => name.trim().replace(/^(['"])(.*)\1$/, '$2');
// Keyframes names match as written; font family names match whatever their case.
const fontKey = (name: string) => unquote(name).toLowerCase();

function renameList(value: string, names: Map<string, string>, key: (name: string) => string, quoteName: (name: string) => string): string {
    if (!value || !names.size) return value;
    return splitSelectors(value).map((name) => {
        const renamed = names.get(key(name));
        return renamed ? quoteName(renamed) : name;
    }).join(', ');
}

/** Points a picture's animations and fonts at its renamed keyframes and font faces. */
function renameIn(style: CSSStyleDeclaration, renames: Renames): void {
    const animation = renameList(style.animationName, renames.keyframes, unquote, (name) => CSS.escape(name));
    if (animation !== style.animationName) style.animationName = animation;
    const font = renameList(style.fontFamily, renames.fonts, fontKey, (name) => JSON.stringify(name));
    if (font !== style.fontFamily) style.fontFamily = font;
}

/**
 * Keeps a loaded picture's <style> elements to the picture. In the page a <style> applies to
 * the whole document, so a rule such as `text { fill: white }` would restyle the map's own
 * labels. Each selector is put under the symbol's id instead: browsers style what a <use> draws
 * by matching the elements inside the symbol, so the picture still gets its styling. Keyframes
 * and font faces are renamed to the picture's own, so they don't replace the page's or another
 * picture's. A rule that can't be scoped is dropped, and @import isn't loaded.
 */
function scopePictureStyles(symbol: SVGSymbolElement, symbolId: string): void {
    const sheets: [Element, CSSStyleSheet][] = [];
    for (const style of symbol.querySelectorAll('style')) {
        const type = style.getAttribute('type');
        const sheet = new CSSStyleSheet();
        try {
            if (type && type.trim().toLowerCase() !== 'text/css') throw new Error('not CSS');
            sheet.replaceSync(style.textContent ?? '');
            sheets.push([style, sheet]);
        } catch {
            style.remove();
        }
    }
    const renames: Renames = { keyframes: new Map(), fonts: new Map() };
    for (const [, sheet] of sheets) collectNames(sheet, symbolId, renames);
    for (const [style, sheet] of sheets) {
        scopeRules(sheet, symbolId, renames, false);
        style.textContent = [...sheet.cssRules].map((rule) => rule.cssText).join('\n');
    }
    for (const element of symbol.querySelectorAll<SVGElement>('[style]')) renameIn(element.style, renames);
    for (const element of symbol.querySelectorAll('[font-family]')) {
        element.setAttribute('font-family', renameList(element.getAttribute('font-family') ?? '', renames.fonts, fontKey, (name) => JSON.stringify(name)));
    }
}

function collectNames(parent: CSSStyleSheet | CSSGroupingRule, symbolId: string, renames: Renames): void {
    for (let i = 0; i < parent.cssRules.length; i++) {
        const rule = parent.cssRules[i];
        if (rule instanceof CSSKeyframesRule) {
            const name = `${symbolId}-${rule.name}`;
            renames.keyframes.set(rule.name, name);
            rule.name = name;
        } else if (rule instanceof CSSFontFaceRule) {
            const family = rule.style.getPropertyValue('font-family');
            const name = `${symbolId}-${unquote(family)}`;
            // Firefox won't set a font face's descriptors, so the rule is written again.
            const descriptors = [...Array(rule.style.length).keys()].map((k) => rule.style.item(k))
                .filter((p) => p !== 'font-family').map((p) => `${p}: ${rule.style.getPropertyValue(p)};`);
            parent.deleteRule(i);
            try {
                if (!family) throw new Error('no family');
                parent.insertRule(`@font-face { font-family: ${JSON.stringify(name)}; ${descriptors.join(' ')} }`, i);
                renames.fonts.set(fontKey(family), name);
            } catch {
                i--;
            }
        } else if (rule instanceof CSSGroupingRule) {
            collectNames(rule, symbolId, renames);
        }
    }
}

function scopeRules(parent: CSSStyleSheet | CSSGroupingRule, symbolId: string, renames: Renames, nested: boolean): void {
    for (let i = parent.cssRules.length - 1; i >= 0; i--) {
        const rule = parent.cssRules[i];
        if (rule instanceof CSSStyleRule) {
            // Each selector on its own, so each keeps its own specificity. A nested one is
            // relative to its parent rule (`rect` there means `& rect`), and is scoped too, so
            // that `:not(&)` can't reach outside the picture.
            const before = rule.selectorText;
            rule.selectorText = splitSelectors(before).map((selector) => {
                let s = selector.replace(/:root\b/gi, `[${PICTURE_ROOT}]`);
                if (nested && !s.includes('&')) s = `& ${s}`;
                return `#${symbolId} :is(${s})`;
            }).join(', ');
            if (rule.selectorText === before) {
                parent.deleteRule(i);
                continue;
            }
            renameIn(rule.style, renames);
            scopeRules(rule, symbolId, renames, true);
        } else if (rule instanceof CSSMediaRule || rule instanceof CSSSupportsRule
            || rule instanceof CSSLayerBlockRule || rule instanceof CSSContainerRule) {
            scopeRules(rule, symbolId, renames, nested);
        } else if (isNestedDeclarations(rule)) {
            renameIn(rule.style, renames);
        } else if (!(rule instanceof CSSKeyframesRule || rule instanceof CSSFontFaceRule
            || rule instanceof CSSNamespaceRule || rule instanceof CSSLayerStatementRule)) {
            // Anything else (@scope, @page) would reach outside the picture.
            parent.deleteRule(i);
        }
    }
}

// Declarations that follow a nested rule inside a style rule (CSS nesting).
function isNestedDeclarations(rule: CSSRule): rule is CSSRule & { style: CSSStyleDeclaration } {
    const type = (globalThis as { CSSNestedDeclarations?: abstract new () => CSSRule }).CSSNestedDeclarations;
    return !!type && rule instanceof type;
}

/** One z-level, or the custom layer: groups drawn in order, so labels and borders stay above fills (#1038). */
class Layer {
    readonly g = svg('g');
    /** The game's background picture (#3205), under the rest. */
    readonly background = svg('g', { class: 'qv-map-background' });
    readonly grid = svg('g');
    readonly fills = svg('g');
    readonly shapes = svg('g');
    readonly lines = svg('g', { 'stroke-linecap': 'round', 'stroke-linejoin': 'miter', fill: 'none' });
    readonly labels = svg('g', { class: 'qv-map-labels' });
    /** The host's own drawing (MapView.overlay), above the rest. */
    readonly overlay = svg('g');

    constructor(readonly z: number) {
        this.g.append(this.background, this.grid, this.fills, this.shapes, this.lines, this.labels, this.overlay);
        this.g.dataset.z = String(z);
    }

    clear(): void {
        for (const group of [this.background, this.grid, this.fills, this.shapes, this.lines, this.labels, this.overlay]) group.replaceChildren();
    }
}

class SvgMap implements MapView {
    readonly #host: MapHost;
    readonly #svg: SVGSVGElement;
    readonly #defs = svg('defs');
    readonly #viewport = svg('g');
    readonly #levelsGroup = svg('g');
    readonly #levels = new Map<number, Layer>();
    readonly #custom = new Layer(NaN);
    readonly #zoomButtons: HTMLElement;
    readonly #prefix = `qv-map-${++instanceCount}`;
    readonly #resizeObserver: ResizeObserver;

    #scale = 30;
    #currentZ = 0;
    #drawingCustom = false;
    // True from a room's box or label until the next call that isn't a line: the exits Core draws
    // straight after a room, which go on the room's level even while the custom layer is shown.
    #drawingRoom = false;
    #firstBox = true;
    #respondToClicks = false;
    #interactive = true;

    readonly #ids: Record<IdKind, Map<string, Element>> = { objects: new Map(), svg: new Map(), images: new Map() };
    readonly #symbols = new Map<string, string>();
    #symbolCount = 0;
    #shapePoints: Point[] = [];

    // The view: the map point at the centre, and the zoom.
    #centre: Point = { x: 0, y: 0 };
    #zoom = 1;
    #gestureScale = 1;
    readonly #wheelGestures = new WheelGestures();

    // The player's dot, or the game's picture for the player (#3204), and the picture's URL.
    #player: SVGCircleElement | SVGImageElement | null = null;
    #playerImage = '';
    // Pictures that didn't load: the player is a dot instead, rather than nothing.
    readonly #failedPlayerImages = new Set<string>();
    #playerAt: Point = { x: 0, y: 0 };
    // The game's background picture (#3205) and its level: kept here rather than only in its
    // level, so a level made again after clearAllLayers gets it back.
    #background: { image: SVGImageElement; z: number } | null = null;
    #animation: { kind: 'player' | 'centre'; from: Point; to: Point; start: number } | null = null;
    #frame = 0;

    readonly #pointers = new Map<number, Point>();
    readonly #pointerTypes = new Map<number, string>();
    #press: { start: Point; dragged: boolean } | null = null;
    #pinch: { distance: number } | null = null;

    constructor(container: HTMLElement, host: MapHost) {
        this.#host = host;
        const strings = host.strings();
        this.#svg = svg('svg', { class: 'qv-map-svg', role: 'group' });
        this.#svg.setAttribute('aria-label', strings.map);
        this.#custom.g.classList.add('qv-map-custom');
        this.#custom.g.setAttribute('display', 'none');
        this.#viewport.append(this.#levelsGroup, this.#custom.g);
        this.#svg.append(this.#defs, this.#viewport);

        this.#zoomButtons = document.createElement('div');
        this.#zoomButtons.className = 'qv-map-zoom';
        this.#zoomButtons.append(
            this.#button('+', strings.zoomIn, () => this.#zoomBy(ZOOM_STEP)),
            this.#button('−', strings.zoomOut, () => this.#zoomBy(1 / ZOOM_STEP)),
        );
        container.replaceChildren(this.#svg, this.#zoomButtons);

        this.#svg.addEventListener('pointerdown', (e) => this.#pointerDown(e));
        this.#svg.addEventListener('pointermove', (e) => this.#pointerMove(e));
        this.#svg.addEventListener('pointerup', (e) => this.#pointerUp(e));
        this.#svg.addEventListener('pointercancel', (e) => this.#pointerEnd(e));
        this.#svg.addEventListener('wheel', (e) => this.#wheel(e), { passive: false });
        this.#svg.addEventListener('gesturestart', (e) => {
            e.preventDefault();
            this.#gestureScale = 1;
        });
        this.#svg.addEventListener('gesturechange', (e) => this.#gesture(e));
        this.#svg.addEventListener('keydown', (e) => this.#keyDown(e));
        this.#resizeObserver = new ResizeObserver(() => this.#applyView());
        this.#resizeObserver.observe(this.#svg);
        this.#setInteractive(true);
        this.#activate(0);
    }

    call(name: string, args: unknown[]): void {
        const a = args;
        if (name !== 'drawLine') this.#drawingRoom = name === 'drawBox' || name === 'drawLabel';
        switch (name) {
            case 'setScale': {
                const scale = num(a[0]);
                if (scale > 0) this.#scale = scale;
                break;
            }
            case 'setZoom': {
                // game.mapzoom (#3203), kept in the zoom buttons' range. It's the game zooming, not
                // the player, so a move under way carries on and the map still recentres after it.
                const zoom = num(a[0]);
                if (zoom > 0) {
                    this.#zoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, zoom));
                    this.#applyView();
                }
                break;
            }
            case 'setBackground':
                this.#setBackground(a);
                break;
            case 'setCentre':
                this.#cancelAnimation();
                this.#centreOn(this.#point(a[0], a[1]));
                break;
            case 'setInteractive':
                this.#setInteractive(!!a[0] && a[0] !== 'false');
                break;
            case 'respondToClicks':
                this.#respondToClicks = !!a[0] && a[0] !== 'false';
                this.#svg.classList.toggle('qv-map-clickable', this.#respondToClicks);
                break;
            case 'drawBox':
                this.#drawBox(a);
                break;
            case 'drawLabel':
                this.#drawLabel(a);
                break;
            case 'drawPlayer':
                this.#drawPlayer(a);
                break;
            case 'drawLine':
                // drawLine(x1, y1, x2, y2, border, borderWidth[, id])
                this.#place(a[6], this.#line(a[0], a[1], a[2], a[3], a[4], a[5]), this.#target().lines);
                break;
            case 'drawArrow':
                this.#drawArrow(a);
                break;
            case 'drawGridLines':
                this.#drawGridLines(a);
                break;
            case 'drawSquare':
                this.#drawSquare(a);
                break;
            case 'addShapePoint':
                this.#shapePoints.push({ x: num(a[0]), y: num(a[1]) });
                break;
            case 'drawShape':
                this.#drawShape(a);
                break;
            case 'loadSvg':
                this.#loadSvg(a[0], a[1]);
                break;
            case 'drawSvg':
                this.#drawSvg(a);
                break;
            case 'drawImage':
                this.#drawImage(a);
                break;
            case 'setLevel':
                // Makes a level current without drawing on it, so drawing goes there (610, #3124:
                // Core replays a saved game's drawings with it).
                this.#activate(num(a[0]));
                break;
            case 'showCustomLayer': {
                // Legacy's Grid_ShowCustomLayer took the string "true"; 610 CoreGrid passes a boolean.
                const visible = a[0] === true || a[0] === 'true';
                this.#custom.g.setAttribute('display', visible ? 'inline' : 'none');
                this.#drawingCustom = visible;
                break;
            }
            case 'removeDrawing':
                for (const ids of Object.values(this.#ids)) {
                    const key = String(a[0] ?? '');
                    ids.get(key)?.remove();
                    ids.delete(key);
                }
                break;
            case 'clearCustomLayer':
                this.#custom.clear();
                this.#forgetRemoved();
                break;
            case 'clearAllLayers':
                // The map levels only, as on legacy: the custom layer and the view are kept, and the
                // player is drawn afresh (and centred on) next time.
                for (const level of this.#levels.values()) level.g.remove();
                this.#levels.clear();
                this.#player = null;
                this.#cancelAnimation();
                this.#forgetRemoved();
                this.#activate(this.#currentZ);
                // The background's level too, so the picture stays even if nothing else is drawn there
                if (this.#background) this.#level(this.#background.z);
                break;
        }
    }

    // ── MapView ──────────────────────────────────────────────────────────────

    get scale(): number {
        return this.#scale;
    }

    // Unlike drawing, which leaves higher levels above lower ones, this brings the level to the
    // front, so a faded level above it doesn't cover it.
    showLevel(z: number): void {
        const current = this.#activate(z);
        for (const level of [...this.#levels.values()].sort((p, q) => p.z - q.z)) {
            if (level !== current) this.#levelsGroup.append(level.g);
        }
        this.#levelsGroup.append(current.g);
    }

    fit(minX: number, minY: number, maxX: number, maxY: number): void {
        this.#cancelAnimation();
        const nw = this.#point(minX, minY);
        const se = this.#point(maxX, maxY);
        const width = this.#svg.clientWidth;
        const height = this.#svg.clientHeight;
        // A square's margin on each side, and no closer in than twice the scale the game draws
        // at, so a small map is easy to read without being blown up.
        const margin = this.#scale;
        if (width > 0 && height > 0) {
            const zoom = Math.min(width / (se.x - nw.x + 2 * margin), height / (se.y - nw.y + 2 * margin), 2);
            this.#zoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, zoom));
        }
        this.#centreOn({ x: (nw.x + se.x) / 2, y: (nw.y + se.y) / 2 });
    }

    centreOn(x: number, y: number): void {
        this.#cancelAnimation();
        this.#centreOn(this.#point(x, y));
    }

    view(): { x: number; y: number; zoom: number } {
        return { ...this.#centre, zoom: this.#zoom };
    }

    setView(view: { x: number; y: number; zoom: number }): void {
        this.#cancelAnimation();
        this.#zoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, view.zoom));
        this.#centreOn({ x: view.x, y: view.y });
    }

    overlay(z: number): SVGGElement {
        return this.#level(z).overlay;
    }

    destroy(): void {
        this.#resizeObserver.disconnect();
        this.#cancelAnimation();
        if (this.#frame) cancelAnimationFrame(this.#frame);
        this.#frame = 0;
    }

    // ── Drawing ──────────────────────────────────────────────────────────────

    #point(x: unknown, y: unknown): Point {
        return { x: num(x) * this.#scale, y: num(y) * this.#scale };
    }

    #level(z: number): Layer {
        let level = this.#levels.get(z);
        if (!level) {
            level = new Layer(z);
            this.#levels.set(z, level);
            // Faded until it's made current, like any level but the current one
            level.g.setAttribute('opacity', z === this.#currentZ ? '1' : String(FADED_LEVEL_OPACITY));
            if (this.#background?.z === z) level.background.append(this.#background.image);
            // Higher levels are drawn above lower ones.
            const above = [...this.#levels.values()].filter((l) => l.z > z).sort((p, q) => p.z - q.z)[0];
            this.#levelsGroup.insertBefore(level.g, above?.g ?? null);
        }
        return level;
    }

    /** Map drawing (a room, label or the player) makes its level current and fades the rest. */
    #activate(z: number): Layer {
        this.#currentZ = z;
        const current = this.#level(z);
        for (const level of this.#levels.values()) {
            level.g.setAttribute('opacity', level === current ? '1' : String(FADED_LEVEL_OPACITY));
        }
        return current;
    }

    /**
     * Where lines, arrows, grid lines and the custom drawing calls go: the custom layer while it's
     * shown, except for a room's exits, and otherwise the current level (#3125). Legacy left the
     * custom layer as soon as a room was drawn, so a game's drawing went to one layer or the other
     * depending on whether the player had moved since it showed the layer.
     */
    #target(): Layer {
        return this.#drawingCustom && !this.#drawingRoom ? this.#custom : this.#level(this.#currentZ);
    }

    #line(x1: unknown, y1: unknown, x2: unknown, y2: unknown, stroke: unknown, width: unknown): SVGLineElement {
        const start = this.#point(x1, y1);
        const end = this.#point(x2, y2);
        return svg('line', {
            x1: start.x, y1: start.y, x2: end.x, y2: end.y,
            stroke: colour(stroke), 'stroke-width': num(width),
        });
    }

    // drawBox(x, y, z, width, height, border, borderWidth, fill, sides, image): sides is a bit per
    // edge to draw, N=8, E=4, S=2, W=1. image (from 610, #2199) is the room's picture, as a URL,
    // or "" for none: it covers the room's fill, cropped to the room, under its border and label.
    #drawBox(a: unknown[]): void {
        const [x, y, z, width, height] = [num(a[0]), num(a[1]), num(a[2]), num(a[3]), num(a[4])];
        const level = this.#activate(z);
        if (this.#firstBox) {
            this.#firstBox = false;
            this.#centreOn(this.#point(x + width / 2, y + height / 2));
        }
        const corners = [this.#point(x, y), this.#point(x + width, y), this.#point(x + width, y + height), this.#point(x, y + height)];
        const [nw, se] = [corners[0], corners[2]];
        const box = { x: nw.x, y: nw.y, width: se.x - nw.x, height: se.y - nw.y };
        level.fills.append(svg('rect', { ...box, fill: colour(a[7]) }));
        const image = a[9] == null ? '' : String(a[9]).trim();
        if (image) level.fills.append(svg('image', { ...box, href: image, preserveAspectRatio: 'xMidYMid slice' }));

        const borderWidth = num(a[6]);
        if (borderWidth <= 0) return;
        const sides = num(a[8]);
        const draw = [sides & 8, sides & 4, sides & 2, sides & 1];
        // Each run of adjacent edges is one stroke, so its corners join.
        let d = '';
        if (draw.every(Boolean)) {
            d = `M${corners.map((c) => `${c.x},${c.y}`).join('L')}Z`;
        } else {
            const first = draw.findIndex((edge) => !edge);
            let open = false;
            for (let n = 1; n <= 4; n++) {
                const i = (first + n) % 4;
                if (draw[i]) {
                    const from = corners[i];
                    const to = corners[(i + 1) % 4];
                    d += open ? `L${to.x},${to.y}` : `M${from.x},${from.y}L${to.x},${to.y}`;
                    open = true;
                } else {
                    open = false;
                }
            }
        }
        if (d) level.lines.append(svg('path', { d, stroke: colour(a[5]), 'stroke-width': borderWidth }));
    }

    #drawLabel(a: unknown[]): void {
        const level = this.#activate(num(a[2]));
        const at = this.#point(a[0], a[1]);
        const text = svg('text', { x: at.x, y: at.y, 'text-anchor': 'middle', fill: colour(a[4], 'black') });
        text.textContent = a[3] == null ? '' : String(a[3]);
        level.labels.append(text);
    }

    // drawPlayer(x, y, z, radius, border, borderWidth, fill, image, imageSize): image (from 610,
    // #3204) is the game's picture for the player, as a URL, drawn imageSize pixels across in place
    // of the dot, or "" for the dot.
    #drawPlayer(a: unknown[]): void {
        const level = this.#activate(num(a[2]));
        const to = this.#point(a[0], a[1]);
        const image = a[7] == null ? '' : String(a[7]).trim();
        if (this.#player && image !== this.#playerImage) {
            // The game changed its picture: the new one takes the old one's place, where it is,
            // and moves from there.
            const old = this.#player;
            this.#player = this.#playerElement(a, image);
            old.replaceWith(this.#player);
            this.#placePlayer(this.#playerAt);
        }
        if (!this.#player) {
            this.#player = this.#playerElement(a, image);
            level.g.append(this.#player);
            this.#placePlayer(to);
            this.#cancelAnimation();
            this.#centreOn(to);
            return;
        }
        // Drawn again where it is (the game changed its picture, or looked again): nothing moves,
        // so the map stays where the player left it.
        const stays = this.#player.parentNode === level.g && !this.#animation
            && to.x === this.#playerAt.x && to.y === this.#playerAt.y;
        // Last in its level, so it's drawn above the rooms.
        level.g.append(this.#player);
        if (stays) return;
        if (!this.#host.animate()) {
            this.#cancelAnimation();
            this.#placePlayer(to);
            this.#centreOn(to);
            return;
        }
        this.#animate('player', { ...this.#playerAt }, to);
    }

    #playerElement(a: unknown[], image: string): SVGCircleElement | SVGImageElement {
        this.#playerImage = image;
        const dot = () => svg('circle', {
            class: 'qv-map-player', r: num(a[3]), stroke: colour(a[4]), 'stroke-width': num(a[5]), fill: colour(a[6]),
        });
        if (!image || this.#failedPlayerImages.has(image)) return dot();
        const size = num(a[8]) > 0 ? num(a[8]) : 24;
        const picture = svg('image', {
            class: 'qv-map-player', href: image, width: size, height: size, preserveAspectRatio: 'xMidYMid meet',
        });
        // A picture that doesn't load (a missing file, a typo) would leave the player off the map,
        // so the dot takes its place, and stays for that picture.
        picture.addEventListener('error', () => {
            this.#failedPlayerImages.add(image);
            if (this.#player !== picture) return;
            this.#player = dot();
            picture.replaceWith(this.#player);
            this.#placePlayer(this.#playerAt);
        }, { once: true });
        return picture;
    }

    #placePlayer(at: Point): void {
        this.#playerAt = at;
        const player = this.#player;
        if (!player) return;
        if (player instanceof SVGImageElement) {
            // Centred where the dot would be
            const size = num(player.getAttribute('width'));
            player.setAttribute('x', String(at.x - size / 2));
            player.setAttribute('y', String(at.y - size / 2));
        } else {
            player.setAttribute('cx', String(at.x));
            player.setAttribute('cy', String(at.y));
        }
    }

    // drawArrow(id, x1, y1, x2, y2, border, borderWidth): a line with a 10px head at its end.
    #drawArrow(a: unknown[]): void {
        const start = this.#point(a[1], a[2]);
        const end = this.#point(a[3], a[4]);
        const g = svg('g', { stroke: colour(a[5]), 'stroke-width': num(a[6]) });
        g.append(this.#line(a[1], a[2], a[3], a[4], a[5], a[6]));
        const length = Math.hypot(end.x - start.x, end.y - start.y);
        if (length > 0) {
            const ux = ((end.x - start.x) / length) * 10;
            const uy = ((end.y - start.y) / length) * 10;
            const rotate = (degrees: number): string => {
                const r = (degrees * Math.PI) / 180;
                return `${end.x + ux * Math.cos(r) - uy * Math.sin(r)},${end.y + ux * Math.sin(r) + uy * Math.cos(r)}`;
            };
            g.append(svg('path', { d: `M${rotate(150)}L${end.x},${end.y}L${rotate(-150)}` }));
        }
        this.#replace('objects', a[0], g, this.#target().lines);
    }

    // drawGridLines(minX, minY, maxX, maxY, border[, id]): one line per square, as a single path.
    #drawGridLines(a: unknown[]): void {
        const [minX, minY, maxX, maxY] = [num(a[0]), num(a[1]), num(a[2]), num(a[3])];
        let d = '';
        for (let x = minX; x <= maxX; x++) {
            const [p, q] = [this.#point(x, minY), this.#point(x, maxY)];
            d += `M${p.x},${p.y}L${q.x},${q.y}`;
        }
        for (let y = minY; y <= maxY; y++) {
            const [p, q] = [this.#point(minX, y), this.#point(maxX, y)];
            d += `M${p.x},${p.y}L${q.x},${q.y}`;
        }
        // Drawn with an id, even an empty grid replaces (so removes) the last one with that id.
        const path = svg('path', { d, stroke: colour(a[4]), 'stroke-width': 1, fill: 'none' });
        if (d || a[5] != null) this.#place(a[5], path, this.#target().grid);
    }

    // drawSquare(id, x, y, width, height, text, fill): inset by a pixel, with optional text in the middle.
    #drawSquare(a: unknown[]): void {
        const [x, y, width, height] = [num(a[1]), num(a[2]), num(a[3]), num(a[4])];
        const nw = this.#point(x, y);
        const se = this.#point(x + width, y + height);
        const fill = colour(a[6]);
        const g = svg('g');
        g.append(svg('rect', {
            x: nw.x + 1, y: nw.y + 1, width: Math.max(0, se.x - nw.x - 2), height: Math.max(0, se.y - nw.y - 2),
            fill, stroke: fill,
        }));
        if (a[5] != null && String(a[5]) !== '') {
            const centre = this.#point(x + width / 2, y + height / 2);
            const text = svg('text', { x: centre.x, y: centre.y, 'text-anchor': 'middle', fill: 'black', class: 'qv-map-label' });
            text.textContent = String(a[5]);
            g.append(text);
        }
        this.#replace('objects', a[0], g, this.#target().shapes);
    }

    // drawShape(id, border, fill, opacity): a polygon through the points addShapePoint gathered.
    #drawShape(a: unknown[]): void {
        const points = this.#shapePoints.map((p) => this.#point(p.x, p.y));
        this.#shapePoints = [];
        const polygon = svg('polygon', {
            points: points.map((p) => `${p.x},${p.y}`).join(' '), stroke: colour(a[1]), fill: colour(a[2]),
        });
        if (a[3] != null && String(a[3]) !== '') polygon.setAttribute('opacity', String(num(a[3])));
        this.#replace('objects', a[0], polygon, this.#target().shapes);
    }

    // loadSvg(data, id): keeps an SVG document as a symbol for drawSvg.
    #loadSvg(data: unknown, id: unknown): void {
        const doc = new DOMParser().parseFromString(String(data ?? ''), 'image/svg+xml');
        const source = doc.documentElement;
        if (source.nodeName !== 'svg' || doc.querySelector('parsererror')) return;
        // A game's own SVG, but nothing in it may run.
        for (const element of source.querySelectorAll('script, foreignObject')) element.remove();
        for (const element of [source, ...source.querySelectorAll('*')]) {
            for (const attribute of [...element.attributes]) {
                const unsafe = /^on/i.test(attribute.name)
                    || (/href$/i.test(attribute.name) && /^\s*javascript:/i.test(attribute.value));
                if (unsafe) element.removeAttribute(attribute.name);
            }
        }
        const symbolId = `${this.#prefix}-symbol-${++this.#symbolCount}`;
        const symbol = svg('symbol', { id: symbolId, preserveAspectRatio: 'none' });
        const viewBox = source.getAttribute('viewBox')
            ?? (source.hasAttribute('width') && source.hasAttribute('height')
                ? `0 0 ${num(source.getAttribute('width'))} ${num(source.getAttribute('height'))}` : null);
        if (viewBox) symbol.setAttribute('viewBox', viewBox);
        // Styling on the root <svg> (Lucide and Feather icons put fill="none" stroke="currentColor"
        // there) goes on a <g> round the picture, since the root itself isn't copied.
        // An <svg> filling the symbol stands in for the root, which isn't copied, so the picture's
        // `svg` and `:root` rules still find it. It also carries the root's own styling (#3407):
        // Lucide and Feather icons put fill="none" stroke="currentColor" there.
        const root = svg('svg', { [PICTURE_ROOT]: '' });
        for (const attribute of source.attributes) {
            if (ROOT_ONLY_ATTRIBUTES.has(attribute.name) || /^xmlns(:|$)/.test(attribute.name)) continue;
            root.setAttributeNS(attribute.namespaceURI, attribute.name, attribute.value);
        }
        for (const child of [...source.childNodes]) root.append(document.importNode(child, true));
        symbol.append(root);
        scopePictureStyles(symbol, symbolId);
        const previous = this.#symbols.get(String(id));
        if (previous) this.#defs.querySelector(`#${previous}`)?.remove();
        this.#defs.append(symbol);
        this.#symbols.set(String(id), symbolId);
    }

    // drawSvg(id, symbolId, x, y, width, height): a loaded symbol stretched over those squares.
    #drawSvg(a: unknown[]): void {
        const symbolId = this.#symbols.get(String(a[1]));
        if (!symbolId) {
            console.log(`No symbol loaded with id '${String(a[1])}'`);
            return;
        }
        const existing = this.#ids.svg.get(String(a[0]));
        const use = existing ?? svg('use');
        use.setAttribute('href', `#${symbolId}`);
        this.#placeBox(use, a[2], a[3], a[4], a[5]);
        if (!existing) this.#replace('svg', a[0], use, this.#target().shapes);
    }

    // setBackground(url, x, y, width, height, z): the game's background picture (from 610, #3205),
    // stretched over those squares on level z, under the rooms. It replaces the one before, and ""
    // takes it away. It doesn't make its level current: drawing it isn't the player moving.
    #setBackground(a: unknown[]): void {
        this.#background?.image.remove();
        this.#background = null;
        const url = a[0] == null ? '' : String(a[0]).trim();
        const [width, height] = [num(a[3]), num(a[4])];
        if (!url || !(width > 0) || !(height > 0)) return;
        const image = svg('image', { class: 'qv-map-background-image', href: url, preserveAspectRatio: 'none' });
        this.#placeBox(image, a[1], a[2], width, height);
        const z = num(a[5]);
        this.#background = { image, z };
        this.#level(z).background.append(image);
    }

    // drawImage(id, url, x, y, width, height): stretched over those squares, as on legacy.
    #drawImage(a: unknown[]): void {
        const existing = this.#ids.images.get(String(a[0]));
        const image = existing ?? svg('image', { preserveAspectRatio: 'none' });
        image.setAttribute('href', String(a[1] ?? ''));
        this.#placeBox(image, a[2], a[3], a[4], a[5]);
        if (!existing) this.#replace('images', a[0], image, this.#target().shapes);
    }

    #placeBox(element: Element, x: unknown, y: unknown, width: unknown, height: unknown): void {
        const nw = this.#point(x, y);
        element.setAttribute('x', String(nw.x));
        element.setAttribute('y', String(nw.y));
        element.setAttribute('width', String(Math.max(0, num(width) * this.#scale)));
        element.setAttribute('height', String(Math.max(0, num(height) * this.#scale)));
    }

    #replace(kind: IdKind, id: unknown, element: Element, group: SVGGElement): void {
        const key = String(id ?? '');
        this.#ids[kind].get(key)?.remove();
        this.#ids[kind].set(key, element);
        group.append(element);
    }

    /** Adds an item that may have an id: with one, it replaces what had that id; without, it's only added. */
    #place(id: unknown, element: Element, group: SVGGElement): void {
        if (id == null) group.append(element);
        else this.#replace('objects', id, element, group);
    }

    #forgetRemoved(): void {
        for (const ids of Object.values(this.#ids)) {
            for (const [id, element] of ids) if (!element.isConnected) ids.delete(id);
        }
    }

    // ── The view ─────────────────────────────────────────────────────────────

    #centreOn(at: Point): void {
        this.#centre = { ...at };
        this.#applyView();
    }

    #applyView(): void {
        const width = this.#svg.clientWidth;
        const height = this.#svg.clientHeight;
        const tx = width / 2 - this.#zoom * this.#centre.x;
        const ty = height / 2 - this.#zoom * this.#centre.y;
        this.#viewport.setAttribute('transform', `translate(${tx} ${ty}) scale(${this.#zoom})`);
        this.#host.viewChanged?.();
    }

    /** The map point under a point in the SVG's own pixels. */
    #toMap(x: number, y: number): Point {
        return {
            x: this.#centre.x + (x - this.#svg.clientWidth / 2) / this.#zoom,
            y: this.#centre.y + (y - this.#svg.clientHeight / 2) / this.#zoom,
        };
    }

    // Panning or zooming is the player taking charge of the view, so the dot finishes its move at
    // once and the map doesn't recentre on it afterwards.
    #panBy(dx: number, dy: number): void {
        this.#cancelAnimation();
        this.#centre = { x: this.#centre.x - dx / this.#zoom, y: this.#centre.y - dy / this.#zoom };
        this.#applyView();
    }

    /** Zooms, keeping the map point under (x, y) in the SVG, or its centre, where it is. */
    #zoomBy(factor: number, x?: number, y?: number): void {
        if (!this.#interactive) return;
        this.#cancelAnimation();
        const zoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, this.#zoom * factor));
        if (x != null && y != null) {
            const before = this.#toMap(x, y);
            this.#zoom = zoom;
            const after = this.#toMap(x, y);
            this.#centre = { x: this.#centre.x + before.x - after.x, y: this.#centre.y + before.y - after.y };
        } else {
            this.#zoom = zoom;
        }
        this.#applyView();
    }

    toGrid(clientX: number, clientY: number): Point {
        const box = this.#svg.getBoundingClientRect();
        const at = this.#toMap(clientX - box.left, clientY - box.top);
        return { x: at.x / this.#scale, y: at.y / this.#scale };
    }

    toScreen(x: number, y: number): Point {
        return {
            x: (x * this.#scale - this.#centre.x) * this.#zoom + this.#svg.clientWidth / 2,
            y: (y * this.#scale - this.#centre.y) * this.#zoom + this.#svg.clientHeight / 2,
        };
    }

    #setInteractive(on: boolean): void {
        this.#interactive = on;
        this.#zoomButtons.hidden = !on;
        this.#svg.classList.toggle('qv-map-interactive', on);
        if (on) {
            this.#svg.setAttribute('tabindex', '0');
            this.#svg.setAttribute('aria-keyshortcuts', 'ArrowUp ArrowDown ArrowLeft ArrowRight + -');
        } else {
            this.#svg.removeAttribute('tabindex');
            this.#svg.removeAttribute('aria-keyshortcuts');
            this.#press = null;
            this.#pinch = null;
        }
    }

    #button(text: string, label: string, action: () => void): HTMLButtonElement {
        const button = document.createElement('button');
        button.type = 'button';
        button.textContent = text;
        button.setAttribute('aria-label', label);
        button.addEventListener('click', action);
        return button;
    }

    // ── Animation ────────────────────────────────────────────────────────────

    // The player's dot moves to its new room, then the map recentres on it.
    #animate(kind: 'player' | 'centre', from: Point, to: Point): void {
        this.#animation = { kind, from, to, start: performance.now() };
        if (!this.#frame) this.#frame = requestAnimationFrame((t) => this.#step(t));
    }

    #step(now: number): void {
        this.#frame = 0;
        const animation = this.#animation;
        if (!animation) return;
        const t = Math.min(1, (now - animation.start) / MOVE_MS);
        const at = {
            x: animation.from.x + (animation.to.x - animation.from.x) * t,
            y: animation.from.y + (animation.to.y - animation.from.y) * t,
        };
        if (animation.kind === 'player') this.#placePlayer(at);
        else this.#centreOn(at);
        if (t < 1) {
            this.#frame = requestAnimationFrame((next) => this.#step(next));
        } else if (animation.kind === 'player') {
            this.#animate('centre', { ...this.#centre }, { ...this.#playerAt });
        } else {
            this.#animation = null;
        }
    }

    /** Stops an animation, leaving the dot where it was going and the view where it is. */
    #cancelAnimation(): void {
        const animation = this.#animation;
        if (!animation) return;
        this.#animation = null;
        if (animation.kind === 'player') this.#placePlayer(animation.to);
    }

    // ── Pointer and keyboard ─────────────────────────────────────────────────

    #local(e: PointerEvent | WheelEvent): Point {
        const box = this.#svg.getBoundingClientRect();
        return { x: e.clientX - box.left, y: e.clientY - box.top };
    }

    #pointerDown(e: PointerEvent): void {
        if (e.pointerType === 'mouse' && e.button !== 0) return;
        // A primary pointer is the first of its type down, so any others of that type left from
        // before lost their up or cancel (the map was hidden mid-touch): without this, every tap
        // would count as two (#3251). A pointer of another type (a mouse beside a finger) is real.
        if (e.isPrimary) {
            for (const [id, type] of this.#pointerTypes) {
                if (type === e.pointerType) this.#forget(id);
            }
        }
        this.#pointers.set(e.pointerId, this.#local(e));
        this.#pointerTypes.set(e.pointerId, e.pointerType);
        if (this.#pointers.size === 1) {
            this.#press = { start: this.#local(e), dragged: false };
        } else {
            // A second finger makes it a pinch, not a click, even on a map that doesn't zoom:
            // otherwise each finger's lift would click (#3251).
            this.#press = null;
            if (this.#pointers.size === 2 && this.#interactive) this.#pinch = { distance: this.#pointerDistance() };
        }
        if (this.#interactive) this.#svg.setPointerCapture(e.pointerId);
    }

    #pointerMove(e: PointerEvent): void {
        const last = this.#pointers.get(e.pointerId);
        if (!last) return;
        const at = this.#local(e);
        this.#pointers.set(e.pointerId, at);
        if (!this.#interactive) {
            if (this.#press && Math.hypot(at.x - this.#press.start.x, at.y - this.#press.start.y) > DRAG_THRESHOLD_PX) {
                this.#press.dragged = true;
            }
            return;
        }
        if (this.#pinch && this.#pointers.size === 2) {
            const distance = this.#pointerDistance();
            if (this.#pinch.distance > 0) {
                const [p, q] = [...this.#pointers.values()];
                this.#zoomBy(distance / this.#pinch.distance, (p.x + q.x) / 2, (p.y + q.y) / 2);
            }
            this.#pinch.distance = distance;
            return;
        }
        const press = this.#press;
        if (!press) return;
        if (!press.dragged && Math.hypot(at.x - press.start.x, at.y - press.start.y) <= DRAG_THRESHOLD_PX) return;
        if (!press.dragged) {
            press.dragged = true;
            this.#svg.classList.add('qv-map-dragging');
            this.#panBy(at.x - press.start.x, at.y - press.start.y);
        } else {
            this.#panBy(at.x - last.x, at.y - last.y);
        }
    }

    #pointerUp(e: PointerEvent): void {
        const press = this.#press;
        const wasPinch = !!this.#pinch;
        this.#pointerEnd(e);
        if (!press || press.dragged || wasPinch) return;
        const at = this.#toMap(press.start.x, press.start.y);
        this.#host.clicked?.(at.x / this.#scale, at.y / this.#scale);
        if (this.#respondToClicks) {
            this.#host.gridSquareClicked(Math.floor(at.x / this.#scale), Math.floor(at.y / this.#scale));
        }
    }

    #pointerEnd(e: PointerEvent): void {
        this.#forget(e.pointerId);
    }

    #forget(pointerId: number): void {
        this.#pointers.delete(pointerId);
        this.#pointerTypes.delete(pointerId);
        if (this.#pointers.size < 2) this.#pinch = null;
        if (this.#pointers.size === 0) {
            this.#press = null;
            this.#svg.classList.remove('qv-map-dragging');
        }
    }

    #pointerDistance(): number {
        const [p, q] = [...this.#pointers.values()];
        return p && q ? Math.hypot(p.x - q.x, p.y - q.y) : 0;
    }

    #wheel(e: WheelEvent): void {
        if (!this.#interactive) return;
        e.preventDefault();
        // deltaMode first: Firefox reports a mouse wheel in pixels unless it's read before the deltas.
        const deltaMode = e.deltaMode;
        const action = this.#wheelGestures.action({
            ctrlKey: e.ctrlKey, deltaMode, deltaX: e.deltaX, deltaY: e.deltaY,
            wheelDeltaY: (e as WheelEvent & { wheelDeltaY?: number }).wheelDeltaY, timeStamp: e.timeStamp,
        });
        if (action === 'pan') {
            this.#panBy(-e.deltaX, -e.deltaY);
            return;
        }
        const pixels = deltaMode === WheelEvent.DOM_DELTA_LINE ? e.deltaY * 33 : e.deltaY;
        const at = this.#local(e);
        // A touchpad pinch comes as a stream of wheel events with ctrlKey set and small deltas, a
        // few pixels each, so it zooms by much more per pixel than a wheel notch (about 100
        // pixels, one step of legacy's 1.1) does, or a pinch barely moves the map.
        this.#zoomBy(action === 'pinch' ? 2 ** (-pixels / 50) : 1.1 ** (-pixels / 100), at.x, at.y);
    }

    // Safari sends a touchpad pinch as gesture events instead, with the scale since it started.
    #gesture(e: Event & { scale?: number; clientX?: number; clientY?: number }): void {
        if (!this.#interactive || e.scale == null) return;
        e.preventDefault();
        const box = this.#svg.getBoundingClientRect();
        this.#zoomBy(e.scale / this.#gestureScale, (e.clientX ?? 0) - box.left, (e.clientY ?? 0) - box.top);
        this.#gestureScale = e.scale;
    }

    #keyDown(e: KeyboardEvent): void {
        if (!this.#interactive || e.altKey || e.ctrlKey || e.metaKey) return;
        const pans: Record<string, [number, number]> = {
            ArrowUp: [0, KEY_PAN_PX], ArrowDown: [0, -KEY_PAN_PX], ArrowLeft: [KEY_PAN_PX, 0], ArrowRight: [-KEY_PAN_PX, 0],
        };
        if (pans[e.key]) {
            this.#panBy(...pans[e.key]);
        } else if (e.key === '+' || e.key === '=') {
            this.#zoomBy(ZOOM_STEP);
        } else if (e.key === '-' || e.key === '_') {
            this.#zoomBy(1 / ZOOM_STEP);
        } else {
            return;
        }
        e.preventDefault();
        // Not a key press that continues a wait (main.ts).
        e.stopPropagation();
    }
}

export function create(container: HTMLElement, host: MapHost): MapRenderer {
    return new SvgMap(container, host);
}

/** The renderer with what the editor's map needs as well (MapView). */
export function createView(container: HTMLElement, host: MapHost): MapView {
    return new SvgMap(container, host);
}
