# Map layout fixtures

The editor's map (issue #2917) lays out a whole game's rooms in TypeScript
(`src/WasmPlayer/ui-v2/src/map/layout.ts`), using the same placing rules as CoreGrid's
`Grid_CalculateMapCoordinates`, which places rooms in the player as they're visited. These
fixtures keep the two in step.

Each `<name>.json` holds, for one game:

- `mapData`: what `EditorController.GetMapData` (and WasmEditor's `GetMapData`) gives for it, the
  layout's input
- `coreGrid`: where CoreGrid puts each room it can reach, after the player has been moved into
  each one in turn from the start room

`tests/EditorCoreTests/MapLayoutFixtureTests.cs` checks both are up to date, and
`src/WasmPlayer/ui-v2/test/layout.test.mjs` checks the layout puts every room where CoreGrid does
(`npm run test:v2` in `src/WasmPlayer`).

After changing `MapData`, CoreGrid or one of the games here, rewrite the fixtures with

```bash
UPDATE_MAP_LAYOUT_FIXTURES=1 dotnet test tests/EditorCoreTests --filter "FullyQualifiedName~MapLayoutFixtureTests"
```

then look at the diff and run the layout tests. The games' exits agree with each other, so
CoreGrid gives the same answer whatever order the rooms are visited in.
