import { PUBLIC_APPSHELL_VERSION } from "$app/env/public";

// Cache key for the WasmEditor AppBundle, mirroring what WasmPlayer's
// inject-version.mjs/wasm-player.js do for /player — see the _headers block in
// .github/workflows/deploy-play.yml. Two things need it: the version makes each
// deploy a distinct URL so /AppBundle/_framework/* can be served `immutable`
// instead of revalidating ~190 files on every editor load, and it keeps
// the boot manifest of per-file SHA-256 hashes (inlined into dotnet.js) from
// ever being paired with a binary from a different deploy, which fails the SRI
// check.
// Blank in a dev build, where the assets aren't cached anyway.
const versionQuery = PUBLIC_APPSHELL_VERSION ? `?v=${encodeURIComponent(PUBLIC_APPSHELL_VERSION)}` : "";

export interface WasmBridge {
  AddAdjacentFile(filename: string, data: Uint8Array): void
  Initialise(bytes: Uint8Array, filename: string): Promise<string>
  GetTreeNodes(): string
  SetShowLibraryElements(show: boolean): void
  MakeElementLocal(elementKey: string): string
  GetEditorData(key: string): Promise<string | null>
  SetAttribute(elementKey: string, attribute: string, controlType: string, value: string): string
  SetMultiType(elementKey: string, attribute: string, newType: string): string
  SetObjectReference(elementKey: string, attribute: string, objectName: string): string
  SetDropdownType(elementKey: string, controlId: string, selectedType: string): string
  SetSelectedFilter(elementKey: string, filterGroupName: string, filterValue: string): string
  Save(): string
  IsDirty(): boolean
  GetGameXml(): string
  SetGameXml(xml: string): Promise<string>
  GetGameId(): string
  GetGameName(): string
  GetGameDescription(): string
  GetGameCover(): string
  IsGamebook(): boolean
  BuildEmbeddedPlayerHtml(template: string, packageBytes: Uint8Array, filename: string, cdnBase: string | null, title: string, description: string, coverUrl: string | null, ifid: string): string
  GetPlayerExportFiles(exportManifestJson: string, bootJs: string): string[]
  GetAslVersion(): number
  SaveWillUpgrade(): boolean
  GetOwnJavascriptFiles(): string
  GetLiveInterfaceAttributes(): string
  GetLegacyUiHacks(javascriptFilesJson: string): string
  CheckGame(): string
  IsBuiltInLibrary(filename: string): boolean
  GetLibraryXml(filename: string): string | null
  SetLibraryXml(filename: string, xml: string): Promise<string>
  AddPublishAsset(filename: string, data: Uint8Array): void
  CreatePublishPackage(): Uint8Array
  CanUndo(): boolean
  CanRedo(): boolean
  Undo(): Promise<void>
  Redo(): void
  // Script editor API
  GetScriptCode(elementKey: string, attribute: string): string
  SetScriptCode(elementKey: string, attribute: string, code: string): string
  StraightenScriptQuotes(code: string): string
  GetScriptsCode(elementKey: string, attribute: string, containerPath: string, indicesJson: string): string
  CopyScripts(elementKey: string, attribute: string, containerPath: string, indicesJson: string): string
  CutScripts(elementKey: string, attribute: string, containerPath: string, indicesJson: string): string
  DeleteScripts(elementKey: string, attribute: string, containerPath: string, indicesJson: string): string
  PasteScripts(elementKey: string, attribute: string, containerPath: string, index: number): string
  CanPasteScript(): boolean
  GetScriptData(elementKey: string, attribute: string): string | null
  SetScriptParameter(elementKey: string, attribute: string, containerPath: string, scriptIndex: number, paramName: string, value: string): string
  SetIfExpression(elementKey: string, attribute: string, containerPath: string, scriptIndex: number, expression: string): string
  SetElseIfExpression(elementKey: string, attribute: string, containerPath: string, scriptIndex: number, elseIfIndex: number, expression: string): string
  AddScript(elementKey: string, attribute: string, containerPath: string, keyword: string, index: number): string
  DeleteScript(elementKey: string, attribute: string, containerPath: string, scriptIndex: number): string
  MoveScript(elementKey: string, attribute: string, containerPath: string, index1: number, index2: number): string
  MoveScriptRange(elementKey: string, attribute: string, containerPath: string, start: number, count: number, delta: number): string
  AddElse(elementKey: string, attribute: string, containerPath: string, scriptIndex: number): string
  AddElseIf(elementKey: string, attribute: string, containerPath: string, scriptIndex: number): string
  RemoveElse(elementKey: string, attribute: string, containerPath: string, scriptIndex: number): string
  RemoveElseIf(elementKey: string, attribute: string, containerPath: string, scriptIndex: number, elseIfIndex: number): string
  GetScriptCommandCategories(): Promise<string>
  GetObjectNames(): string
  GetExitNames(): string
  GetTimerNames(): string
  GetExpressionTemplates(expressionType: string): string
  GetExpressionTemplateData(expression: string, expressionType: string): string | null
  // List editor API
  AddListItem(elementKey: string, attribute: string, value: string): string
  RemoveListItem(elementKey: string, attribute: string, key: string): string
  UpdateListItem(elementKey: string, attribute: string, key: string, value: string): string
  // Script parameter-list API (e.g. Call function's parameters)
  AddScriptListItem(elementKey: string, attribute: string, containerPath: string, scriptIndex: number, paramAttribute: string, value: string): string
  RemoveScriptListItem(elementKey: string, attribute: string, containerPath: string, scriptIndex: number, paramAttribute: string, key: string): string
  UpdateScriptListItem(elementKey: string, attribute: string, containerPath: string, scriptIndex: number, paramAttribute: string, key: string, value: string): string
  SetScriptListItemCount(elementKey: string, attribute: string, containerPath: string, scriptIndex: number, paramAttribute: string, count: number): string
  // Script parameter-scriptdictionary API (e.g. switch's "cases")
  AddScriptDictCase(elementKey: string, attribute: string, containerPath: string, scriptIndex: number, paramAttribute: string, key: string): string
  RemoveScriptDictCase(elementKey: string, attribute: string, containerPath: string, scriptIndex: number, paramAttribute: string, key: string): string
  RenameScriptDictCase(elementKey: string, attribute: string, containerPath: string, scriptIndex: number, paramAttribute: string, oldKey: string, newKey: string): string
  // Attributes editor API
  GetFullAttributeData(elementKey: string): string | null
  RemoveAttribute(elementKey: string, attribute: string): string
  GetFeatureLeftovers(elementKey: string, featureAttribute: string): string
  TurnOffFeature(elementKey: string, featureAttribute: string, removeLeftovers: boolean): string
  GetOrderedList(elementKey: string, source: string): string
  SetOrderedList(elementKey: string, source: string, itemsJson: string): string
  RemoveFeatureLeftovers(elementKey: string, featureAttribute: string): string
  AddInheritedType(elementKey: string, typeName: string): string
  RemoveInheritedType(elementKey: string, typeName: string): string
  GetTypeNames(): string
  AddDictionaryItem(elementKey: string, attribute: string, key: string, value: string): string
  RemoveDictionaryItem(elementKey: string, attribute: string, key: string): string
  UpdateDictionaryItem(elementKey: string, attribute: string, key: string, value: string): string
  MoveDictionaryItem(elementKey: string, attribute: string, key: string, newIndex: number): string
  MakeScriptEditable(elementKey: string, attribute: string): string
  MakeScriptDictEditable(elementKey: string, attribute: string): string
  AddScriptDictionaryItem(elementKey: string, attribute: string, key: string): string
  RemoveScriptDictionaryItem(elementKey: string, attribute: string, key: string): string
  RenameScriptDictionaryItem(elementKey: string, attribute: string, oldKey: string, newKey: string): string
  ChangeAttributeType(elementKey: string, attribute: string, newType: string): string
  SetPatternAttribute(elementKey: string, attribute: string, pattern: string): string
  // Element creation / deletion
  ValidateName(name: string, elementType: string): string
  ValidateExpression(expression: string): string
  GetUniqueName(baseName: string): string
  CreateRoom(name: string, parent: string): string
  CreateObject(name: string, parent: string): string
  CreatePage(name: string, parent: string): string
  GetPageNames(): string
  CreateFunction(name: string): string
  CreateTimer(name: string): string
  CreateExit(parent: string): string
  GetExitsData(roomKey: string): string
  // Every room and exit, for the editor's map: EditorCore's MapData as JSON, or "null"
  GetMapData(): string
  // An exit and its return exit (EditorCore's ExitPairs): the exit back, or "", and the return
  // exit the last SetAttribute changed to keep its map length or offset in step, once, or ""
  GetReturnExit(exitKey: string): string
  TakeKeptReturnExit(): string
  MatchReturnExit(exitKey: string): boolean
  CreateExitInDirection(roomKey: string, direction: string, to: string, createInverse: boolean): string
  CreateLookExitInDirection(roomKey: string, direction: string): string
  // An exit in a direction to a room it makes there and then, beside this one, as one Undo
  CreateExitToNewRoom(roomKey: string, direction: string, newRoomName: string, createInverse: boolean): string
  // Verbs editor API
  GetVerbAttributesInfo(): string
  GetTextProcessorCommandsJson(): string
  GetExpressionFunctions(): string
  GetAttributeNames(): string
  AddVerb(elementKey: string, verbPattern: string): string
  CreateTurnScript(parent: string): string
  CreateCommand(parent: string): string
  CreateVerb(parent: string): string
  CreateWalkthrough(name: string, parent: string): string
  RecordWalkthroughSteps(name: string, stepsJson: string): string
  // Keeps a walkthrough run's output (a JSON array of entries) as its recorded output
  SetWalkthroughOutput(name: string, entriesJson: string): string
  CreateWalkthroughWithSteps(name: string, parent: string, stepsJson: string, seed: number): string
  // Branch from here after a walkthrough's own step (0-based); returns the new branch's name
  BranchWalkthrough(name: string, step: number): string
  // The walkthrough's own seed or its parent's, or -1 when neither sets one
  GetWalkthroughSeed(elementKey: string): number
  IsWalkthrough(elementKey: string): boolean
  CreateTemplate(name: string): string
  CreateDynamicTemplate(name: string): string
  CreateObjectType(name: string): string
  CreateIncludedLibrary(filename: string, content: Uint8Array): string
  CreateJavascript(src: string): string
  DeleteElement(key: string): void
  DeleteElements(keysJson: string): void
  SwapElements(key1: string, key2: string): string
  // Move / cut / copy / paste
  CanMoveElement(elementKey: string): boolean
  GetMovePossibleParents(elementKey: string): string
  MoveElement(elementKey: string, newParentKey: string): string
  GetFunctionFolders(): string
  SetFunctionFolder(elementKey: string, folder: string): string
  CanMoveFunctionUp(elementKey: string): boolean
  CanMoveFunctionDown(elementKey: string): boolean
  CanMoveFunctionFolderUp(folder: string): boolean
  CanMoveFunctionFolderDown(folder: string): boolean
  MoveFunctionFolderUp(folder: string): string
  MoveFunctionFolderDown(folder: string): string
  GetPossibleNewObjectParentsForCurrentSelection(elementKey: string): string
  CopyElements(keysJson: string): void
  CutElements(keysJson: string): void
  GetCutElementKeys(): string
  CanPasteElements(parentKey: string): boolean
  PasteElements(parentKey: string): string
  // New game
  GetGameTemplates(): string
  CreateGameFromTemplate(templateId: string, gameName: string): string
  // Play tab "Recently played" cover art — see WasmEditorBridge.ResolveLocalCover. Return
  // value is a JSON-encoded LocalCoverResult ({ name, dataUrl }) or null, not a bare string —
  // multiple of these can be in flight at once (one per recent-local-play card), so unlike
  // most of the "returns a name, fetch the rest via a second synchronous call" pairs above,
  // this can't stash its result in shared state between the two calls without racing.
  ResolveLocalCover(gameFileBytes: Uint8Array, filename: string): Promise<string | null>
}

let _bridge: WasmBridge | null = null;
// The in-flight load itself, not just its result — dotnet.js's runtime module can only be
// created once per page (a second concurrent dotnet.create() throws "Runtime module already
// loaded", and _bridge never gets set, permanently wedging every later caller too). A plain
// `if (_bridge) return` guard only protects callers that arrive after the first load has
// already finished; two callers arriving before then (e.g. several LocalFileRecentCard
// instances resolving cover art on the same Play-tab render) would each see _bridge still
// null and race to call create() themselves. Caching the promise makes every concurrent
// caller await the same single load instead.
let _loading: Promise<WasmBridge> | null = null;

export async function loadWasm(): Promise<WasmBridge> {
    if (_bridge) return _bridge;
    if (_loading) return _loading;

    _loading = (async () => {
        // dotnet.js is served at runtime by the Vite AppBundle middleware (vite.config.ts).
        // Use new Function to prevent Vite's import-analysis plugin from trying to resolve
        // the URL at build time — it only exists as a runtime-served file.
        const loadModule = new Function("url", "return import(url)");
        // dotnet.js reads the query back off its own import.meta.url and
        // propagates it to the JS modules it imports (`modulesUniqueQuery`),
        // so only the remaining assets — assemblies,
        // dotnet.native.wasm, ICU data — need stamping in withResourceLoader.
        const { dotnet } = (await loadModule(`/AppBundle/_framework/dotnet.js${versionQuery}`)) as { dotnet: any };

        const { getAssemblyExports, getConfig, runMain } = await dotnet
            .withDiagnosticTracing(false)
            // Without this the loader fetches every asset with `cache:
            // "no-cache"`, forcing a conditional request no matter what the CDN
            // said about freshness — which would make `immutable` pointless.
            .withConfig({ disableNoCacheFetch: !!versionQuery })
            // null means "use the default URL" — right for the modules and the
            // manifest, which modulesUniqueQuery has already stamped; doing it
            // again here would give them a doubled `?v=...?v=...`.
            .withResourceLoader((type: string, _name: string, defaultUri: string) =>
                !versionQuery || type === "manifest" || type === "dotnetjs" ? null : defaultUri + versionQuery)
            .create();

        await runMain();

        const config = getConfig();
        const exports = await getAssemblyExports(config.mainAssemblyName);
        _bridge = exports.QuestViva.WasmEditor.WasmEditorBridge as WasmBridge;
        return _bridge;
    })();

    try {
        return await _loading;
    } finally {
        _loading = null;
    }
}
