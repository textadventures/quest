// Tests for adding rooms and exits from the editor's map (../src/map/editor-edits.ts), and finding
// the exit at a point (exitAt in ../src/map/editor-scene.ts). Run with `npm run test:v2` in
// src/WasmPlayer.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { COMPASS_ORDER, exitHandles, returnExitFree, takenDirections } from '../src/map/editor-edits.ts';
import { buildScene, exitAt } from '../src/map/editor-scene.ts';

const room = (name, extra = {}) => ({
    name, width: 1, length: 1, borderWidth: 1, borderSides: 15,
    parentOffsetAuto: true, parentOffsetX: 0, parentOffsetY: 0, ...extra,
});
let exitCount = 0;
const exit = (from, direction, to, extra = {}) => ({
    name: `exit${++exitCount}`, room: from, to, direction,
    length: 1, offsetX: 0, offsetY: 0, lookOnly: false, visible: true, ...extra,
});
const handlesFor = (data, name) => exitHandles(data, buildScene(data), name);

test('a room with no exits has a handle every way, in the exits control\'s order', () => {
    const data = { startRoom: 'A', rooms: [room('A')], exits: [] };
    assert.deepEqual(handlesFor(data, 'A').map(h => h.direction), COMPASS_ORDER);
});

test('a way that has an exit already, look-only too, has no handle', () => {
    const data = {
        startRoom: 'A',
        rooms: [room('A'), room('B')],
        exits: [exit('A', 'east', 'B'), exit('A', 'north', undefined, { lookOnly: true }), exit('B', 'west', 'A')],
    };
    const directions = handlesFor(data, 'A').map(h => h.direction);
    assert.ok(!directions.includes('east'));
    assert.ok(!directions.includes('north'));
    assert.ok(directions.includes('south'));
    assert.deepEqual([...takenDirections(data, 'A')].sort(), ['east', 'north']);
});

test('a compass handle sits where its exit\'s line would start, on the side or corner', () => {
    const data = { startRoom: 'A', rooms: [room('A', { width: 2, length: 3 })], exits: [] };
    const byDirection = Object.fromEntries(handlesFor(data, 'A').map(h => [h.direction, h]));
    assert.deepEqual([byDirection.north.x, byDirection.north.y, byDirection.north.dx, byDirection.north.dy], [1, 0, 0, -1]);
    assert.deepEqual([byDirection.east.x, byDirection.east.y], [2, 1.5]);
    assert.deepEqual([byDirection.southwest.x, byDirection.southwest.y, byDirection.southwest.dx, byDirection.southwest.dy], [0, 3, -1, 1]);
    assert.equal(byDirection.up.x, undefined);
});

test('a handle knows the room already on the square a new room would take', () => {
    // D is south of A, at (0, 2), and C east of D, at (2, 2): where a new room southeast of A goes
    const data = {
        startRoom: 'A',
        rooms: [room('A'), room('B'), room('C'), room('D')],
        exits: [
            exit('A', 'east', 'B', { length: 2 }),
            exit('A', 'south', 'D'),
            exit('D', 'east', 'C'),
        ],
    };
    const byDirection = Object.fromEntries(handlesFor(data, 'A').map(h => [h.direction, h]));
    assert.equal(byDirection.southeast.occupant, 'C');
    assert.equal(byDirection.northeast.occupant, undefined);
    assert.equal(byDirection.west.occupant, undefined);
});

test('a big room next door is found on the square, and a room around this one isn\'t', () => {
    const data = {
        startRoom: 'A',
        rooms: [room('A', { parent: 'Outside' }), room('Outside', { width: 5, length: 5 }), room('B'), room('Big', { width: 3, length: 5 })],
        exits: [exit('B', 'east', 'Big')],
    };
    // A is in the middle of Outside, so the square west of it is still inside Outside
    assert.equal(handlesFor(data, 'A').find(h => h.direction === 'west').occupant, undefined);
    // Big, east of B, runs from two squares above B to two below
    const byDirection = Object.fromEntries(handlesFor(data, 'B').map(h => [h.direction, h]));
    assert.equal(byDirection.northeast.occupant, 'Big');
    assert.equal(byDirection.southeast.occupant, 'Big');
    assert.equal(byDirection.north.occupant, undefined);
});

test('up and down look for a room above or below', () => {
    const data = {
        startRoom: 'A',
        rooms: [room('A'), room('Loft')],
        exits: [exit('A', 'east', undefined), exit('A', 'north', 'Loft', { direction: 'up' })],
    };
    // Loft is up from A, so up is taken; down has nothing below
    const handles = handlesFor(data, 'A');
    assert.ok(!handles.some(h => h.direction === 'up'));
    assert.equal(handles.find(h => h.direction === 'down').occupant, undefined);

    const other = {
        startRoom: 'A',
        rooms: [room('A'), room('B'), room('Attic')],
        exits: [exit('A', 'east', 'B'), exit('B', 'up', 'Attic'), exit('Attic', 'west', undefined)],
    };
    // Attic is above B, not A
    assert.equal(handlesFor(other, 'A').find(h => h.direction === 'up').occupant, undefined);
    assert.equal(handlesFor(other, 'B').find(h => h.direction === 'up'), undefined);
});

test('in and out never report a room on the square', () => {
    const data = { startRoom: 'A', rooms: [room('A'), room('Box', { parent: 'A' })], exits: [] };
    const handles = handlesFor(data, 'A');
    assert.equal(handles.find(h => h.direction === 'in').occupant, undefined);
    assert.equal(handles.find(h => h.direction === 'out').occupant, undefined);
});

test('a room that isn\'t on the map has no handles', () => {
    assert.deepEqual(handlesFor({ rooms: [room('A')], exits: [] }, 'Nowhere'), []);
});

test('an exit back is possible only when the other room has none that way', () => {
    const data = {
        rooms: [room('A'), room('B')],
        exits: [exit('B', 'west', 'C'), exit('B', 'south', undefined, { lookOnly: true })],
    };
    assert.equal(returnExitFree(data, 'B', 'east'), false);
    assert.equal(returnExitFree(data, 'B', 'north'), true);
    assert.equal(returnExitFree(data, 'B', 'west'), true);
});

test('exitAt finds the nearest exit line on the level, within the tolerance', () => {
    const scene = buildScene({
        startRoom: 'A',
        rooms: [room('A'), room('B'), room('C')],
        exits: [
            exit('A', 'east', 'B', { name: 'ab', length: 2 }),
            exit('A', 'south', 'C', { name: 'ac', visible: false }),
        ],
    });
    // A to B: (1, 0.5) to (3, 0.5)
    assert.equal(exitAt(scene, 2, 0.55, 0, 0.2), 'ab');
    assert.equal(exitAt(scene, 2, 0.9, 0, 0.2), undefined);
    // Hidden exits can be picked too: A to C is (0.5, 1) to (0.5, 2)
    assert.equal(exitAt(scene, 0.45, 1.5, 0, 0.2), 'ac');
    assert.equal(exitAt(scene, 2, 0.5, 1, 0.2), undefined);
});

test('a handle onto two rooms in the same place names the one drawn on top, as a click would pick (#3249)', () => {
    const data = {
        startRoom: 'Street',
        rooms: [room('Street'), room('Shop'), room('Lane')],
        exits: [exit('Street', 'in', 'Shop'), exit('Shop', 'out', 'Street'), exit('Street', 'west', 'Lane')],
    };
    assert.equal(handlesFor(data, 'Lane').find(h => h.direction === 'east').occupant, 'Shop');
});
