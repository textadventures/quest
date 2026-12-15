// Tests for what the editor's map draws (../src/map/editor-scene.ts). Run with `npm run test:v2`
// in src/WasmPlayer.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { buildScene, findReturnExit, fitLabel, fitObjects, levelBounds, objectAt, roomAt, sameBox } from '../src/map/editor-scene.ts';

const fixtures = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../../tests/map-layout');
const loadFixture = name => JSON.parse(readFileSync(path.join(fixtures, `${name}.json`), 'utf8')).mapData;

const room = (name, extra = {}) => ({
    name, width: 1, length: 1, borderWidth: 1, borderSides: 15,
    parentOffsetAuto: true, parentOffsetX: 0, parentOffsetY: 0, ...extra,
});
let exitCount = 0;
const exit = (from, direction, to, extra = {}) => ({
    name: `exit${++exitCount}`, room: from, to, direction,
    length: 1, offsetX: 0, offsetY: 0, lookOnly: false, visible: true, ...extra,
});
const callsNamed = (scene, name) => scene.calls.filter(([n]) => n === name).map(([, args]) => args);

test('draws each room with the arguments Grid_DrawRoom passes', () => {
    const scene = buildScene({
        startRoom: 'A',
        rooms: [room('A', { width: 2, fill: 'Yellow', border: 'Red', borderWidth: 3, borderSides: 9 })],
        exits: [],
    });
    assert.deepEqual(callsNamed(scene, 'drawBox'), [[0, 0, 0, 2, 1, 'Red', 3, 'Yellow', 9, '']]);
});

test('uses the game\'s scale and exit colour and width', () => {
    const scene = buildScene({
        startRoom: 'A', scale: 40, exitColour: 'Blue', exitWidth: 2,
        rooms: [room('A'), room('B')],
        exits: [exit('A', 'east', 'B')],
    });
    assert.equal(scene.scale, 40);
    assert.deepEqual(callsNamed(scene, 'drawLine'), [[1, 0.5, 2, 0.5, 'Blue', 2]]);
});

test('a room with a label gets it where CoreGrid puts it, and the rest are named', () => {
    const scene = buildScene({
        startRoom: 'A',
        rooms: [room('A', { label: 'Hall', labelColour: 'Green' }), room('B')],
        exits: [exit('A', 'east', 'B')],
    });
    assert.deepEqual(callsNamed(scene, 'drawLabel'), [[0.5, 0, 0, 'Hall', 'Green']]);
    assert.deepEqual(scene.unlabelled.map(r => r.name), ['B']);
});

test('a hidden exit is left to the editor, and one with no length has no line', () => {
    const scene = buildScene({
        startRoom: 'A',
        rooms: [room('A'), room('B'), room('C')],
        exits: [exit('A', 'east', 'B', { visible: false, name: 'hidden' }), exit('A', 'south', 'C', { length: 0 })],
    });
    assert.deepEqual(callsNamed(scene, 'drawLine'), []);
    assert.deepEqual(scene.hiddenExits.map(l => l.exit), ['hidden']);
});

test('draws the player\'s dot in the middle of the start room, last', () => {
    const scene = buildScene({ startRoom: 'A', rooms: [room('A', { width: 3 })], exits: [] });
    assert.deepEqual(scene.calls.at(-1), ['drawPlayer', [1.5, 0.5, 0, 5, 'black', 2, 'yellow']]);
});

test('a room inside another is drawn after it, whatever order the game has them in', () => {
    const scene = buildScene({
        startRoom: 'Inner',
        rooms: [room('Inner', { parent: 'Outer' }), room('Outer', { width: 3, length: 3 })],
        exits: [],
    });
    assert.deepEqual(scene.rooms.map(r => r.name), ['Outer', 'Inner']);
    assert.deepEqual(callsNamed(scene, 'drawBox').map(a => a[3]), [3, 1]);
});

test('its picture comes from imageUrl', () => {
    const scene = buildScene(
        { startRoom: 'A', rooms: [room('A', { image: 'hall.png' })], exits: [] },
        { imageUrl: file => `blob:${file}` },
    );
    assert.equal(callsNamed(scene, 'drawBox')[0][9], 'blob:hall.png');
});

test('the game\'s background picture comes from imageUrl, first, under the rooms', () => {
    const scene = buildScene(
        {
            startRoom: 'A', rooms: [room('A')], exits: [],
            background: { image: 'island.png', x: -2.5, y: -3, width: 8, height: 6, level: 1 },
        },
        { imageUrl: file => `blob:${file}` },
    );
    assert.deepEqual(scene.calls[0], ['setBackground', ['blob:island.png', -2.5, -3, 8, 6, 1]]);
    // Not part of the rooms' bounds, but its level can be chosen, to see it
    assert.deepEqual(scene.bounds, { minX: 0, minY: 0, maxX: 1, maxY: 1 });
    assert.deepEqual(scene.levels, [0, 1]);
});

test('with no background picture, or none found yet, the map is told to take it away', () => {
    const none = buildScene({ startRoom: 'A', rooms: [room('A')], exits: [] });
    assert.deepEqual(none.calls[0], ['setBackground', ['']]);
    const notFound = buildScene(
        {
            startRoom: 'A', rooms: [room('A')], exits: [],
            background: { image: 'island.png', x: 0, y: 0, width: 8, height: 6, level: 0 },
        },
        { imageUrl: () => undefined },
    );
    assert.deepEqual(notFound.calls[0], ['setBackground', ['']]);
});

test('islands are moved into a row beside the start island', () => {
    const data = loadFixture('levels');
    const scene = buildScene(data);
    const shed = scene.rooms.find(r => r.name === 'Shed');
    const lobbyIsland = scene.layout.islands[0];
    assert.ok(shed.x >= lobbyIsland.maxX + 2, 'the shed is to the right of the start island');
    assert.equal(shed.y, lobbyIsland.minY);
});

test('a room reached from the start room has where the player\'s map puts it, and an island\'s rooms don\'t', () => {
    const scene = buildScene({
        startRoom: 'A',
        rooms: [room('A'), room('B', { width: 3 }), room('C')],
        exits: [exit('A', 'north', 'B')],
    });
    const at = name => scene.rooms.find(r => r.name === name);
    assert.deepEqual(at('A').position, { x: 0, y: 0 });
    // Centred on the exit from the middle of A, as CoreGrid puts it
    assert.deepEqual(at('B').position, { x: -1, y: -2 });
    // No exit leads to C, so the player's map puts it on a new level of its own when they get there
    assert.equal(at('C').position, undefined);
});

test('with no start room, no room has a position', () => {
    const scene = buildScene({ rooms: [room('A'), room('B')], exits: [exit('A', 'east', 'B')] });
    assert.ok(scene.rooms.every(r => r.position === undefined));
});

test('lists every level, and a level\'s bounds cover its rooms', () => {
    const scene = buildScene(loadFixture('levels'));
    assert.deepEqual(scene.levels, [-1, 0, 1, 3]);
    assert.deepEqual(levelBounds(scene, 3), { minX: -0.5, minY: 0.5, maxX: 2.5, maxY: 1.5 });
    assert.equal(levelBounds(scene, 7), undefined);
});

test('roomAt picks the room under a point on the level, the innermost one first', () => {
    const scene = buildScene(loadFixture('levels'));
    // Parlour (2x2) is inside House (4x4, at 4,-1)
    assert.equal(roomAt(scene, 5.5, 0.5, 0), 'Parlour');
    assert.equal(roomAt(scene, 4.2, -0.8, 0), 'House');
    assert.equal(roomAt(scene, 0.5, 0.5, 0), 'Cupboard');
    assert.equal(roomAt(scene, 0.1, 0.1, 0), 'Lobby');
    assert.equal(roomAt(scene, 0.1, 0.1, -1), 'Basement');
    assert.equal(roomAt(scene, 50, 50, 0), undefined);
});

test('overlapping rooms and conflicts are marked, with where the exit would put the room', () => {
    const scene = buildScene({
        startRoom: 'A',
        rooms: [room('A'), room('B'), room('C'), room('D', { width: 2 })],
        exits: [
            exit('A', 'east', 'B'),
            exit('A', 'south', 'C'),
            exit('B', 'south', 'C', { length: 2 }),
            exit('A', 'east', 'D'),
        ],
    });
    assert.deepEqual(scene.overlapping.map(r => r.name), ['B', 'D']);
    assert.equal(scene.conflicts.length, 1);
    const conflict = scene.conflicts[0];
    assert.equal(conflict.name, 'C');
    assert.deepEqual(conflict.exit.from, 'B');
    assert.deepEqual(conflict.exit.direction, 'south');
    assert.deepEqual([conflict.x, conflict.y, conflict.z], [2, 3, 0]);
});

test('an empty game draws nothing', () => {
    const scene = buildScene({ rooms: [], exits: [] });
    // Only taking away a background picture the map had before
    assert.deepEqual(scene.calls, [['setBackground', ['']]]);
    assert.deepEqual(scene.levels, []);
    assert.equal(scene.start, undefined);
});

test('the start room and a room with another inside it are named along the top', () => {
    const scene = buildScene(loadFixture('levels'));
    const top = new Map(scene.unlabelled.map(r => [r.name, r.top]));
    assert.equal(top.get('Lobby'), true, 'the start room, and the cupboard is inside it');
    assert.equal(top.get('House'), true);
    assert.equal(top.get('Parlour'), false);
    assert.equal(top.get('Yard'), false);
});

test('a conflict names the exit by its alias, the game\'s own word for the direction', () => {
    const scene = buildScene({
        startRoom: 'A',
        rooms: [room('A'), room('B'), room('C')],
        exits: [exit('A', 'east', 'B'), exit('A', 'south', 'C'), exit('B', 'south', 'C', { length: 2, alias: 'süden' })],
    });
    assert.equal(scene.conflicts[0].exit.direction, 'süden');
});

// Every character one unit wide, so widths are easy to see
const mono = s => s.length;

test('fitLabel keeps a name that fits on one line', () => {
    assert.deepEqual(fitLabel('Hall', 10, 10, 2, mono), ['Hall']);
});

test('fitLabel wraps at spaces onto as many lines as fit', () => {
    assert.deepEqual(fitLabel('Old Stone Kitchen', 9, 10, 2, mono), ['Old Stone', 'Kitchen']);
});

test('fitLabel cuts a word too long for the line short, with an ellipsis', () => {
    assert.deepEqual(fitLabel('Greenhouse', 6, 10, 2, mono), ['Green…']);
});

test('fitLabel ends the last line with an ellipsis when the name goes on', () => {
    // Room for two lines of 5: "Small" / "dark…" (cut, since "room" is left over)
    assert.deepEqual(fitLabel('Small dark room', 5, 4, 2, mono), ['Small', 'dark…']);
});

test('fitLabel stops after a line it had to cut, so the name doesn\'t read wrong', () => {
    assert.deepEqual(fitLabel('Extraordinarily big hall', 6, 10, 2, mono), ['Extra…']);
});

test('fitLabel gives nothing when not even a letter and the ellipsis fit', () => {
    assert.deepEqual(fitLabel('Hall', 1, 10, 2, mono), []);
    assert.deepEqual(fitLabel('Hall', 10, 1, 2, mono), []);
});

test('fitLabel uses at most maxLines', () => {
    assert.deepEqual(fitLabel('a b c d e', 2, 100, 1, mono, 3), ['a', 'b', 'c…']);
});

test('an exit and its return exit of different lengths are shown as a pair, not a ghost room', () => {
    const scene = buildScene({
        startRoom: 'A',
        rooms: [room('A', { width: 2 }), room('B')],
        exits: [exit('A', 'south', 'B', { name: 'down', length: 3 }), exit('B', 'north', 'A', { name: 'up', alias: 'n' })],
    });
    assert.deepEqual(scene.conflicts, []);
    assert.equal(scene.mismatchedPairs.length, 1);
    const pair = scene.mismatchedPairs[0];
    // The exit the walk went through first, then the one that disagreed
    assert.deepEqual([pair.exit.name, pair.exit.from, pair.exit.direction, pair.exit.length], ['down', 'A', 'south', 3]);
    assert.deepEqual([pair.back.name, pair.back.from, pair.back.direction, pair.back.length], ['up', 'B', 'n', 1]);
    assert.equal(pair.lengthsDiffer, true);
    assert.equal(pair.offsetsDiffer, false);
    assert.deepEqual(pair.lines.map(l => l.exit), ['down', 'up']);
});

test('a pair whose offsets aren\'t opposites doesn\'t line up', () => {
    const scene = buildScene({
        startRoom: 'A',
        rooms: [room('A', { width: 3 }), room('B')],
        exits: [exit('A', 'south', 'B', { offsetX: 1 }), exit('B', 'north', 'A', { offsetX: 1 })],
    });
    assert.equal(scene.mismatchedPairs.length, 1);
    assert.equal(scene.mismatchedPairs[0].offsetsDiffer, true);
    assert.equal(scene.mismatchedPairs[0].lengthsDiffer, false);
});

test('a pair that matches, offsets opposite, is no problem', () => {
    const scene = buildScene({
        startRoom: 'A',
        rooms: [room('A', { width: 3 }), room('B')],
        exits: [exit('A', 'south', 'B', { offsetX: 1, length: 2 }), exit('B', 'north', 'A', { offsetX: -1, length: 2 })],
    });
    assert.deepEqual(scene.mismatchedPairs, []);
    assert.deepEqual(scene.conflicts, []);
});

test('an up and down pair that disagrees outlines the two rooms, having no lines', () => {
    const scene = buildScene({
        startRoom: 'A',
        rooms: [room('A'), room('B')],
        exits: [exit('A', 'up', 'B', { length: 2 }), exit('B', 'down', 'A')],
    });
    const pair = scene.mismatchedPairs[0];
    assert.deepEqual(pair.lines, []);
    assert.deepEqual(pair.rooms.map(r => r.name).sort(), ['A', 'B']);
});

test('findReturnExit wants exactly one exit back the opposite way, not one to look through', () => {
    const there = exit('A', 'east', 'B');
    const back = exit('B', 'west', 'A');
    const look = exit('B', 'west', 'A', { lookOnly: true });
    assert.equal(findReturnExit({ rooms: [], exits: [there, back, look] }, there), back);
    assert.equal(findReturnExit({ rooms: [], exits: [there, look] }, there), undefined);
    assert.equal(findReturnExit({ rooms: [], exits: [there, back, exit('B', 'west', 'A')] }, there), undefined);
});

const object = (name, inRoom, extra = {}) => ({ name, room: inRoom, scenery: false, visible: true, character: false, ...extra });

test('lists what\'s in each room, in the order the rooms are drawn, and only rooms with something in', () => {
    const scene = buildScene({
        startRoom: 'A',
        rooms: [room('A'), room('B'), room('C')],
        exits: [exit('A', 'east', 'B'), exit('B', 'east', 'C')],
        objects: [object('lamp', 'C'), object('bob', 'A', { character: true }), object('rug', 'C', { scenery: true })],
    });
    assert.deepEqual(scene.contents.map(c => [c.room.name, c.objects.map(o => o.name)]), [['A', ['bob']], ['C', ['lamp', 'rug']]]);
    assert.deepEqual(scene.contents.map(c => c.listable), [true, true]);
});

test('what\'s in a room with a label of its own, or another room inside it, is only counted', () => {
    const scene = buildScene({
        startRoom: 'A',
        rooms: [
            room('A', { label: 'Hall' }),
            room('B', { width: 3, length: 3 }),
            room('C', { parent: 'B', parentOffsetAuto: false, parentOffsetX: 1, parentOffsetY: 1 }),
        ],
        exits: [exit('A', 'east', 'B')],
        objects: [object('lamp', 'A'), object('rug', 'B'), object('key', 'C')],
    });
    assert.deepEqual(scene.contents.map(c => [c.room.name, c.listable]), [['A', false], ['B', false], ['C', true]]);
});

test('a game with no objects has no contents, and objects in a room not on the map are left out', () => {
    assert.deepEqual(buildScene({ startRoom: 'A', rooms: [room('A')], exits: [] }).contents, []);
    const scene = buildScene({ startRoom: 'A', rooms: [room('A')], exits: [], objects: [object('lamp', 'nowhere')] });
    assert.deepEqual(scene.contents, []);
});

// Every character is 1 wide, and a line is 1 high
const width1 = s => s.length;
const more = n => `+${n}`;
const named = (...names) => names.map(name => ({ name }));

test('fitObjects lists every object when they fit, a line each', () => {
    assert.deepEqual(fitObjects(named('lamp', 'rug'), 10, 2, 1, width1, more),
        [{ text: 'lamp', object: 'lamp' }, { text: 'rug', object: 'rug' }]);
});

test('fitObjects says how many more there are when they don\'t all fit', () => {
    assert.deepEqual(fitObjects(named('a', 'b', 'c', 'd'), 10, 3, 1, width1, more),
        [{ text: 'a', object: 'a' }, { text: 'b', object: 'b' }, { text: '+2' }]);
});

test('fitObjects cuts a name too wide short', () => {
    assert.deepEqual(fitObjects(named('lantern'), 4, 1, 1, width1, more), [{ text: 'lan…', object: 'lantern' }]);
    assert.deepEqual(fitObjects(named('brass lamp'), 7, 1, 1, width1, more), [{ text: 'brass…', object: 'brass lamp' }]);
});

test('fitObjects gives null when it can\'t list them, so the room counts them', () => {
    // Not a line
    assert.equal(fitObjects(named('lamp'), 10, 0.5, 1, width1, more), null);
    // One line for two: it would only say how many more
    assert.equal(fitObjects(named('lamp', 'rug'), 10, 1, 1, width1, more), null);
    // Too narrow for a letter and the ellipsis
    assert.equal(fitObjects(named('lamp'), 1, 1, 1, width1, more), null);
    assert.deepEqual(fitObjects([], 0, 0, 1, width1, more), []);
});

test('objectAt finds the object on the line under a point, and nothing for the more line or outside', () => {
    const lines = [{ text: 'lamp', object: 'lamp' }, { text: 'rug', object: 'rug' }, { text: '+1' }];
    const at = { name: 'A', x: 0, y: 0, z: 0, width: 2, length: 2 };
    assert.equal(objectAt(lines, at, 0.5, 0.25, 1, 0.6), 'lamp');
    assert.equal(objectAt(lines, at, 0.5, 0.25, 1, 0.8), 'rug');
    assert.equal(objectAt(lines, at, 0.5, 0.25, 1, 1.1), undefined);
    assert.equal(objectAt(lines, at, 0.5, 0.25, 1, 1.5), undefined);
    assert.equal(objectAt(lines, at, 0.5, 0.25, 1, 0.4), undefined);
    assert.equal(objectAt(lines, at, 0.5, 0.25, 3, 0.6), undefined);
});

// Rooms joined by in and out are in the same place, so a 1×1 room with an in exit to another
// 1×1 room is drawn over it (#3249)
const inAndOut = (extra = {}) => ({
    startRoom: 'Street',
    rooms: [room('Street'), room('Shop')],
    exits: [exit('Street', 'in', 'Shop'), exit('Shop', 'out', 'Street')],
    ...extra,
});

test('of two rooms in the same place, a click picks the one drawn on top', () => {
    const scene = buildScene(inAndOut());
    assert.deepEqual(scene.rooms.map(r => [r.name, r.x, r.y, r.z]), [['Street', 0, 0, 0], ['Shop', 0, 0, 0]]);
    assert.equal(roomAt(scene, 0.5, 0.5, 0), 'Shop');
});

test('of two rooms in the same place, only the one on top is named, along the top in the start room\'s place', () => {
    const scene = buildScene(inAndOut());
    assert.deepEqual(scene.unlabelled.map(r => [r.name, r.top]), [['Shop', true]]);

    const away = buildScene(inAndOut({ startRoom: undefined }));
    assert.deepEqual(away.unlabelled.map(r => [r.name, r.top]), [['Shop', false]]);
});

test('of two rooms in the same place, only what\'s in the one on top is shown, and listed', () => {
    const scene = buildScene(inAndOut({ objects: [object('lamp', 'Street'), object('till', 'Shop')] }));
    assert.deepEqual(scene.contents.map(c => [c.room.name, c.listable]), [['Shop', true]]);
});

test('rooms are in the same place only when they\'re the same size on the same square and level', () => {
    const a = { name: 'a', x: 1, y: 2, z: 0, width: 1, length: 1 };
    assert.equal(sameBox(a, { ...a, name: 'b' }), true);
    assert.equal(sameBox(a, { ...a, width: 2 }), false);
    assert.equal(sameBox(a, { ...a, z: 1 }), false);
    assert.equal(sameBox(a, { ...a, x: 0 }), false);
});

test('a conflict on a level no room is on gets a level of its own', () => {
    // C's up exit is 2 long, so it would put B on level 2, while A's up exit has B on level 1 (#3250).
    const scene = buildScene({
        startRoom: 'A',
        rooms: [room('A'), room('B'), room('C')],
        exits: [exit('A', 'up', 'B'), exit('A', 'east', 'C'), exit('C', 'up', 'B', { length: 2 })],
    });
    assert.deepEqual(scene.conflicts.map(c => [c.name, c.z]), [['B', 2]]);
    assert.deepEqual(scene.levels, [0, 1, 2]);
    const { x, y } = scene.conflicts[0];
    assert.deepEqual(levelBounds(scene, 2), { minX: x, minY: y, maxX: x + 1, maxY: y + 1 });
});

test('a conflict on a level with rooms is left out of that level\'s bounds', () => {
    // B's south exit, 2 long, would put C below where it is, on level 0 with the rooms (#3250)
    const scene = buildScene({
        startRoom: 'A',
        rooms: [room('A'), room('B'), room('C')],
        exits: [exit('A', 'east', 'B'), exit('A', 'south', 'C'), exit('B', 'south', 'C', { length: 2 })],
    });
    assert.deepEqual(scene.conflicts.map(c => [c.y, c.z]), [[3, 0]]);
    assert.deepEqual(levelBounds(scene, 0), scene.bounds);
    assert.equal(scene.bounds.maxY, 3);
});
