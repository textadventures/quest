// Tests for the editor map's layout (../src/map/layout.ts). Run with `npm run test:v2` in
// src/WasmPlayer: Node runs the TypeScript directly, so there's nothing to build first.
//
// The fixtures in tests/map-layout hold a game's MapData and where CoreGrid puts each room as
// the player walks round it. EditorCoreTests' MapLayoutFixtureTests keeps them up to date.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { layoutMap, packIslands } from '../src/map/layout.ts';

const fixtures = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../../tests/map-layout');
const loadFixture = name => JSON.parse(readFileSync(path.join(fixtures, `${name}.json`), 'utf8'));
const byName = layout => new Map(layout.rooms.map(p => [p.room.name, p]));

function assertNear(actual, expected, message) {
    assert.ok(Math.abs(actual - expected) < 1e-9, `${message}: expected ${expected}, got ${actual}`);
}

for (const name of ['compass', 'levels', 'example-map']) {
    test(`${name}: every room CoreGrid places is in the same place`, () => {
        const { mapData, coreGrid } = loadFixture(name);
        const rooms = byName(layoutMap(mapData));
        assert.ok(Object.keys(coreGrid).length > 1, 'the fixture should place more than the start room');
        for (const [room, expected] of Object.entries(coreGrid)) {
            const placed = rooms.get(room);
            assert.ok(placed, `${room} should be on the map`);
            assert.equal(placed.island, 0, `${room} should be in the start room's island`);
            for (const c of ['x', 'y', 'z']) {
                assertNear(placed[c], expected[c], `${room}.${c}`);
            }
        }
    });

    test(`${name}: has no conflicts or overlaps`, () => {
        const layout = layoutMap(loadFixture(name).mapData);
        assert.deepEqual(layout.conflicts, []);
        assert.deepEqual(layout.overlaps, []);
    });
}

test('compass: a look-only exit places nothing, so its room is an island', () => {
    const rooms = byName(layoutMap(loadFixture('compass').mapData));
    assert.equal(rooms.get('Painting').island, 1);
});

test('compass: draws a line for each compass exit, from the edge of its room', () => {
    const layout = layoutMap(loadFixture('compass').mapData);
    const north = layout.exits.find(e => e.exit.room === 'Hall' && e.exit.direction === 'north');
    // Hall is 3 wide at 0,0, the exit is 1 right of centre and 2 long
    assert.deepEqual([north.x1, north.y1, north.x2, north.y2], [2.5, 0, 2.5, -2]);
    assert.ok(!layout.exits.some(e => e.exit.lookOnly), 'a look-only exit has no line');
});

test('levels: a room inside another that no exit reaches is placed inside it', () => {
    const rooms = byName(layoutMap(loadFixture('levels').mapData));
    const house = rooms.get('House');
    const scullery = rooms.get('Scullery');
    assert.equal(scullery.island, 0);
    assert.equal(scullery.x, house.x + 3);
    assert.equal(scullery.y, house.y);
    assert.equal(scullery.z, house.z);
});

test('levels: rooms the walk does not reach are islands, laid out from a room nothing leads to', () => {
    const layout = layoutMap(loadFixture('levels').mapData);
    const rooms = byName(layout);
    // The shed has a one-way exit to the yard, which is already placed, and the loft above it
    assert.equal(layout.islands[1].root, 'Shed');
    assert.equal(rooms.get('Loft').island, 1);
    assert.equal(rooms.get('Loft').z, 1);
    assert.deepEqual(layout.islands[1].levels, [0, 1]);
    assert.equal(rooms.get('Nowhere').island, 2);
    assert.equal(layout.islands.length, 3);
});

test('levels: the start island has a level for each floor', () => {
    const layout = layoutMap(loadFixture('levels').mapData);
    assert.deepEqual(layout.islands[0].levels, [-1, 0, 1, 3]);
});

// Hand-made games, for what the fixtures don't cover

const room = (name, extra = {}) => ({
    name, width: 1, length: 1, borderWidth: 1, borderSides: 15,
    parentOffsetAuto: true, parentOffsetX: 0, parentOffsetY: 0, ...extra,
});
let exitCount = 0;
const exit = (from, direction, to, extra = {}) => ({
    name: `exit${++exitCount}`, room: from, to, direction,
    length: 1, offsetX: 0, offsetY: 0, lookOnly: false, visible: true, ...extra,
});

test('an exit that would put a room somewhere else is a conflict, and the room stays put', () => {
    const layout = layoutMap({
        startRoom: 'A',
        rooms: [room('A'), room('B'), room('C')],
        exits: [
            exit('A', 'east', 'B'),
            exit('A', 'south', 'C'),
            // C is south of A, so it can't also be two south of B
            exit('B', 'south', 'C', { name: 'bad', length: 2 }),
        ],
    });
    assert.equal(layout.conflicts.length, 1);
    const conflict = layout.conflicts[0];
    assert.equal(conflict.room, 'C');
    assert.equal(conflict.exit, 'bad');
    assert.deepEqual(conflict.placed, { x: 0, y: 2, z: 0 });
    // B is at 2,0, so its exit runs from 2.5,1 to 2.5,3
    assert.deepEqual(conflict.expected, { x: 2, y: 3, z: 0 });
    assert.deepEqual(byName(layout).get('C').y, 2);
});

test('rooms on top of each other are an overlap', () => {
    const layout = layoutMap({
        startRoom: 'A',
        rooms: [room('A'), room('B'), room('C', { width: 2 })],
        exits: [exit('A', 'east', 'B'), exit('A', 'east', 'C')],
    });
    assert.deepEqual(layout.overlaps, [['B', 'C']]);
});

test('rooms that only touch, a room inside another, and in and out are not overlaps', () => {
    const layout = layoutMap({
        startRoom: 'A',
        rooms: [room('A'), room('B'), room('Box', { width: 3, length: 3 }), room('C', { parent: 'Box' }), room('D')],
        exits: [exit('A', 'east', 'B', { length: 0 }), exit('B', 'east', 'C'), exit('B', 'in', 'D')],
    });
    assert.deepEqual(layout.overlaps, []);
    assert.deepEqual(layout.conflicts, []);
});

test('up and down change level by the length of the exit and draw no line', () => {
    const layout = layoutMap({
        startRoom: 'A',
        rooms: [room('A', { width: 3 }), room('Up'), room('Down')],
        exits: [exit('A', 'up', 'Up', { length: 2 }), exit('A', 'down', 'Down')],
    });
    const rooms = byName(layout);
    assert.deepEqual([rooms.get('Up').x, rooms.get('Up').z], [1, 2]);
    assert.deepEqual([rooms.get('Down').x, rooms.get('Down').z], [1, -1]);
    assert.deepEqual(layout.exits, []);
});

test('exits with no direction, no destination or an unknown one are left out', () => {
    const layout = layoutMap({
        startRoom: 'A',
        rooms: [room('A'), room('B')],
        exits: [
            exit('A', undefined, 'B'),
            exit('A', 'north', undefined),
            exit('A', 'south', 'Missing'),
        ],
    });
    assert.equal(byName(layout).get('B').island, 1);
    assert.deepEqual(layout.exits, []);
});

test('with no start room, every room is in an island', () => {
    const layout = layoutMap({
        rooms: [room('A'), room('B')],
        exits: [exit('A', 'east', 'B')],
    });
    assert.equal(layout.islands.length, 1);
    assert.equal(layout.islands[0].root, 'A');
    assert.equal(byName(layout).get('B').x, 2);
});

test('packIslands puts islands in a row to the right of the first, tops lined up', () => {
    const islands = [
        { index: 0, root: 'A', levels: [0], minX: -1, minY: -2, maxX: 3, maxY: 1 },
        { index: 1, root: 'B', levels: [0], minX: 0, minY: 0, maxX: 2, maxY: 2 },
        { index: 2, root: 'C', levels: [0], minX: 5, minY: 1, maxX: 6, maxY: 2 },
    ];
    assert.deepEqual(packIslands(islands, 2), [
        { dx: 0, dy: 0 },
        { dx: 5, dy: -2 },
        { dx: 4, dy: -3 },
    ]);
});
