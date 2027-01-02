// The editor's room map (MapPanel.svelte, issue #2917) is the player's own map code: the layout
// that places a whole game's rooms by CoreGrid's rules, and the SVG renderer that draws them. It
// lives with the player (src/WasmPlayer/ui-v2/src/map), so both stay the same; this is the one
// place the editor reaches it from. Vite's server.fs.allow lets the dev server serve it.
export { createEditorMap, type AddExitRequest, type EditorMap } from "../../../WasmPlayer/ui-v2/src/map/editor-map.ts";
export { COMPASS_ORDER, returnExitFree } from "../../../WasmPlayer/ui-v2/src/map/editor-edits.ts";
export { buildScene, type Scene } from "../../../WasmPlayer/ui-v2/src/map/editor-scene.ts";
export type { Direction, MapData, MapObject } from "../../../WasmPlayer/ui-v2/src/map/layout.ts";
