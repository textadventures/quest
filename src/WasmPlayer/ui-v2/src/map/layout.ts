// Lays out a whole game's rooms for the editor's map (issue #2917), without playing it.
//
// In the player, CoreGrid's Grid_CalculateMapCoordinates places a room's neighbours as the player
// arrives in it. This runs the same placing rules from the start room across every exit, so the
// editor shows what the player's map would. It's a second implementation of those rules, kept in
// step by tests that compare it with CoreGrid on the games in tests/map-layout.
//
// Where it differs from CoreGrid, on purpose:
// - CoreGrid places a room's neighbours every time the player enters it, so when exits disagree
//   (A east to B, and B west to C) where a room ends up depends on the route. Here a room stays
//   where it was first placed, and an exit that would put it somewhere else is a conflict.
// - A room inside another one is placed inside it when its parent is placed. CoreGrid only goes
//   the other way, placing a parent when the player is in a room inside it.
// - Rooms the walk from the start room doesn't reach (reached only by script, or not at all) are
//   laid out as islands of their own, rather than each one on a new level as the player finds it.
//
// It's the game as the file has it: exits and map attributes changed by script aren't known.
//
// The input is EditorCore's MapData (src/EditorCore/MapData.cs), from WasmEditor's GetMapData.
// This file imports nothing, so Node can run its tests straight from the TypeScript.

export type Direction =
    | 'north' | 'northeast' | 'east' | 'southeast' | 'south' | 'southwest' | 'west' | 'northwest'
    | 'up' | 'down' | 'in' | 'out';

export interface MapRoom {
    name: string;
    parent?: string;
    alias?: string;
    width: number;
    length: number;
    fill?: string;
    border?: string;
    borderWidth: number;
    borderSides: number;
    label?: string;
    labelColour?: string;
    image?: string;
    parentOffsetAuto: boolean;
    parentOffsetX: number;
    parentOffsetY: number;
}

export interface MapExit {
    name: string;
    room: string;
    to?: string;
    direction?: Direction;
    alias?: string;
    length: number;
    offsetX: number;
    offsetY: number;
    lookOnly: boolean;
    visible: boolean;
}

/** An object directly inside a room, for listing on the editor's map (issue #3147). */
export interface MapObject {
    name: string;
    room: string;
    alias?: string;
    scenery: boolean;
    visible: boolean;
    /** Inherits npc_type, as male and female do. */
    character: boolean;
}

export interface MapData {
    startRoom?: string;
    rooms: MapRoom[];
    exits: MapExit[];
    /** What's directly in each room, not counting the player, exits or rooms. Not used for the layout. */
    objects?: MapObject[];
    /** game.mapscale: pixels per grid square. */
    scale?: number;
    /** game.mapexitcolour and game.mapexitwidth, for exits' lines. */
    exitColour?: string;
    exitWidth?: number;
    /** game.gridmap: whether players see a map. Not used for the layout. */
    showToPlayers?: boolean;
    /** The game's background picture (#3205), if it has one. Not used for the layout. */
    background?: MapBackground;
}

/**
 * game.mapbackgroundimage, stretched over a rectangle in grid squares from the top-left corner
 * of the start room, on one level, as 610 CoreGrid's Grid_DrawBackground draws it.
 */
export interface MapBackground {
    image: string;
    x: number;
    y: number;
    width: number;
    height: number;
    level: number;
}

export interface Position {
    x: number;
    y: number;
    z: number;
}

export interface PlacedRoom extends Position {
    room: MapRoom;
    /** Which island the room is in: 0 is the one the start room is in. */
    island: number;
}

/** The line CoreGrid draws for a compass exit, from the edge of its room. */
export interface PlacedExit {
    exit: MapExit;
    x1: number;
    y1: number;
    x2: number;
    y2: number;
    z: number;
    island: number;
}

/** An exit, or a room inside another, that would put a room somewhere other than where it is. */
export interface Conflict {
    room: string;
    /** Where the room is. */
    placed: Position;
    /** Where the exit, or the room inside it, would put it. */
    expected: Position;
    /** The exit that disagrees, or undefined when it's the room's position inside its parent. */
    exit?: string;
    /** The room inside it, when it's the room's position inside its parent that disagrees. */
    child?: string;
}

export interface Island {
    index: number;
    /** The room the island was laid out from: the start room for island 0. */
    root: string;
    /** The levels (z) it has rooms on, lowest first. */
    levels: number[];
    minX: number;
    minY: number;
    maxX: number;
    maxY: number;
}

export interface MapLayout {
    /** Every room, in the order MapData has them. */
    rooms: PlacedRoom[];
    /** A line for each compass exit from a room, in the order MapData has them. */
    exits: PlacedExit[];
    islands: Island[];
    conflicts: Conflict[];
    /** Pairs of rooms on the same level whose squares overlap, by name. */
    overlaps: [string, string][];
}

const EPSILON = 1e-9;

// For each compass direction, which way the exit's line goes. It starts on that side of its room
// (the middle of a side, or a corner), and the room it leads to is on the far end, its own
// opposite side or corner touching the end.
const COMPASS: Partial<Record<Direction, [number, number]>> = {
    north: [0, -1],
    northeast: [1, -1],
    east: [1, 0],
    southeast: [1, 1],
    south: [0, 1],
    southwest: [-1, 1],
    west: [-1, 0],
    northwest: [-1, -1],
};

const LEVEL_CHANGE: Partial<Record<Direction, number>> = { up: 1, down: -1, in: 0, out: 0 };

interface ExitPlacement {
    to: Position;
    line?: [number, number, number, number];
}

/** Where CoreGrid puts the room an exit leads to, as Grid_CalculateMapCoordinates does. */
export function placeThroughExit(from: Position, room: MapRoom, exit: MapExit, to: MapRoom): ExitPlacement | undefined {
    if (!exit.direction) {
        return undefined;
    }

    const compass = COMPASS[exit.direction];
    if (compass) {
        const [dx, dy] = compass;
        const x1 = from.x + room.width * (1 + dx) / 2 + exit.offsetX;
        const y1 = from.y + room.length * (1 + dy) / 2 + exit.offsetY;
        const x2 = x1 + dx * exit.length;
        const y2 = y1 + dy * exit.length;
        return {
            to: { x: x2 - to.width * (1 - dx) / 2, y: y2 - to.length * (1 - dy) / 2, z: from.z },
            line: [x1, y1, x2, y2],
        };
    }

    // up, down, in and out put the room centred on this one, on the level above or below
    // (as many levels as the exit is long) or this one.
    const levelChange = LEVEL_CHANGE[exit.direction];
    if (levelChange === undefined) {
        return undefined;
    }
    return {
        to: {
            x: from.x + room.width / 2 - to.width / 2 + exit.offsetX,
            y: from.y + room.length / 2 - to.length / 2 + exit.offsetY,
            z: from.z + levelChange * exit.length,
        },
    };
}

/** How far a room is from the top left of the room it's inside. */
function offsetInParent(room: MapRoom, parent: MapRoom): [number, number] {
    if (room.parentOffsetAuto) {
        return [(parent.width - room.width) / 2, (parent.length - room.length) / 2];
    }
    return [room.parentOffsetX, room.parentOffsetY];
}

function samePosition(a: Position, b: Position): boolean {
    return Math.abs(a.x - b.x) < EPSILON && Math.abs(a.y - b.y) < EPSILON && Math.abs(a.z - b.z) < EPSILON;
}

export function layoutMap(data: MapData): MapLayout {
    const rooms = new Map(data.rooms.map(r => [r.name, r]));
    const exitsFrom = new Map<string, MapExit[]>();
    const children = new Map<string, MapRoom[]>();
    for (const exit of data.exits) {
        if (exit.lookOnly || !exit.to || !rooms.has(exit.to) || !rooms.has(exit.room)) {
            continue;
        }
        let list = exitsFrom.get(exit.room);
        if (!list) {
            exitsFrom.set(exit.room, list = []);
        }
        list.push(exit);
    }
    for (const room of data.rooms) {
        if (room.parent && rooms.has(room.parent)) {
            let list = children.get(room.parent);
            if (!list) {
                children.set(room.parent, list = []);
            }
            list.push(room);
        }
    }

    const placed = new Map<string, PlacedRoom>();
    const lines: PlacedExit[] = [];
    const conflicts: Conflict[] = [];
    const islands: Island[] = [];

    function walk(root: MapRoom, island: number) {
        const queue: PlacedRoom[] = [];
        const place = (room: MapRoom, at: Position, why: Omit<Conflict, 'room' | 'placed' | 'expected'>) => {
            const existing = placed.get(room.name);
            if (!existing) {
                const p: PlacedRoom = { room, island, x: at.x, y: at.y, z: at.z };
                placed.set(room.name, p);
                queue.push(p);
            } else if (existing.island === island && !samePosition(existing, at)) {
                conflicts.push({
                    room: room.name,
                    placed: { x: existing.x, y: existing.y, z: existing.z },
                    expected: at,
                    ...why,
                });
            }
        };

        place(root, { x: 0, y: 0, z: 0 }, {});
        islands.push({ index: island, root: root.name, levels: [], minX: 0, minY: 0, maxX: 0, maxY: 0 });

        while (queue.length > 0) {
            const here = queue.shift()!;
            const room = here.room;

            // The room it's inside goes around it, as CoreGrid draws it.
            const parent = room.parent ? rooms.get(room.parent) : undefined;
            if (parent) {
                const [ox, oy] = offsetInParent(room, parent);
                place(parent, { x: here.x - ox, y: here.y - oy, z: here.z }, { child: room.name });
            }

            for (const exit of exitsFrom.get(room.name) ?? []) {
                const to = rooms.get(exit.to!)!;
                const placement = placeThroughExit(here, room, exit, to);
                if (!placement) {
                    continue;
                }
                if (placement.line) {
                    const [x1, y1, x2, y2] = placement.line;
                    lines.push({ exit, x1, y1, x2, y2, z: here.z, island });
                }
                place(to, placement.to, { exit: exit.name });
            }

            // Rooms inside it that no exit has placed yet go where they are inside it. If one is
            // somewhere else by then, it'll say so when it places this room around itself.
            for (const child of children.get(room.name) ?? []) {
                if (!placed.has(child.name)) {
                    const [ox, oy] = offsetInParent(child, room);
                    place(child, { x: here.x + ox, y: here.y + oy, z: here.z }, {});
                }
            }
        }
    }

    const start = data.startRoom ? rooms.get(data.startRoom) : undefined;
    if (start) {
        walk(start, 0);
    }

    // What's left is in islands of its own. Each one starts from a room no exit from another
    // unplaced room leads to, where there is one, so one-way exits are followed the right way.
    for (;;) {
        const unplaced = data.rooms.filter(r => !placed.has(r.name));
        if (unplaced.length === 0) {
            break;
        }
        const ledTo = new Set<string>();
        for (const r of unplaced) {
            for (const exit of exitsFrom.get(r.name) ?? []) {
                if (exit.to !== r.name) {
                    ledTo.add(exit.to!);
                }
            }
            // A room inside another is reached from it.
            if (r.parent && rooms.has(r.parent) && !placed.has(r.parent)) {
                ledTo.add(r.name);
            }
        }
        const root = unplaced.find(r => !ledTo.has(r.name)) ?? unplaced[0];
        walk(root, islands.length);
    }

    const placedRooms = data.rooms.map(r => placed.get(r.name)!);

    for (const island of islands) {
        const inIsland = placedRooms.filter(p => p.island === island.index);
        island.levels = [...new Set(inIsland.map(p => p.z))].sort((a, b) => a - b);
        island.minX = Math.min(...inIsland.map(p => p.x));
        island.minY = Math.min(...inIsland.map(p => p.y));
        island.maxX = Math.max(...inIsland.map(p => p.x + p.room.width));
        island.maxY = Math.max(...inIsland.map(p => p.y + p.room.length));
    }

    return {
        rooms: placedRooms,
        exits: lines,
        islands,
        conflicts,
        overlaps: findOverlaps(placedRooms, data.exits),
    };
}

// Rooms on the same level whose squares overlap, except where they're meant to: a room inside
// another, or rooms an in or out exit joins, which CoreGrid puts on top of each other.
function findOverlaps(rooms: PlacedRoom[], exits: MapExit[]): [string, string][] {
    const byName = new Map(rooms.map(p => [p.room.name, p]));
    const isInside = (inner: PlacedRoom, outer: PlacedRoom) => {
        for (let r = inner.room.parent; r; r = byName.get(r)?.room.parent) {
            if (r === outer.room.name) {
                return true;
            }
            if (!byName.has(r)) {
                break;
            }
        }
        return false;
    };
    const stacked = new Set<string>();
    for (const exit of exits) {
        if ((exit.direction === 'in' || exit.direction === 'out') && exit.to && !exit.lookOnly) {
            stacked.add(`${exit.room}\n${exit.to}`);
            stacked.add(`${exit.to}\n${exit.room}`);
        }
    }

    const overlaps: [string, string][] = [];
    for (let i = 0; i < rooms.length; i++) {
        const a = rooms[i];
        for (let j = i + 1; j < rooms.length; j++) {
            const b = rooms[j];
            if (a.island !== b.island || Math.abs(a.z - b.z) >= EPSILON) {
                continue;
            }
            const overlapX = Math.min(a.x + a.room.width, b.x + b.room.width) - Math.max(a.x, b.x);
            const overlapY = Math.min(a.y + a.room.length, b.y + b.room.length) - Math.max(a.y, b.y);
            if (overlapX < EPSILON || overlapY < EPSILON) {
                continue;
            }
            if (isInside(a, b) || isInside(b, a) || stacked.has(`${a.room.name}\n${b.room.name}`)) {
                continue;
            }
            overlaps.push([a.room.name, b.room.name]);
        }
    }
    return overlaps;
}

/**
 * Where to draw each island so none of them overlap: island 0 where it is, and the others in a
 * row to its right, tops lined up, `gap` squares apart. Returns how far to move each one.
 */
export function packIslands(islands: Island[], gap = 2): { dx: number; dy: number }[] {
    if (islands.length === 0) {
        return [];
    }
    const top = islands[0].minY;
    let right = islands[0].maxX;
    return islands.map((island, i) => {
        if (i === 0) {
            return { dx: 0, dy: 0 };
        }
        const offset = { dx: right + gap - island.minX, dy: top - island.minY };
        right += gap + island.maxX - island.minX;
        return offset;
    });
}
