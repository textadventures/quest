// What the editor's map draws (issue #2917), worked out from a game's MapData without the DOM, so
// Node can test it (test/editor-scene.test.mjs). editor-map.ts draws it.
//
// Rooms, their labels, exits' lines and the start room's dot go through the same renderer calls
// CoreGrid makes, with the same arguments, so they look as they would to the player. What only
// the editor shows (room names, what's in each room, hidden exits, overlaps, conflicts and the
// selection) is drawn by editor-map.ts above them.

import { type Direction, type MapData, type MapExit, type MapLayout, type MapObject, type MapRoom, layoutMap, packIslands } from './layout.ts';

/** A room's square on the map, in grid squares, with its island moved into place. */
export interface SceneRoom {
    name: string;
    x: number;
    y: number;
    z: number;
    width: number;
    length: number;
    /**
     * Where the player's map puts the room's top-left corner, for drawing on the map (#3128):
     * the room's position before its island was moved. Only for a room reached through exits
     * from the start room, as the player's map puts anything else on a new level of its own.
     */
    position?: { x: number; y: number };
}

/** A line, in grid squares. */
export interface SceneLine {
    exit: string;
    x1: number;
    y1: number;
    x2: number;
    y2: number;
    z: number;
}

/**
 * An exit, for saying which one: exits are often unnamed, so by the room it leads from, and
 * which way, in the game's own word for it (its alias), or else the direction.
 */
export interface SceneExit {
    name: string;
    from: string;
    to: string;
    direction: string;
    length: number;
    offsetX: number;
    offsetY: number;
}

/**
 * Where an exit, or a room inside this one, would put a room that's already somewhere else,
 * when it isn't just an exit and its return exit disagreeing (ScenePair): a loop whose
 * distances don't add up, say.
 */
export interface SceneConflict extends SceneRoom {
    exit?: SceneExit;
    child?: string;
}

/**
 * An exit and its return exit that don't agree on how long the way between them is, or where
 * it starts (their offsets should be opposites), so the map can't draw them in one place. Which
 * of the two is wrong is the author's to say.
 */
export interface ScenePair {
    exit: SceneExit;
    back: SceneExit;
    lengthsDiffer: boolean;
    offsetsDiffer: boolean;
    /** Both exits' lines, where they have them (up, down, in and out have none). */
    lines: SceneLine[];
    /** The two rooms. */
    rooms: SceneRoom[];
}

/**
 * What's in a room (issue #3147). It's listed in the room when there's space, or else counted,
 * but only counted in a room whose middle has something else in it already: a label of its own,
 * or another room.
 */
export interface SceneContents {
    room: SceneRoom;
    objects: MapObject[];
    listable: boolean;
}

export interface Scene {
    layout: MapLayout;
    /** Pixels per grid square. */
    scale: number;
    /** Renderer calls (MapRenderer.call), in order. */
    calls: [string, unknown[]][];
    /** Every room, in the order they're drawn: a room inside another after it. */
    rooms: SceneRoom[];
    /** Exits the player's map doesn't draw because they're hidden (visible = false). */
    hiddenExits: SceneLine[];
    /** Every compass exit's line, hidden or not, for finding the exit at a point (exitAt). */
    exitLines: SceneLine[];
    /**
     * Rooms with no label of their own, which the editor names: in the middle, or along the top
     * for the start room (whose middle has the player's dot) and a room with another inside it.
     * Not a room with another drawn over it in the same place, which can't be seen.
     */
    unlabelled: (SceneRoom & { top: boolean })[];
    /**
     * What's in each room that has anything in it, in the order the rooms are drawn. Not a room
     * with another drawn over it in the same place: it can't be seen, so what's in it isn't shown
     * either. The author finds it in the tree.
     */
    contents: SceneContents[];
    /** Rooms that overlap another on the same level. */
    overlapping: SceneRoom[];
    conflicts: SceneConflict[];
    mismatchedPairs: ScenePair[];
    /** Pairs of rooms on the same level that overlap, by name. */
    overlaps: [string, string][];
    /**
     * Every level with something on it, lowest first: a room, the background picture, or a conflict, which can put a room
     * on a level no room is on. Each level's overlay is shown only while it's chosen, so a level
     * left out here would show its marks on every level, and the author couldn't choose it (#3250).
     */
    levels: number[];
    /** The start room, if there is one. */
    start?: SceneRoom;
    /** The squares the rooms cover, on all levels. */
    bounds: { minX: number; minY: number; maxX: number; maxY: number };
}

export interface SceneOptions {
    /** The URL to draw a room's picture (grid_image) from, or undefined for none. */
    imageUrl?(file: string): string | undefined;
}

// What 610 CoreGrid draws the player with (Grid_DrawPlayerInRoom), in pixels at the map's scale.
export const PLAYER_RADIUS = 5;
export const PLAYER_BORDER = 2;

function sceneExit(exit: MapExit): SceneExit {
    return {
        name: exit.name, from: exit.room, to: exit.to ?? '', direction: exit.alias || exit.direction || '',
        length: exit.length, offsetX: exit.offsetX, offsetY: exit.offsetY,
    };
}

export const OPPOSITE: Partial<Record<Direction, Direction>> = {
    north: 'south', south: 'north', east: 'west', west: 'east',
    northeast: 'southwest', southwest: 'northeast', northwest: 'southeast', southeast: 'northwest',
    up: 'down', down: 'up', in: 'out', out: 'in',
};

/**
 * The exit back from where an exit leads, the opposite way, if there's exactly one, as
 * EditorCore's ExitPairs finds it.
 */
export function findReturnExit(data: MapData, exit: MapExit): MapExit | undefined {
    const opposite = exit.direction ? OPPOSITE[exit.direction] : undefined;
    if (!opposite || exit.lookOnly || !exit.to) return undefined;
    const matches = data.exits.filter(e => e !== exit && e.room === exit.to && e.to === exit.room
        && !e.lookOnly && e.direction === opposite);
    return matches.length === 1 ? matches[0] : undefined;
}

// Whether a pair puts both rooms in the same places whichever way you go: the same length (in
// and out have none), and offsets that are opposites, so both lines start from the same ends.
function pairDisagreement(exit: MapExit, back: MapExit): { lengthsDiffer: boolean; offsetsDiffer: boolean } {
    const near = (a: number, b: number) => Math.abs(a - b) < 1e-9;
    const usesLength = exit.direction !== 'in' && exit.direction !== 'out';
    return {
        lengthsDiffer: usesLength && !near(exit.length, back.length),
        offsetsDiffer: !near(exit.offsetX, -back.offsetX) || !near(exit.offsetY, -back.offsetY),
    };
}

/** Whether two rooms are in the same place and the same size, as rooms joined by in and out are. */
export function sameBox(a: SceneRoom, b: SceneRoom): boolean {
    return a.z === b.z && a.x === b.x && a.y === b.y && a.width === b.width && a.length === b.length;
}

const boxKey = (r: SceneRoom) => `${r.x},${r.y},${r.z},${r.width},${r.length}`;

export function buildScene(data: MapData, options: SceneOptions = {}): Scene {
    const layout = layoutMap(data);
    const offsets = packIslands(layout.islands);
    const rooms = new Map(data.rooms.map(r => [r.name, r]));
    const exits = new Map(data.exits.map(e => [e.name, e]));

    const sceneRooms = new Map<string, SceneRoom>();
    for (const placed of layout.rooms) {
        const offset = offsets[placed.island];
        sceneRooms.set(placed.room.name, {
            name: placed.room.name,
            x: placed.x + offset.dx,
            y: placed.y + offset.dy,
            z: placed.z,
            width: placed.room.width,
            length: placed.room.length,
            ...(data.startRoom && placed.island === 0 ? { position: { x: placed.x, y: placed.y } } : {}),
        });
    }

    // A room inside another is drawn after it, as Grid_DrawRoom draws a room's parent first.
    const depth = (room: MapRoom): number => {
        let d = 0;
        for (let r = room.parent; r && rooms.has(r) && d < rooms.size; r = rooms.get(r)!.parent) d++;
        return d;
    };
    const drawOrder = data.rooms
        .map((room, index) => ({ room, index, depth: depth(room) }))
        .sort((a, b) => a.depth - b.depth || a.index - b.index)
        .map(r => r.room);

    const islandOf = new Map(layout.rooms.map(p => [p.room.name, p.island]));
    const exitColour = data.exitColour ?? 'Black';
    const exitWidth = data.exitWidth ?? 1;
    const calls: [string, unknown[]][] = [];
    const hiddenExits: SceneLine[] = [];
    const linesByExit = new Map<string, SceneLine>();
    const unlabelled: (SceneRoom & { top: boolean })[] = [];
    // Not a room with the same box: CoreGrid puts rooms joined by in and out in the same place, and
    // neither is inside the other (#3249)
    const encloses = (outer: SceneRoom, inner: SceneRoom) => outer !== inner && outer.z === inner.z
        && !sameBox(outer, inner)
        && inner.x >= outer.x && inner.y >= outer.y
        && inner.x + inner.width <= outer.x + outer.width && inner.y + inner.length <= outer.y + outer.length;
    const allRooms = [...sceneRooms.values()];
    // A room with another drawn over it in the same box can't be seen, so the editor doesn't name
    // it or show what's in it: the names would be drawn one over the other (#3249)
    const covered = new Set<string>();
    const drawnLater = new Set<string>();
    for (const room of [...drawOrder].reverse()) {
        const box = boxKey(sceneRooms.get(room.name)!);
        if (drawnLater.has(box)) covered.add(room.name);
        drawnLater.add(box);
    }
    const startBox = data.startRoom ? sceneRooms.get(data.startRoom) : undefined;

    // The game's background picture (#3205), under the rooms. Always, with "" for none: the map
    // keeps a background through clearAllLayers, so one the game no longer has must be taken away.
    // The start room's island isn't moved, so its squares are where the player's map puts them.
    const background = data.background;
    const backgroundUrl = background ? options.imageUrl?.(background.image) ?? '' : '';
    calls.push(['setBackground', backgroundUrl && background
        ? [backgroundUrl, background.x, background.y, background.width, background.height, background.level]
        : ['']]);

    for (const room of drawOrder) {
        const at = sceneRooms.get(room.name)!;
        const image = room.image ? options.imageUrl?.(room.image) ?? '' : '';
        calls.push(['drawBox', [
            at.x, at.y, at.z, room.width, room.length,
            room.border ?? 'Black', room.borderWidth, room.fill ?? 'White', room.borderSides, image,
        ]]);
        if (room.label) {
            // Where Grid_DrawRoom puts it
            calls.push(['drawLabel', [at.x + room.width / 2, at.y + room.length / 2 - 0.5, at.z, room.label, room.labelColour ?? 'Black']]);
        } else if (!covered.has(room.name)) {
            // Along the top in the start room's box, too, clear of the player's dot
            unlabelled.push({
                ...at,
                top: room.name === data.startRoom || (!!startBox && sameBox(at, startBox)) || allRooms.some(r => encloses(at, r)),
            });
        }

        // Its exits' lines, on its level. Grid_DrawRoom draws an exit only when it's visible and
        // has a length; the editor shows the hidden ones its own way.
        const offset = offsets[islandOf.get(room.name)!];
        for (const line of layout.exits) {
            if (line.exit.room !== room.name || line.exit.length <= 0) continue;
            const shifted = {
                exit: line.exit.name,
                x1: line.x1 + offset.dx, y1: line.y1 + offset.dy,
                x2: line.x2 + offset.dx, y2: line.y2 + offset.dy,
                z: line.z,
            };
            linesByExit.set(line.exit.name, shifted);
            if (line.exit.visible) {
                calls.push(['drawLine', [shifted.x1, shifted.y1, shifted.x2, shifted.y2, exitColour, exitWidth]]);
            } else {
                hiddenExits.push(shifted);
            }
        }
    }

    const start = data.startRoom ? sceneRooms.get(data.startRoom) : undefined;
    if (start) {
        calls.push(['drawPlayer', [start.x + start.width / 2, start.y + start.length / 2, start.z, PLAYER_RADIUS, 'black', PLAYER_BORDER, 'yellow']]);
    }

    const overlapNames = new Set(layout.overlaps.flat());

    // An exit that disagrees with the map because it and its return exit don't match is shown as
    // that pair, which the author can put right; anything else (a loop that doesn't add up, a
    // room inside another) as where it would put the room.
    const mismatchedPairs: ScenePair[] = [];
    const seenPairs = new Set<string>();
    const looseConflicts = layout.conflicts.filter(c => {
        const exit = c.exit ? exits.get(c.exit) : undefined;
        const back = exit ? findReturnExit(data, exit) : undefined;
        if (!exit || !back) return true;
        const disagreement = pairDisagreement(exit, back);
        if (!disagreement.lengthsDiffer && !disagreement.offsetsDiffer) return true;
        const key = [exit.name, back.name].sort().join('\n');
        if (!seenPairs.has(key)) {
            seenPairs.add(key);
            // The exit walked first, then the one that disagreed with it
            mismatchedPairs.push({
                exit: sceneExit(back),
                back: sceneExit(exit),
                ...disagreement,
                lines: [linesByExit.get(back.name), linesByExit.get(exit.name)].filter((l): l is SceneLine => !!l),
                rooms: [sceneRooms.get(back.room), sceneRooms.get(exit.room)].filter((r): r is SceneRoom => !!r),
            });
        }
        return false;
    });
    const conflicts: SceneConflict[] = looseConflicts.map(c => {
        const room = rooms.get(c.room)!;
        const offset = offsets[islandOf.get(c.room)!];
        return {
            name: c.room,
            x: c.expected.x + offset.dx,
            y: c.expected.y + offset.dy,
            z: c.expected.z,
            width: room.width,
            length: room.length,
            exit: c.exit ? sceneExit(exits.get(c.exit)!) : undefined,
            child: c.child,
        };
    });

    const all = [...sceneRooms.values()];
    const ordered = drawOrder.map(r => sceneRooms.get(r.name)!);

    const objectsByRoom = new Map<string, MapObject[]>();
    for (const object of data.objects ?? []) {
        if (!sceneRooms.has(object.room)) continue;
        const list = objectsByRoom.get(object.room) ?? [];
        list.push(object);
        objectsByRoom.set(object.room, list);
    }
    const contents: SceneContents[] = ordered.filter(r => objectsByRoom.has(r.name) && !covered.has(r.name)).map(r => ({
        room: r,
        objects: objectsByRoom.get(r.name)!,
        listable: !rooms.get(r.name)!.label && !allRooms.some(other => encloses(r, other)),
    }));
    return {
        layout,
        scale: data.scale && data.scale > 0 ? data.scale : 30,
        calls,
        rooms: ordered,
        hiddenExits,
        exitLines: [...linesByExit.values()],
        unlabelled,
        contents,
        overlapping: ordered.filter(r => overlapNames.has(r.name)),
        conflicts,
        mismatchedPairs,
        overlaps: layout.overlaps,
        // With the background picture's level, so the author can choose it to see the picture
        levels: [...new Set([...[...all, ...conflicts].map(r => r.z), ...(backgroundUrl && background ? [background.level] : [])])]
            .sort((a, b) => a - b),
        start,
        bounds: all.length === 0
            ? { minX: 0, minY: 0, maxX: 0, maxY: 0 }
            : {
                minX: Math.min(...all.map(r => r.x)),
                minY: Math.min(...all.map(r => r.y)),
                maxX: Math.max(...all.map(r => r.x + r.width)),
                maxY: Math.max(...all.map(r => r.y + r.length)),
            },
    };
}

/**
 * The room at a point on a level, in grid squares: the smallest one there, so a room inside
 * another is picked over the one around it. Of two the same size, the one drawn last, which is
 * the one you see (#3249).
 */
export function roomAt(scene: Scene, x: number, y: number, z: number): string | undefined {
    let best: SceneRoom | undefined;
    for (const room of scene.rooms) {
        if (room.z !== z || x < room.x || y < room.y || x > room.x + room.width || y > room.y + room.length) continue;
        if (!best || room.width * room.length <= best.width * best.length) best = room;
    }
    return best?.name;
}

/**
 * The exit whose line passes within tolerance of a point on a level, in grid squares: the
 * nearest if more than one does, or the first drawn where an exit and its exit back share a line.
 */
export function exitAt(scene: Scene, x: number, y: number, z: number, tolerance: number): string | undefined {
    let best: string | undefined;
    let bestDistance = tolerance + 1e-9;
    for (const line of scene.exitLines) {
        if (line.z !== z) continue;
        const distance = distanceToSegment(x, y, line);
        if (distance < bestDistance) {
            best = line.exit;
            bestDistance = distance;
        }
    }
    return best;
}

function distanceToSegment(x: number, y: number, line: SceneLine): number {
    const dx = line.x2 - line.x1;
    const dy = line.y2 - line.y1;
    const lengthSquared = dx * dx + dy * dy;
    const t = lengthSquared === 0 ? 0 : Math.max(0, Math.min(1, ((x - line.x1) * dx + (y - line.y1) * dy) / lengthSquared));
    return Math.hypot(x - (line.x1 + t * dx), y - (line.y1 + t * dy));
}

/**
 * The squares a level's rooms cover, or its conflicts' on a level with no rooms (#3250), or
 * undefined if it has neither. A conflict on a level with rooms is left out, as in bounds.
 */
export function levelBounds(scene: Scene, z: number): Scene['bounds'] | undefined {
    const onLevel = (r: SceneRoom) => r.z === z;
    const rooms = scene.rooms.some(onLevel) ? scene.rooms.filter(onLevel) : scene.conflicts.filter(onLevel);
    if (rooms.length === 0) return undefined;
    return {
        minX: Math.min(...rooms.map(r => r.x)),
        minY: Math.min(...rooms.map(r => r.y)),
        maxX: Math.max(...rooms.map(r => r.x + r.width)),
        maxY: Math.max(...rooms.map(r => r.y + r.length)),
    };
}

/**
 * The object listed at a point in a room, if any: lines is what fitObjects gave, drawn from top
 * (the first line's top edge) down, lineHeight apart, and a point counts if it's between the
 * room's sides. All in grid squares.
 */
export function objectAt(
    lines: readonly FittedObject[], room: SceneRoom, top: number, lineHeight: number, x: number, y: number,
): string | undefined {
    if (x < room.x || x > room.x + room.width || y < top) return undefined;
    const index = Math.floor((y - top) / lineHeight);
    return index < lines.length ? lines[index].object : undefined;
}

/** A line of a room's list of objects: an object, or how many more there are. */
export interface FittedObject {
    text: string;
    /** The object's name, or undefined for the line that says how many more. */
    object?: string;
}

/**
 * What's in a room, a line each, fitted to the space under its name: each cut short with an
 * ellipsis if it's too wide, and if there are more than fit, as many as fit with a line saying
 * how many more (more). Null when they can't be listed at all, when not even one, or two for a
 * room with two or more, fits: the room then shows how many there are instead.
 */
export function fitObjects(
    objects: readonly { name: string }[], width: number, height: number, lineHeight: number,
    measure: (s: string) => number, more: (count: number) => string,
): FittedObject[] | null {
    if (objects.length === 0) return [];
    const lineCount = Math.floor(height / lineHeight);
    if (lineCount < Math.min(objects.length, 2)) return null;
    const shown = objects.length <= lineCount ? objects.length : lineCount - 1;
    const lines: FittedObject[] = [];
    for (const object of objects.slice(0, shown)) {
        const [text] = fitLabel(object.name, width, lineHeight, lineHeight, measure, 1);
        if (!text) return null;
        lines.push({ text, object: object.name });
    }
    if (shown < objects.length) {
        const [text] = fitLabel(more(objects.length - shown), width, lineHeight, lineHeight, measure, 1);
        if (!text) return null;
        lines.push({ text });
    }
    return lines;
}

/**
 * A room's name broken into lines that fit its square: wrapped at spaces, as many lines as fit
 * (at most maxLines), with an ellipsis where it's cut short. Empty when not even one character
 * and the ellipsis fit. width, height and lineHeight are in whatever units measure gives.
 */
export function fitLabel(
    text: string, width: number, height: number, lineHeight: number,
    measure: (s: string) => number, maxLines = 3,
): string[] {
    const lineCount = Math.min(maxLines, Math.floor(height / lineHeight));
    const words = text.trim().split(/\s+/).filter(Boolean);
    if (lineCount < 1 || words.length === 0) return [];

    const lines: string[] = [];
    for (const word of words) {
        const last = lines.length > 0 ? lines[lines.length - 1] : null;
        if (last !== null && measure(`${last} ${word}`) <= width) {
            lines[lines.length - 1] = `${last} ${word}`;
        } else {
            lines.push(word);
        }
    }

    const cut = lines.length > lineCount;
    const kept = lines.slice(0, lineCount);
    const fitted: string[] = [];
    for (let i = 0; i < kept.length; i++) {
        const line = kept[i];
        const isLast = i === kept.length - 1;
        if (measure(line) <= width && !(isLast && cut)) {
            fitted.push(line);
            continue;
        }
        // Too wide, or the last line of a name that goes on: as much as fits, then an ellipsis
        let end = line.length;
        if (isLast && cut && measure(`${line}…`) <= width) {
            fitted.push(`${line}…`);
            break;
        }
        while (end > 0 && measure(`${line.slice(0, end).trimEnd()}…`) > width) end--;
        if (end === 0) break;
        fitted.push(`${line.slice(0, end).trimEnd()}…`);
        // Anything after a line that had to be cut short would read as the wrong name
        break;
    }
    return fitted;
}
