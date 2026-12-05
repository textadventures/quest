// What adding rooms and exits from the editor's map (issue #3142) needs to know, worked out
// without the DOM so Node can test it (test/editor-edits.test.mjs): which ways out of a room are
// free for a new exit, where each one's handle goes, and what's already on the square a new room
// that way would go to. editor-map.ts draws the handles.
//
// It's topology only: a new room's place comes from its exit, as the map lays out any room, so
// nothing here moves a room or changes an exit's length. That waits for QV7 (#3138).

import { type Scene, type SceneRoom, OPPOSITE } from './editor-scene.ts';
import { type Direction, type MapData, type MapExit, type MapRoom, placeThroughExit } from './layout.ts';

/** The compass directions, in the order the editor's exits control lists them (Core's "compass"). */
export const COMPASS_ORDER: Direction[] = [
    'northwest', 'north', 'northeast', 'west', 'east', 'southwest', 'south', 'southeast',
    'up', 'down', 'in', 'out',
];

/** The directions with a side or corner of the room's square, for a handle there. */
export const SIDE_DIRECTIONS: Direction[] = COMPASS_ORDER.slice(0, 8);

/** The directions with no side of the square, which the map offers in a bar of their own. */
export const LEVEL_DIRECTIONS: Direction[] = ['up', 'down', 'in', 'out'];

/** A way out of a room that has no exit yet. */
export interface ExitHandle {
    direction: Direction;
    /**
     * Where its exit's line would start, on the room's edge, in grid squares (undefined for up,
     * down, in and out, which have no line).
     */
    x?: number;
    y?: number;
    /** Which way the line would go, for placing the handle just outside the room. */
    dx: number;
    dy: number;
    /**
     * The room already on the square a new room that way would go to: the map offers to connect
     * to it rather than make a room on top of it.
     */
    occupant?: string;
}

const STEP: Partial<Record<Direction, [number, number]>> = {
    north: [0, -1], northeast: [1, -1], east: [1, 0], southeast: [1, 1],
    south: [0, 1], southwest: [-1, 1], west: [-1, 0], northwest: [-1, -1],
};

// What a new room is made with: editor_room's grid size, and a new exit's length and offsets
const NEW_ROOM: MapRoom = {
    name: '', width: 1, length: 1, borderWidth: 1, borderSides: 15,
    parentOffsetAuto: true, parentOffsetX: 0, parentOffsetY: 0,
};
const newExit = (room: string, direction: Direction): MapExit => ({
    name: '', room, direction, length: 1, offsetX: 0, offsetY: 0, lookOnly: false, visible: true,
});

/** The directions a room has an exit in already, look-only ones too, as the Exits tab shows them. */
export function takenDirections(data: MapData, room: string): Set<Direction> {
    return new Set(data.exits.filter(e => e.room === room && e.direction).map(e => e.direction!));
}

/** Whether a room could have an exit back the opposite way, with none that way already. */
export function returnExitFree(data: MapData, to: string, direction: Direction): boolean {
    const opposite = OPPOSITE[direction];
    return !!opposite && !data.exits.some(e => e.room === to && e.direction === opposite && !e.lookOnly);
}

const inside = (inner: SceneRoom, outer: SceneRoom) => inner.x >= outer.x && inner.y >= outer.y
    && inner.x + inner.width <= outer.x + outer.width && inner.y + inner.length <= outer.y + outer.length;

const overlap = (a: { x: number; y: number; width: number; length: number }, b: SceneRoom) =>
    a.x < b.x + b.width - 1e-9 && b.x < a.x + a.width - 1e-9
    && a.y < b.y + b.length - 1e-9 && b.y < a.y + a.length - 1e-9;

// The smallest of the rooms, so a room inside another is the one offered. Of two the same size,
// the one drawn last, which is the one you see, as roomAt picks.
const smallest = (rooms: SceneRoom[]) =>
    rooms.reduce<SceneRoom | undefined>((best, r) => !best || r.width * r.length <= best.width * best.length ? r : best, undefined);

/**
 * The ways out of a room on the map that have no exit yet, each with where its handle goes and
 * what's on the square a new room that way would take: compass ones first, in COMPASS_ORDER, then
 * up, down, in and out. Empty for a room that isn't on the map.
 */
export function exitHandles(data: MapData, scene: Scene, roomName: string): ExitHandle[] {
    const at = scene.rooms.find(r => r.name === roomName);
    const room = data.rooms.find(r => r.name === roomName);
    if (!at || !room) return [];
    const taken = takenDirections(data, roomName);
    // Not the room itself, or a room it's inside, which a new room beside it is inside too
    const others = scene.rooms.filter(r => r !== at && !inside(at, r));

    const handles: ExitHandle[] = [];
    for (const direction of COMPASS_ORDER) {
        if (taken.has(direction)) continue;
        const placement = placeThroughExit(at, room, newExit(roomName, direction), NEW_ROOM);
        if (!placement) continue;
        const [dx, dy] = STEP[direction] ?? [0, 0];
        const square = { ...placement.to, width: NEW_ROOM.width, length: NEW_ROOM.length };
        const occupant = direction === 'in' || direction === 'out'
            ? undefined
            : smallest(others.filter(r => r.z === square.z && overlap(square, r)))?.name;
        handles.push({
            direction, dx, dy, occupant,
            ...(placement.line ? { x: placement.line[0], y: placement.line[1] } : {}),
        });
    }
    return handles;
}
