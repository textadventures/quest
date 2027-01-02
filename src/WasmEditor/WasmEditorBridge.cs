using System;
using System.Collections;
using System.Collections.Generic;
using System.Diagnostics.CodeAnalysis;
using System.Globalization;
using System.IO;
using System.Linq;
using System.Runtime.CompilerServices;
using System.Runtime.InteropServices.JavaScript;
using System.Text.Json;
using System.Text.Json.Serialization;
using System.Threading.Tasks;
using QuestViva.Common;
using QuestViva.EditorCore;
using QuestViva.Engine;
using QuestViva.Engine.Types;
using QuestViva.PlayerCore;

namespace QuestViva.WasmEditor;

internal record TreeNodeData(string Key, string Text, string? Parent, string? NodeType, bool IsLibrary, bool CanDelete, bool CanCopy, string? Filename, string? Folder);

internal record ControlOption(string Value, string Label);

internal record TextProcessorCommand(string Command, string Info, string InsertBefore, string InsertAfter);

internal record ControlInfo(
    string? Attribute,
    string ControlType,
    string? Caption,
    List<ControlOption>? Options,
    List<ControlOption>? SubEditors = null,
    string? SubAttribute = null,
    List<TextProcessorCommand>? TextProcessorCommands = null,
    string? AddPrompt = null,
    string? ElementType = null,
    string? ObjectType = null,
    string? ListFilter = null,
    string? Source = null,
    bool Advanced = false,
    string? KeyPrompt = null,
    string? ValuePrompt = null,
    string? SourceExclude = null,
    string? SourceType = null,
    string? CheckboxCaption = null,
    bool IsWalkthrough = false,
    string? Href = null,
    string? NewFile = null,
    bool LockedAfterCreate = false,
    // <freetext/> - a "dropdown" control should let the user type a value not in its
    // <validvalues> list, instead of being restricted to picking one of the listed options.
    bool Freetext = false,
    // <minimum>/<maximum>/<increment> - bounds and step for a "number"/"numberdouble" control.
    double? Minimum = null,
    double? Maximum = null,
    double? Increment = null,
    // <nullable/> - emptying this control's value reverts the attribute to unset/inherited (as
    // opposed to just an empty string, which is still an explicit override) - the frontend calls
    // RemoveAttribute instead of SetAttribute("") when the new value is empty.
    bool Nullable = false,
    // <width> - fixed pixel width for this control (e.g. an exit's "to" object picker), instead
    // of the default flexible sizing.
    int? Width = null,
    // <bold/> - renders a "label" control's caption in bold, e.g. to draw attention to a
    // warning-style label (a locked exit's "to unlock this" note, a disabled-feature notice).
    bool Bold = false,
    // <samerow/> - pack this control onto the same horizontal row as the previous control
    // in the property editor (e.g. Version + Version Code on the Setup tab).
    bool SameRow = false,
    // Shown only because of <alsodisplayifset>: the element still has a value that its other
    // visibility rules would hide, so the frontend warns that it still takes effect and offers
    // to remove it.
    bool Leftover = false,
    // <playertheme/> - on a "colour" control: leaving it empty means the player's own light or dark
    // theme colour (the game's text, link and page colours), so the empty state is labelled
    // that way rather than as a plain "not set".
    bool PlayerTheme = false,
    // <resetoverrides/> - on a "dropdowntypes" control (the game's Theme): the captions of the
    // element's own settings that choosing a type, or the control's Reset button, would clear.
    List<string>? Overrides = null,
    // <previews/> - on a "dropdowntypes" control (the game's Theme): how each type looks, drawn by
    // ThemePicker.svelte in place of a plain dropdown.
    List<DropdownTypePreview>? Previews = null,
    // <darkattribute> - on a "colour" control: the attribute of its dark mode counterpart, another
    // colour control in the same tab. The property editor shows each such pair side by side, in a
    // table with Light and Dark columns, rather than as two separate rows.
    string? DarkAttribute = null,
    // <placeholder> - on a "csseditor" control: example text shown while it's empty.
    string? Placeholder = null,
    // <blanklineafter> - on an "orderedlist" control: the boolean attribute that puts a blank line
    // after an item, with "{id}" for the item's ID. Each shown row gets a button to turn it on.
    string? BlankLineAfter = null,
    // <defaultcaption> - on a <nullable/> "font" control: what its empty choice is called, which
    // says what the setting is when it's not set ("System font", "Same as interface font").
    string? DefaultCaption = null,
    // <defaultfont> - on a <nullable/> "font" control: the font its empty choice is shown in, when
    // that's not the device's system font.
    string? DefaultFont = null,
    // <defaultfrom> - on a <nullable/> "font" control: another font control's attribute, whose
    // font the empty choice means, and is shown in, once that one is set.
    string? DefaultFrom = null,
    // <textfontcaption> - on the interface font's "font" control: what its choice of the game's
    // text font is called. Choosing it sets "text", which Core's InitInterface turns into the
    // text font.
    string? TextFontCaption = null);

// LeftoverFeature is set when the tab is shown only because its feature (a "feature_..."
// checkbox, on the game when LeftoverFeatureOnGame) is turned off while the element still has
// settings for it - the frontend warns that they still take effect and offers to remove them.
internal record TabInfo(
    string? Caption,
    List<ControlInfo> Controls,
    string? HelpUrl = null,
    string? LeftoverFeature = null,
    bool LeftoverFeatureOnGame = false);

internal record FeatureLeftoverInfo(string Element, List<string> Labels);

// SetDropdownType's answer: "ok", "error" or why the type couldn't be set, and the captions of the
// options a <resetoverrides/> control reset.
internal record SetDropdownTypeResponse(string Result, List<string> Reset);

// See WasmEditorBridge.ResolveLocalCover — DataUrl is null when Name is only a resource name
// the caller must resolve itself (a plain unpacked .aslx's sibling-file cover).
internal record LocalCoverResult(string Name, string? DataUrl);

internal record EditorDataResponse(
    Dictionary<string, string?> Attributes,
    List<TabInfo> Tabs,
    List<ControlInfo> Controls,
    bool IsLibraryElement,
    string? Filename);

internal record ScriptControlData(
    string ControlType,
    string? Caption,
    string? Attribute,
    string? Value,
    string? SimpleEditor,
    string? SimpleLabel,
    string? Source,
    List<ControlOption>? Options,
    List<ScriptNodeData>? Scripts,
    string? ObjectType = null,
    bool IsFunctionPicker = false,
    bool IsFunctionParams = false,
    // <breakbefore/> - forces this control onto a new line within the inline flex-wrap row of
    // script controls, e.g. so two adjacent checkboxes with distinct meanings (ShowPage's
    // "allow cancel" / "run turn scripts") don't run together just because they're both short.
    bool BreakBefore = false,
    // The expressionType (e.g. "set", "foreach") this control's <usetemplates> declares - see
    // CoreEditorScriptsVariables.aslx's "=" value control and CoreEditorScriptsScripts.aslx's
    // "foreach" list control. Null for the vast majority of "expression" controls, which have no
    // template picker (e.g. msg's text, MoveObject's destination). "if" conditions are a special
    // case (ScriptNodeData.Expression, not a Controls entry) but use the same "if" expressionType
    // and the same frontend picker, via IfExpressionControlDefinition.
    string? UseTemplates = null,
    // Pre-fetched nested script trees for a "scriptdictionary" control (e.g. switch's "cases"),
    // one per dictionary key - mirrors how the "script" controltype's own Scripts field lets a
    // nested ScriptEditor render from initialData without a further round trip.
    List<CaseScriptData>? Cases = null,
    // <multiline/> - the "textbox" simple editor should render as a resizable textarea that
    // keeps embedded newlines (e.g. msg's message text) instead of a single-line input.
    bool Multiline = false,
    // <expand/> - this control should grow to fill the remaining width of its row instead of
    // being capped to a fixed max-width.
    bool Expand = false,
    // <freetext/> - a "dropdown" controltype or expression's "dropdown" simpleeditor should let
    // the user type a value not in its <validvalues> list, instead of being restricted to
    // picking one of the listed options.
    bool Freetext = false,
    // <minimum>/<maximum>/<increment> - bounds and step for a "number"/"numberdouble" simple
    // editor (e.g. Grid_DrawShape's opacity, 0.0-1.0 step 0.1).
    double? Minimum = null,
    double? Maximum = null,
    double? Increment = null,
    // <colour> - renders a "textbox" control's text in the given CSS colour name (e.g. "Red"
    // for @failed's fallback-script text, "Green" for a // comment) as warning/info styling.
    string? Colour = null
);

internal record ElseIfClauseData(string Id, string Expression, List<ScriptNodeData> Scripts);

internal record CaseScriptData(string Key, List<ScriptNodeData> Scripts);

internal record ScriptNodeData(
    string Id,
    string Type,
    string? DisplayString,
    List<ScriptControlData>? Controls,
    string? Expression,
    List<ScriptNodeData>? ThenScripts,
    List<ElseIfClauseData>? ElseIfClauses,
    List<ScriptNodeData>? ElseScripts,
    // The editor definition's <appliesto> value (e.g. "msg",
    // "(function)OutputTextNoBr"). Lets the client deep-link this command into
    // the documentation; null when its editor definition couldn't be resolved.
    string? Keyword = null
);

internal record ScriptBlockData(List<ScriptNodeData> Scripts);

internal record ScriptCommandInfo(string Keyword, string Display, string Add, string CreateString, bool Advanced, string? Common);

internal record ScriptCategoryInfo(string Name, List<ScriptCommandInfo> Commands, bool Advanced);

internal record ScriptCommandCategoriesData(List<ScriptCategoryInfo> Categories);

internal record ExpressionTemplateControlData(
    string Name,
    string ControlType,
    string? Caption,
    string? Value,
    string? SimpleEditor,
    string? SimpleLabel,
    List<ControlOption>? Options,
    // <minimum>/<maximum>/<increment> - bounds and step for a "number"/"numberdouble" control.
    double? Minimum = null,
    double? Maximum = null,
    double? Increment = null,
    // <breakbefore/> - same as ScriptControlData.BreakBefore, for a template's parameters
    // (e.g. ShowMenu's caption/options/allow cancel each on their own line).
    bool BreakBefore = false
);

internal record ExpressionTemplateData(
    string TemplateName,
    string OriginalPattern,
    List<ExpressionTemplateControlData> Controls
);

internal record ExpressionTemplate(string Name, string? CreateExpression);

internal record ListItemData(string Key, string Value);

internal record AttributeDataItem(
    string Name,
    string? Value,
    bool IsInherited,
    string? Source,
    bool IsDefaultType,
    string Type);

internal record FullAttributeData(List<AttributeDataItem> Attributes, List<AttributeDataItem> InheritedTypes);

internal record GameTemplateInfo(string Id, string Label, string Type);

internal record CompassDirectionInfo(
    string Direction,
    string TypeKey,
    string InverseDirection,
    string InverseTypeKey,
    string? ExitKey,
    string? To,
    bool LookOnly);

internal record ExitRowInfo(string Key, string? Alias, string? To, bool LookOnly);

internal record ExitsData(
    List<CompassDirectionInfo> Compass,
    List<ExitRowInfo> AllExits,
    List<ControlOption> Objects);

internal record VerbInfo(string Attribute, string DisplayPattern);

internal record ExpressionFunctionData(string Name, List<string> Parameters, bool IsUserDefined, bool IsLibrary);

// The script editor's data (GetScriptData), which it reloads after every edit. Most of each
// control's fields are null or false, and writing them all out for every control of a big nested
// script made the JSON about three times the size, so this leaves defaults out (#2747) - the
// client's types mark those fields optional. MaxDepth: ScriptBlockData nests 4 JSON levels per
// wait/for/firsttime block (node -> controls -> control -> scripts), so the default limit of 64
// failed at ~15 nested blocks (#2586).
[JsonSourceGenerationOptions(PropertyNamingPolicy = JsonKnownNamingPolicy.CamelCase, MaxDepth = 1024,
    DefaultIgnoreCondition = JsonIgnoreCondition.WhenWritingDefault)]
[JsonSerializable(typeof(ScriptBlockData))]
internal partial class ScriptDataJsonContext : JsonSerializerContext;

[JsonSourceGenerationOptions(PropertyNamingPolicy = JsonKnownNamingPolicy.CamelCase, MaxDepth = 1024)]
[JsonSerializable(typeof(List<TreeNodeData>))]
[JsonSerializable(typeof(EditorDataResponse))]
[JsonSerializable(typeof(ScriptCommandCategoriesData))]
[JsonSerializable(typeof(List<string>))]
[JsonSerializable(typeof(List<ExpressionTemplate>))]
[JsonSerializable(typeof(ExpressionTemplateData))]
[JsonSerializable(typeof(int[]))]
[JsonSerializable(typeof(List<ListItemData>))]
[JsonSerializable(typeof(FullAttributeData))]
[JsonSerializable(typeof(List<GameTemplateInfo>))]
[JsonSerializable(typeof(ExitsData))]
[JsonSerializable(typeof(List<VerbInfo>))]
[JsonSerializable(typeof(List<TextProcessorCommand>))]
[JsonSerializable(typeof(List<ExpressionFunctionData>))]
[JsonSerializable(typeof(LocalCoverResult))]
[JsonSerializable(typeof(List<FeatureLeftoverInfo>))]
[JsonSerializable(typeof(SetDropdownTypeResponse))]
[JsonSerializable(typeof(Dictionary<string, string>))]
[JsonSerializable(typeof(List<OrderedListItem>))]
[JsonSerializable(typeof(IReadOnlyList<LegacyUiHack>))]
[JsonSerializable(typeof(IReadOnlyList<CheckProblem>))]
internal partial class WasmEditorJsonContext : JsonSerializerContext
{
}

[SuppressMessage("ReSharper", "MemberCanBePrivate.Global")]
public partial class WasmEditorBridge
{
    private static EditorController? _controller;
    private static readonly List<TreeNodeData> TreeNodes = [];
    private static bool _isRebuilding;
    private static bool _suppressTreeEvents;
    private static string? _pendingRenameNewKey;
    private static bool _pendingRetitle;
    private static bool _isDirty;

    // Wires the tree/dirty events a live controller needs to keep the JS-side TreeNodes cache and
    // _isDirty flag in sync. Shared by Initialise (wired before the initial parse, since nothing
    // valid exists yet to protect) and SetGameXml (wired only after a candidate controller has
    // already parsed successfully, so a failed raw-XML edit can never mutate the shared TreeNodes
    // list for the game that's still actually loaded).
    private static void AttachControllerEvents(EditorController controller)
    {
        controller.ClearTree += (_, _) =>
        {
            TreeNodes.Clear();
            _isRebuilding = true;
        };
        controller.BeginTreeUpdate += (_, _) => { };
        controller.EndTreeUpdate += (_, _) => { _isRebuilding = false; };
        controller.AddedNode += OnAddedNode;
        controller.RemovedNode += (_, e) =>
        {
            if (!_suppressTreeEvents)
            {
                TreeNodes.RemoveAll(n => n.Key == e.Key);
            }
        };
        controller.RenamedNode += (_, e) =>
        {
            _pendingRenameNewKey = e.NewName;
            for (var i = 0; i < TreeNodes.Count; i++)
            {
                if (TreeNodes[i].Key == e.OldName)
                {
                    TreeNodes[i] = TreeNodes[i] with { Key = e.NewName, Text = e.NewName };
                }
                else if (TreeNodes[i].Parent == e.OldName)
                {
                    TreeNodes[i] = TreeNodes[i] with {Parent = e.NewName};
                }
            }
        };
        controller.RetitledNode += (_, e) =>
        {
            var idx = TreeNodes.FindIndex(n => n.Key == e.Key);
            if (idx >= 0)
            {
                TreeNodes[idx] = TreeNodes[idx] with {Text = e.NewTitle};
                _pendingRetitle = true;
            }
        };

        controller.Dirty += (_, _) => { _isDirty = true; };
    }

    // Returns "ok" on success, or "error:{message}" — mirrors SetGameXml's convention. A raw
    // exception (e.g. a NullReferenceException from code that assumes Core.aslx's elements are
    // present, which isn't guaranteed if its <include> was deleted from the game) must never
    // cross the WASM boundary uncaught: the runtime's UseSystemResourceKeys switch strips exception
    // message resources, so the caller would otherwise see a bare "Arg_NullReferenceException" with
    // no useful information.
    [JSExport]
    public static async Task<string> Initialise(byte[] gameFileBytes, string filename)
    {
        _controller?.Dispose();
        TreeNodes.Clear();

        var controller = new EditorController();
        string? errorMessage = null;
        controller.ShowMessage += (_, e) => errorMessage = e.Message;
        AttachControllerEvents(controller);
        _controller = controller;

        var gameData = new GameData(gameFileBytes, filename, TakePendingAdjacentFiles());

        bool ok;
        try
        {
            ok = await controller.Initialise(gameData);
        }
        catch (Exception ex)
        {
            controller.Dispose();
            _controller = null;
            return $"error:{ex.Message}";
        }

        if (!ok)
        {
            // WorldModel loaded with recorded errors (e.g. a missing library file, invalid XML) —
            // controller.Initialise already raised ShowMessage with the friendly, full list. Unlike
            // the UpdateTree failure below, there's no reason to keep this controller around: it
            // never reached GameState.Running (WorldModel.InitialiseInternal sets State to
            // Finished on failure), so Save()/GetGameXml() etc. would be operating on a model that
            // was never meant to be edited. Dispose and clear it — same as the exception path
            // above — so a caller that (bug notwithstanding) still tries to use it after a failed
            // Initialise() gets a clear NullReferenceException instead of silently touching a dead
            // model. The JS side (editor-store.ts's openGame) tears down its own stale UI state on
            // this same failure rather than leaving a disconnected controller reachable at all.
            controller.Dispose();
            _controller = null;
            return $"error:{errorMessage ?? "Failed to load game."}";
        }

        try
        {
            controller.UpdateTree();
        }
        catch (Exception ex)
        {
            // The game's element graph loaded without errors, but something in it is missing or
            // malformed enough to break tree construction — most likely a required library (e.g.
            // Core.aslx) was removed from the game's Included Libraries. Leave the controller in
            // place (rather than disposing it) since GetGameXml()/Save() still work off the
            // element graph alone and don't depend on the tree having built.
            TreeNodes.Clear();
            _isDirty = false;
            return $"error:This game could not be fully loaded — it may be missing a required library such as Core.aslx (technical details: {ex.Message}). Check the game's Included Libraries in Code View.";
        }

        _isDirty = false;
        return "ok";
    }

    [JSExport]
    public static string GetGameXml()
    {
        // Unlike Save(), this must not clear _isDirty — it's a read-only peek at the current
        // in-memory state for display purposes, not a save action.
        return _controller?.Save() ?? string.Empty;
    }

    [JSExport]
    public static async Task<string> SetGameXml(string xml)
    {
        if (_controller == null)
        {
            return "error:No game loaded.";
        }

        var filename = _controller.Filename;
        var bytes = System.Text.Encoding.UTF8.GetBytes(xml);
        var gameData = new GameData(bytes, filename, TakePendingAdjacentFiles());

        // Parse into a throwaway controller first — the shared TreeNodes cache and _isDirty flag
        // must not be touched (see AttachControllerEvents) and the live _controller must not be
        // disposed until we know the new XML is actually valid, otherwise a malformed edit would
        // destroy the game that's currently open instead of just failing to apply.
        var candidate = new EditorController();
        string? errorMessage = null;
        candidate.ShowMessage += (_, e) => errorMessage = e.Message;

        bool ok;
        try
        {
            ok = await candidate.Initialise(gameData);
        }
        catch (Exception ex)
        {
            candidate.Dispose();
            return $"error:{ex.Message}";
        }

        if (!ok)
        {
            candidate.Dispose();
            return $"error:{errorMessage ?? "Failed to parse ASLX."}";
        }

        AttachControllerEvents(candidate);
        _controller.Dispose();
        TreeNodes.Clear();
        _controller = candidate;

        try
        {
            _controller.UpdateTree();
        }
        catch (Exception ex)
        {
            // As in Initialise: the element graph parsed fine, but something in it is missing or
            // malformed enough to break tree construction (most likely a required library like
            // Core.aslx was removed from the XML just applied). The controller is already the
            // live one at this point, so GetGameXml()/Save() still reflect it — but TreeNodes is
            // left empty by UpdateTree()'s aborted run, so the tree panel stays blank until the
            // user fixes the XML and applies again.
            _isDirty = false;
            return $"error:This game could not be fully loaded — it may be missing a required library such as Core.aslx (technical details: {ex.Message}). Check the game's Included Libraries in Code View.";
        }

        _isDirty = false;
        return "ok";
    }

    // True when a library filename refers to one shipped inside the Engine assembly (Core.aslx,
    // GamebookCore.aslx, per-language files such as English.aslx, ...) rather than a file the
    // game author uploaded alongside the game — see WorldModel.IsBuiltInLibrary. The Code View
    // panel uses this to show built-in libraries read-only: they don't belong to the game, so
    // editing them directly isn't possible (and IsBuiltInLibrary is also what stops them being
    // deleted, see EditorController.CanDelete).
    [JSExport]
    public static bool IsBuiltInLibrary(string filename)
    {
        return WorldModel.IsBuiltInLibrary(filename);
    }

    // Returns the raw text of a built-in library (e.g. Core.aslx) for the Code View panel's
    // read-only browsing. Custom libraries' content lives in the host's asset storage instead
    // (see AddAdjacentFile), so the JS side reads those via its own FileAdapter — this is only
    // for the engine-shipped ones embedded in the Engine assembly (Core.aslx, per-language files
    // such as English.aslx, ...), resolved with the same resource names GetLibraryStream uses.
    // Null when the library can't be found (defensive; built-in filenames always resolve).
    [JSExport]
    public static string? GetLibraryXml(string filename)
    {
        if (string.IsNullOrEmpty(filename))
        {
            return null;
        }

        try
        {
            using var stream = WorldModel.GetEmbeddedResourceStream("QuestViva.Engine.Core." + filename)
                               ?? WorldModel.GetEmbeddedResourceStream("QuestViva.Engine.Core.Languages." + filename);
            if (stream == null)
            {
                return null;
            }

            using var reader = new StreamReader(stream);
            return reader.ReadToEnd();
        }
        catch
        {
            return null;
        }
    }

    // Validates an edited Included Library's content without touching the live game, mirroring
    // SetGameXml's throwaway-controller approach: the current game is serialized, this library's
    // staged adjacent file is swapped for the new text, and a fresh EditorController tries to
    // load the result. On "ok" the JS side commits the file to the adapter and re-Initialises
    // the live game (libraries are consumed at load time, so the whole model has to reload to
    // pick the change up). A malformed edit returns "error:{message}" here instead — the current
    // game and its live controller are left completely undisturbed.
    [JSExport]
    public static async Task<string> SetLibraryXml(string filename, string xml)
    {
        if (_controller == null)
        {
            return "error:No game loaded.";
        }

        if (WorldModel.IsBuiltInLibrary(filename))
        {
            return "error:This is one of the built-in libraries that ships with the engine. It doesn't belong to your game, so it can't be edited here — copy its contents into a library of your own instead.";
        }

        var gameBytes = System.Text.Encoding.UTF8.GetBytes(_controller.Save());
        var adjacentFiles = TakePendingAdjacentFiles();
        adjacentFiles[filename] = System.Text.Encoding.UTF8.GetBytes(xml);
        var gameData = new GameData(gameBytes, _controller.Filename, adjacentFiles);

        var candidate = new EditorController();
        string? errorMessage = null;
        candidate.ShowMessage += (_, e) => errorMessage = e.Message;

        bool ok;
        try
        {
            ok = await candidate.Initialise(gameData);
        }
        catch (Exception ex)
        {
            candidate.Dispose();
            return $"error:{ex.Message}";
        }

        if (!ok)
        {
            candidate.Dispose();
            return $"error:{errorMessage ?? "Failed to parse ASLX."}";
        }

        // Never becomes the live controller (no AttachControllerEvents), so the shared TreeNodes
        // cache and _isDirty flag are untouched — the game that's currently open stays exactly
        // as it is.
        candidate.Dispose();
        return "ok";
    }

    [JSExport]
    public static string GetTreeNodes()
    {
        return JsonSerializer.Serialize(TreeNodes, WasmEditorJsonContext.Default.ListTreeNodeData);
    }

    [JSExport]
    public static void SetShowLibraryElements(bool show)
    {
        if (_controller == null) return;

        var options = new FilterOptions();
        options.Set("libraries", show);
        _controller.UpdateFilterOptions(options);
        _controller.UpdateTree();
    }

    [JSExport]
    public static string MakeElementLocal(string elementKey)
    {
        if (_controller == null) return "error:No game loaded.";

        _controller.MakeElementLocal(elementKey);
        return "ok";
    }

    [JSExport]
    public static async Task<string?> GetEditorData(string key)
    {
        if (_controller == null)
        {
            return null;
        }

        var data = _controller.GetEditorData(key);

        // data is null for synthetic header nodes (e.g. _objects, _functions) which don't
        // exist as world model elements but do have editor definitions in the ASLX.
        var extended = data as IEditorDataExtendedAttributeInfo;

        var attrs = new Dictionary<string, string?>();
        if (extended != null)
        {
            foreach (var attr in extended.GetAttributeData())
            {
                var val = data!.GetAttribute(attr.AttributeName);
                attrs[attr.AttributeName] = SerializeAttributeValue(val);
            }
        }

        var tabs = new List<TabInfo>();
        var topControls = new List<ControlInfo>();

        var editorName = _controller.GetElementEditorName(key);
        if (editorName != null)
        {
            var def = _controller.GetEditorDefinition(editorName);
            foreach (var tab in def.Tabs.Values)
            {
                if (data != null && !await tab.IsTabVisible(data))
                {
                    continue;
                }

                var visibleControls = data != null
                    ? await FilterVisibleAsync(tab.Controls, data)
                    : tab.Controls.ToList();
                if (data != null)
                {
                    AddDropdownTypeValues(attrs, visibleControls, key, data);
                }

                var leftover = data != null && await tab.IsTabVisibleOnlyForLeftovers(data);
                tabs.Add(new TabInfo(tab.Caption, await ToControlInfosAsync(visibleControls, key, data), tab.HelpUrl,
                    leftover ? tab.FeatureAttribute : null, leftover && tab.IsGameFeature));
            }

            var visibleTopControls = data != null
                ? await FilterVisibleAsync(def.Controls, data)
                : def.Controls.ToList();
            if (data != null)
            {
                AddDropdownTypeValues(attrs, visibleTopControls, key, data);
            }

            topControls.AddRange(await ToControlInfosAsync(visibleTopControls, key, data));
        }
        else if (data == null)
        {
            return null;
        }

        return JsonSerializer.Serialize(
            new EditorDataResponse(attrs, tabs, topControls, extended?.IsLibraryElement ?? false, extended?.Filename),
            WasmEditorJsonContext.Default.EditorDataResponse);
    }

    [JSExport]
    public static string SetAttribute(string elementKey, string attribute, string controlType, string value)
    {
        if (_controller == null)
        {
            return "error";
        }

        var data = _controller.GetEditorData(elementKey);
        if (data == null)
        {
            return "error";
        }

        var typedValue = controlType switch
        {
            "checkbox" => bool.Parse(value),
            "number" => int.TryParse(value, out var i) ? i : value,
            "numberdouble" => double.TryParse(value, NumberStyles.Any,
                CultureInfo.InvariantCulture, out var d)
                ? (object) d
                : value,
            // Matches the old Quest 5 desktop editor's RichTextControl: a multi-line textbox's
            // linebreaks are stored as literal <br/> tags, not raw newlines (which the player
            // would otherwise collapse). Reversed for display in GetEditorData/ConvertRichtextValuesForEditing.
            "richtext" => value.Replace("\r\n", "<br/>").Replace("\n", "<br/>"),
            _ => value
        };

        _pendingRenameNewKey = null;
        _pendingRetitle = false;
        _keptReturnExit = null;
        var oldValue = data.GetAttribute(attribute);
        _controller.StartTransaction($"Set {attribute}");
        try
        {
            var result = data.SetAttribute(attribute, typedValue);
            if (!result.Valid)
            {
                return $"error:{EditorController.GetValidationError(result, typedValue)}";
            }

            // An exit's length or offset on the map: its return exit follows, if it was in step
            _keptReturnExit = _controller.KeepReturnExitInStep(elementKey, attribute, oldValue);

            if (_pendingRenameNewKey != null)
            {
                return $"renamed:{_pendingRenameNewKey}";
            }

            return _pendingRetitle ? "retitled" : "ok";
        }
        finally
        {
            _controller.EndTransaction();
        }
    }

    private static string? _keptReturnExit;

    // The return exit the last SetAttribute changed to match (KeepReturnExitInStep), once, or "".
    [JSExport]
    public static string TakeKeptReturnExit()
    {
        var key = _keptReturnExit ?? "";
        _keptReturnExit = null;
        return key;
    }

    // Makes an exit's map length and offsets match its return exit's, as one undoable change.
    [JSExport]
    public static bool MatchReturnExit(string exitKey) => _controller?.MatchReturnExit(exitKey) ?? false;

    // The exit back from where an exit leads (ExitPairs), or "" if there isn't exactly one.
    [JSExport]
    public static string GetReturnExit(string exitKey) => _controller?.GetReturnExit(exitKey) ?? "";

    [JSExport]
    public static string SetMultiType(string elementKey, string attribute, string newType)
    {
        if (_controller == null)
        {
            return "error";
        }

        var data = _controller.GetEditorData(elementKey);
        if (data == null)
        {
            return "error";
        }

        _controller.StartTransaction($"Set type of {attribute}");
        try
        {
            switch (newType)
            {
                case "null":
                    data.SetAttribute(attribute, null!);
                    break;
                case "string":
                    data.SetAttribute(attribute, "");
                    break;
                case "boolean":
                    data.SetAttribute(attribute, false);
                    break;
                case "script":
                    _controller.CreateNewEditableScripts(elementKey, attribute, null!, false);
                    break;
                case "scriptdictionary":
                    _controller.CreateNewEditableScriptDictionary(elementKey, attribute, null!, null!, false);
                    break;
                case "simplepattern":
                    data.SetAttribute(attribute, new EditorCommandPattern(""));
                    break;
                default:
                    return $"Unknown type: {newType}";
            }

            return "ok";
        }
        catch (Exception ex)
        {
            return ex.Message;
        }
        finally
        {
            _controller.EndTransaction();
        }
    }

    [JSExport]
    public static string SetObjectReference(string elementKey, string attribute, string objectName)
    {
        if (_controller == null)
        {
            return "error";
        }

        var data = _controller.GetEditorData(elementKey);
        if (data == null)
        {
            return "error";
        }

        _controller.StartTransaction($"Set {attribute}");
        try
        {
            var objRef = data.GetAttribute(attribute) as IEditableObjectReference
                         ?? _controller.CreateNewEditableObjectReference(elementKey, attribute, false);
            objRef.Reference = objectName;
            return "ok";
        }
        catch (Exception ex)
        {
            return ex.Message;
        }
        finally
        {
            _controller.EndTransaction();
        }
    }

    [JSExport]
    public static string Save()
    {
        var xml = _controller?.Save() ?? string.Empty;
        _isDirty = false;
        return xml;
    }

    [JSExport]
    public static bool IsDirty() => _isDirty;

    // The walkthrough's own seed or its parent's, or -1 when neither sets one (JSExport can't return
    // int?), for editor-store.ts's walkthrough Play and Record.
    [JSExport]
    public static int GetWalkthroughSeed(string elementKey) => _controller?.GetWalkthroughSeed(elementKey) ?? -1;

    // Whether the game still has this walkthrough, for the Preview's Save as walkthrough: the
    // walkthrough the Preview started by playing may have been renamed or deleted since.
    [JSExport]
    public static bool IsWalkthrough(string elementKey) => _controller?.IsWalkthrough(elementKey) ?? false;

    [JSExport]
    public static string GetGameId() => _controller?.GameId ?? string.Empty;

    [JSExport]
    public static string GetGameName() => _controller?.GameName ?? string.Empty;

    [JSExport]
    public static string GetGameDescription() => _controller?.GameDescription ?? string.Empty;

    [JSExport]
    public static string GetGameCover() => _controller?.GameCover ?? string.Empty;

    [JSExport]
    public static bool IsGamebook() => _controller?.EditorStyle == EditorStyle.GameBook;

    // The HTML exports' page: WasmPlayer's index.html (template) with the game's package embedded,
    // as PlayerExport builds it for qv publish too. cdnBase is set for the single file, which loads
    // the player from jsDelivr, and null for the zip, which has the player beside it. description
    // is already plain text.
    [JSExport]
    public static string BuildEmbeddedPlayerHtml(string template, byte[] package, string filename, string? cdnBase,
        string title, string description, string? coverUrl, string ifid) =>
        PlayerExport.BuildHtml(template,
            new ExportedGame(package, filename, title, description, ifid, coverUrl),
            string.IsNullOrEmpty(cdnBase) ? null : cdnBase);

    // The player files the zip export puts beside its page, from the player's export-manifest.json
    // and _framework/dotnet.js, which holds the boot manifest.
    [JSExport]
    public static string[] GetPlayerExportFiles(string exportManifestJson, string dotnetJs) =>
        [.. PlayerExport.PlayerFiles(exportManifestJson, dotnetJs)];

    [JSExport]
    public static int GetAslVersion() => _controller?.AslVersion ?? 0;

    [JSExport]
    public static bool SaveWillUpgrade() => _controller?.SaveWillUpgrade ?? false;

    [JSExport]
    public static string GetOwnJavascriptFiles() => JsonSerializer.Serialize(
        _controller?.OwnJavascriptFiles.ToList() ?? [], WasmEditorJsonContext.Default.ListString);

    // The Display and Interface tabs' attributes as one JSON object of plain values (and string
    // lists, as arrays), for
    // editor-store.ts to send a running Preview whichever have changed (WasmPlayerBridge.ReapplyInterface).
    [JSExport]
    public static string GetLiveInterfaceAttributes()
    {
        using var stream = new MemoryStream();
        using (var writer = new Utf8JsonWriter(stream))
        {
            writer.WriteStartObject();
            foreach (var (name, value) in _controller?.GetLiveInterfaceAttributes() ?? new Dictionary<string, object?>())
            {
                writer.WritePropertyName(name);
                switch (value)
                {
                    case string s: writer.WriteStringValue(s); break;
                    case bool b: writer.WriteBooleanValue(b); break;
                    case int i: writer.WriteNumberValue(i); break;
                    case double d: writer.WriteNumberValue(d); break;
                    case IEnumerable<string> list:
                        writer.WriteStartArray();
                        foreach (var item in list) writer.WriteStringValue(item);
                        writer.WriteEndArray();
                        break;
                    default: writer.WriteNullValue(); break;
                }
            }
            writer.WriteEndObject();
        }

        return System.Text.Encoding.UTF8.GetString(stream.ToArray());
    }

    // The game's problems, as `qv check` finds them (EditorController.CheckGame), for the Check
    // game panel and Publish. Blocks the UI thread while it parses every script, so the caller
    // paints its busy state first.
    [JSExport]
    public static string CheckGame() => JsonSerializer.Serialize(_controller?.CheckGame() ?? [],
        WasmEditorJsonContext.Default.IReadOnlyListCheckProblem);

    // javascriptFilesJson maps each of GetOwnJavascriptFiles' files to its text, for those the
    // host could read: a .js file is an asset in the host's own storage, not something C# can see.
    [JSExport]
    public static string GetLegacyUiHacks(string javascriptFilesJson)
    {
        var files = JsonSerializer.Deserialize(javascriptFilesJson, WasmEditorJsonContext.Default.DictionaryStringString)!;
        return JsonSerializer.Serialize(_controller?.FindLegacyUiHacks(files) ?? [],
            WasmEditorJsonContext.Default.IReadOnlyListLegacyUiHack);
    }

    // Play tab "Recently played" cover art for local files — entirely independent of
    // _controller (doesn't touch the currently-open editor session), a fresh GameQuery per
    // call instead. Several of these can be in flight at once (one per recent-local-play
    // card, resolved concurrently on the Play tab), so unlike PrepareSaveGame/GetSaveGameBytes
    // above this can't stash its result in a shared static field for a synchronous follow-up
    // call to collect — two overlapping calls would race over that field. Instead the whole
    // result comes back in one shot, as a JSON LocalCoverResult: DataUrl is set when the game
    // format embeds its own resources (.quest package, legacy .asl/.cas) and the cover was
    // found inside; otherwise (a plain unpacked .aslx, where the cover lives as a sibling file
    // GetResourceStream can't see — GameData has no filesystem access) DataUrl
    // is null and the caller resolves Name itself via its own FileAdapter.
    [JSExport]
    public static async Task<string?> ResolveLocalCover(byte[] gameFileBytes, string filename)
    {
        try
        {
            var query = new GameQuery(filename, gameFileBytes);
            if (!await query.Initialise()) return null;

            var coverName = query.CoverResourceName;
            if (string.IsNullOrEmpty(coverName)) return null;

            string? dataUrl = null;
            using (var stream = query.GetResource(coverName))
            {
                if (stream != null)
                {
                    using var ms = new MemoryStream();
                    await stream.CopyToAsync(ms);
                    dataUrl = $"data:{PlayerHelper.GetContentType(coverName)};base64,{Convert.ToBase64String(ms.ToArray())}";
                }
            }

            return JsonSerializer.Serialize(new LocalCoverResult(coverName, dataUrl), WasmEditorJsonContext.Default.LocalCoverResult);
        }
        catch
        {
            // Best-effort: a malformed/unsupported local file must never break the
            // Recently Played list, it should just keep the placeholder icon.
            return null;
        }
    }

    // Included Library elements only store a filename (<include ref="lib.aslx"/> — see
    // IncludeSaver); the library's actual content lives in the host's asset storage (IndexedDB,
    // OPFS, disk, ...), which this WASM module has no access to itself. So before every
    // (re)load, the JS side fetches each candidate asset's bytes and stages them here one at a
    // time ([JSExport] can't marshal an array of blobs in one call), the same way
    // AddPublishAsset/PendingPublishAssets stage assets for CreatePublishPackage below.
    // Initialise/SetGameXml consume and clear this before constructing their
    // GameData, regardless of whether the load succeeds.
    private static readonly Dictionary<string, byte[]> PendingAdjacentFiles = [];

    [JSExport]
    public static void AddAdjacentFile(string filename, byte[] data)
    {
        PendingAdjacentFiles[filename] = data;
    }

    private static Dictionary<string, byte[]> TakePendingAdjacentFiles()
    {
        var files = new Dictionary<string, byte[]>(PendingAdjacentFiles);
        PendingAdjacentFiles.Clear();
        return files;
    }

    // [JSExport] can't marshal an array of blobs in one call, so assets are staged one
    // at a time (same shape as the dirty-flag polling above) then consumed by
    // CreatePublishPackage, which also clears the staged list whether or not it succeeds.
    private static readonly List<EditorController.PackageIncludeFile> PendingPublishAssets = [];

    [JSExport]
    public static void AddPublishAsset(string filename, byte[] data)
    {
        PendingPublishAssets.Add(new EditorController.PackageIncludeFile
        {
            Filename = filename,
            Content = new MemoryStream(data)
        });
    }

    // Returns the .quest package bytes, or an empty array on failure — a real package
    // is never empty since it always contains at least the game.aslx entry.
    [JSExport]
    public static byte[] CreatePublishPackage()
    {
        var assets = PendingPublishAssets.ToArray();
        PendingPublishAssets.Clear();
        if (_controller == null)
        {
            return [];
        }

        using var stream = new MemoryStream();
        var result = _controller.Publish(null, assets, stream);
        return result.Valid ? stream.ToArray() : [];
    }

    [JSExport]
    public static bool CanUndo()
    {
        return _controller?.GetUndoItems().Any() ?? false;
    }

    [JSExport]
    public static bool CanRedo()
    {
        return _controller?.GetRedoItems().Any() ?? false;
    }

    [JSExport]
    public static async Task Undo()
    {
        if (_controller == null || !_controller.GetUndoItems().Any())
        {
            return;
        }

        await _controller.Undo();
    }

    [JSExport]
    public static void Redo()
    {
        if (_controller == null || !_controller.GetRedoItems().Any())
        {
            return;
        }

        _controller.Redo();
    }

    [JSExport]
    public static string SetDropdownType(string elementKey, string controlId, string selectedType)
    {
        if (_controller == null)
        {
            return "error";
        }

        var editorName = _controller.GetElementEditorName(elementKey);
        if (editorName == null)
        {
            return "error";
        }

        var def = _controller.GetEditorDefinition(editorName);

        var ctrl = def.Tabs.Values.SelectMany(t => t.Controls)
            .Concat(def.Controls)
            .FirstOrDefault(c => c.Id == controlId);
        if (ctrl == null)
        {
            return "error";
        }

        if (ctrl.GetDictionary("types") == null)
        {
            return "error";
        }

        var result = _controller.SetDropdownType(elementKey, ctrl, selectedType);
        return JsonSerializer.Serialize(
            new SetDropdownTypeResponse(result.Valid ? "ok" : result.Message ?? "error",
                AttributeCaptions(def, result.ResetAttributes)),
            WasmEditorJsonContext.Default.SetDropdownTypeResponse);
    }

    [JSExport]
    public static string SetSelectedFilter(string elementKey, string filterGroupName, string filterValue)
    {
        if (_controller == null)
        {
            return "error";
        }

        var data = _controller.GetEditorData(elementKey);
        if (data == null)
        {
            return "error";
        }

        // GetEditorData() returns a fresh IEditorData on every call, so the in-memory selection
        // SetSelectedFilter() would normally record doesn't survive past this one call — the very
        // next GetEditorData() (e.g. the refetch after this returns) starts over and falls back to
        // GetDefaultFilterName()'s inference from which of the group's attributes is populated. So
        // to make the choice stick, drive that same inference: populate the chosen filter's
        // attribute (if not already) and clear the others in the group.
        var editorName = _controller.GetElementEditorName(elementKey);
        if (editorName == null)
        {
            return "error";
        }

        var def = _controller.GetEditorDefinition(editorName);
        var groupControls = def.Tabs.Values.SelectMany(t => t.Controls)
            .Concat(def.Controls)
            .Where(c => c.Attribute != null && c.GetString("filtergroup") == filterGroupName)
            .ToList();

        _controller.StartTransaction($"Set {filterGroupName}");
        try
        {
            foreach (var ctrl in groupControls)
            {
                var isSelected = ctrl.GetString("filter") == filterValue;
                var hasValue = data.GetAttribute(ctrl.Attribute!) != null;
                if (isSelected && !hasValue)
                {
                    data.SetAttribute(ctrl.Attribute!, "");
                }
                else if (!isSelected && hasValue)
                {
                    data.SetAttribute(ctrl.Attribute!, null!);
                }
            }

            data.SetSelectedFilter(filterGroupName, filterValue);
            return "ok";
        }
        finally
        {
            _controller.EndTransaction();
        }
    }

    [JSExport]
    public static string AddListItem(string elementKey, string attribute, string value)
    {
        if (_controller == null)
        {
            return "error";
        }

        var data = _controller.GetEditorData(elementKey);
        if (data == null)
        {
            return "error";
        }

        try
        {
            if (data.GetAttribute(attribute) is not IEditableList<string> existing)
            {
                _controller.CreateNewEditableList(elementKey, attribute, value, true);
            }
            else
            {
                // One transaction for the copy onto the element and the edit, so one Undo takes
                // back both (#3257). The list's own Add joins it.
                // Checked first, so a rejected edit doesn't copy the list onto the element
                var validation = existing.CanAdd(value);
                if (!validation.Valid)
                {
                    return validation.Message.ToString();
                }

                _controller.StartTransaction($"Add '{value}'");
                try
                {
                    _controller.EnsureLocalList(data, attribute, existing).Add(value);
                }
                finally
                {
                    _controller.EndTransaction();
                }
            }

            return "ok";
        }
        catch (Exception ex)
        {
            return ex.Message;
        }
    }

    [JSExport]
    public static string RemoveListItem(string elementKey, string attribute, string key)
    {
        if (_controller == null)
        {
            return "error";
        }

        var data = _controller.GetEditorData(elementKey);
        if (data == null)
        {
            return "error";
        }

        // Checked first, so a bad key doesn't copy the list onto the element
        if (data.GetAttribute(attribute) is not IEditableList<string> list || !list.Items.ContainsKey(key))
        {
            return "error";
        }

        // One transaction for the copy onto the element and the edit, so one Undo takes back both
        // (#3257)
        _controller.StartTransaction("Remove items from list");
        try
        {
            // The copy's items have keys of their own
            var (local, localKey) = _controller.EnsureLocalList(data, attribute, list, key);
            local.Remove(localKey);
            return "ok";
        }
        catch (Exception ex)
        {
            return ex.Message;
        }
        finally
        {
            _controller.EndTransaction();
        }
    }

    [JSExport]
    public static string UpdateListItem(string elementKey, string attribute, string key, string value)
    {
        if (_controller == null)
        {
            return "error";
        }

        var data = _controller.GetEditorData(elementKey);
        if (data == null)
        {
            return "error";
        }

        // Checked first, so a bad key doesn't copy the list onto the element
        if (data.GetAttribute(attribute) is not IEditableList<string> list || !list.Items.ContainsKey(key))
        {
            return "error";
        }

        // One transaction for the copy onto the element and the edit, so one Undo takes back both
        // (#3257)
        _controller.StartTransaction($"Update '{value}'");
        try
        {
            // The copy's items have keys of their own
            var (local, localKey) = _controller.EnsureLocalList(data, attribute, list, key);
            local.Update(localKey, value);
            return "ok";
        }
        catch (Exception ex)
        {
            return ex.Message;
        }
        finally
        {
            _controller.EndTransaction();
        }
    }

    // Script-parameter-list variants of Add/Remove/UpdateListItem above. A script "list" control
    // (e.g. Call function's parameters, FunctionCallScript attribute "1") lives inside a script
    // tree at an arbitrary containerPath/scriptIndex rather than directly on an element, so it
    // can't be reached via GetEditorData(elementKey) — and unlike element attributes there's no
    // inherited/default-type variant to localize, so EnsureLocalList doesn't apply. Mutating the
    // IEditableList<string> directly (Add/Remove/Update) is required here rather than going
    // through script.SetParameter(paramAttribute, ...): FunctionCallScript.SetParameterInternal
    // deliberately throws for its parameter-list index, since parameter changes must go through
    // the list itself.
    private static IEditableList<string>? GetScriptParamList(string elementKey, string attribute,
        string containerPath, int scriptIndex, string paramAttribute)
    {
        var scripts = GetScripts(elementKey, attribute);
        if (scripts == null)
        {
            return null;
        }

        var container = ResolveContainer(scripts, containerPath);
        if (container == null || scriptIndex < 0 || scriptIndex >= container.Count)
        {
            return null;
        }

        var editorData = _controller!.GetScriptEditorData(container[scriptIndex]);
        return editorData.GetAttribute(paramAttribute) as IEditableList<string>;
    }

    [JSExport]
    public static string AddScriptListItem(string elementKey, string attribute, string containerPath,
        int scriptIndex, string paramAttribute, string value)
    {
        if (_controller == null)
        {
            return "error";
        }

        var list = GetScriptParamList(elementKey, attribute, containerPath, scriptIndex, paramAttribute);
        if (list == null)
        {
            return "error";
        }

        // No StartTransaction/EndTransaction here: EditableList<T>.Add opens its own transaction
        // when none is open.
        try
        {
            list.Add(value);
            return "ok";
        }
        catch (Exception ex)
        {
            return ex.Message;
        }
    }

    [JSExport]
    public static string RemoveScriptListItem(string elementKey, string attribute, string containerPath,
        int scriptIndex, string paramAttribute, string key)
    {
        if (_controller == null)
        {
            return "error";
        }

        var list = GetScriptParamList(elementKey, attribute, containerPath, scriptIndex, paramAttribute);
        if (list == null)
        {
            return "error";
        }

        try
        {
            list.Remove(key);
            return "ok";
        }
        catch (Exception ex)
        {
            return ex.Message;
        }
    }

    [JSExport]
    public static string UpdateScriptListItem(string elementKey, string attribute, string containerPath,
        int scriptIndex, string paramAttribute, string key, string value)
    {
        if (_controller == null)
        {
            return "error";
        }

        var list = GetScriptParamList(elementKey, attribute, containerPath, scriptIndex, paramAttribute);
        if (list == null)
        {
            return "error";
        }

        try
        {
            list.Update(key, value);
            return "ok";
        }
        catch (Exception ex)
        {
            return ex.Message;
        }
    }

    // Resizes a script parameter list to an exact count, trimming or padding at the end while
    // leaving surviving indices' values untouched. Used when the Call function picker's chosen
    // function has a known, fixed arity (see EditorController.GetExpressionFunctions) so the
    // parameter boxes can be relabelled with real parameter names and kept in sync with the
    // function's declared signature, instead of requiring the generic +/- item-list UI.
    [JSExport]
    public static string SetScriptListItemCount(string elementKey, string attribute, string containerPath,
        int scriptIndex, string paramAttribute, int count)
    {
        if (_controller == null)
        {
            return "error";
        }

        var list = GetScriptParamList(elementKey, attribute, containerPath, scriptIndex, paramAttribute);
        if (list == null)
        {
            return "error";
        }

        try
        {
            var keys = list.ItemsList.Select(i => i.Key).ToList();
            while (keys.Count > count)
            {
                var key = keys[^1];
                list.Remove(key);
                keys.RemoveAt(keys.Count - 1);
            }

            while (keys.Count < count)
            {
                list.Add("");
                keys = list.ItemsList.Select(i => i.Key).ToList();
            }

            return "ok";
        }
        catch (Exception ex)
        {
            return ex.Message;
        }
    }

    // Script-parameter-scriptdictionary variant of the above, for a "scriptdictionary" control
    // living inside a script tree (e.g. switch's "cases", attribute "1") rather than directly on
    // an element - same rationale as GetScriptParamList. Unlike switch's expression/default
    // parameters, SwitchScript.CasesAsQuestDictionary always exists (created empty in the
    // constructor), so — unlike AddScriptDictionaryItem's element-attribute equivalent — there's
    // no "create the dictionary if it doesn't exist yet" branch to worry about here.
    private static IEditableDictionary<IEditableScripts>? GetScriptParamDict(string elementKey, string attribute,
        string containerPath, int scriptIndex, string paramAttribute)
    {
        var scripts = GetScripts(elementKey, attribute);
        if (scripts == null)
        {
            return null;
        }

        var container = ResolveContainer(scripts, containerPath);
        if (container == null || scriptIndex < 0 || scriptIndex >= container.Count)
        {
            return null;
        }

        var editorData = _controller!.GetScriptEditorData(container[scriptIndex]);
        return editorData.GetAttribute(paramAttribute) as IEditableDictionary<IEditableScripts>;
    }

    [JSExport]
    public static string AddScriptDictCase(string elementKey, string attribute, string containerPath,
        int scriptIndex, string paramAttribute, string key)
    {
        if (_controller == null)
        {
            return "error";
        }

        var dict = GetScriptParamDict(elementKey, attribute, containerPath, scriptIndex, paramAttribute);
        if (dict == null)
        {
            return "error";
        }

        try
        {
            var validation = dict.CanAdd(key);
            if (!validation.Valid)
            {
                return validation.Message.ToString();
            }

            var emptyScript = _controller.CreateNewEditableScripts(null!, null!, null!, false);
            dict.Add(key, emptyScript);
            return "ok";
        }
        catch (Exception ex)
        {
            return ex.Message;
        }
    }

    [JSExport]
    public static string RemoveScriptDictCase(string elementKey, string attribute, string containerPath,
        int scriptIndex, string paramAttribute, string key)
    {
        if (_controller == null)
        {
            return "error";
        }

        var dict = GetScriptParamDict(elementKey, attribute, containerPath, scriptIndex, paramAttribute);
        if (dict == null)
        {
            return "error";
        }

        try
        {
            dict.Remove(key);
            return "ok";
        }
        catch (Exception ex)
        {
            return ex.Message;
        }
    }

    [JSExport]
    public static string RenameScriptDictCase(string elementKey, string attribute, string containerPath,
        int scriptIndex, string paramAttribute, string oldKey, string newKey)
    {
        if (_controller == null)
        {
            return "error";
        }

        var dict = GetScriptParamDict(elementKey, attribute, containerPath, scriptIndex, paramAttribute);
        if (dict == null)
        {
            return "error";
        }

        if (oldKey == newKey)
        {
            return "ok";
        }

        try
        {
            var validation = dict.CanAdd(newKey);
            if (!validation.Valid)
            {
                return validation.Message.ToString();
            }

            dict.ChangeKey(oldKey, newKey);
            return "ok";
        }
        catch (Exception ex)
        {
            return ex.Message;
        }
    }

    private static async Task<List<ControlInfo>> ToControlInfosAsync(IEnumerable<IEditorControl> controls, string key,
        IEditorData? data)
    {
        var result = new List<ControlInfo>();
        foreach (var c in controls)
        {
            var info = ToControlInfo(c, key);
            if (data != null && await c.IsControlVisibleOnlyBecauseSet(data))
            {
                info = info with {Leftover = true};
            }

            result.Add(info);
        }

        return result;
    }

    private static async Task<List<IEditorControl>> FilterVisibleAsync(IEnumerable<IEditorControl> controls, IEditorData data)
    {
        var result = new List<IEditorControl>();
        foreach (var c in controls)
        {
            if (await c.IsControlVisible(data))
            {
                result.Add(c);
            }
        }
        return result;
    }

    private static void AddDropdownTypeValues(Dictionary<string, string?> attrs, List<IEditorControl> controls,
        string elementKey, IEditorData data)
    {
        foreach (var ctrl in controls.Where(c => c.ControlType == "dropdowntypes"))
        {
            attrs[ctrl.Id!] = _controller!.GetSelectedDropDownType(ctrl, elementKey);
        }

        foreach (var ctrl in controls.Where(c => c.ControlType == "multi" && c.Attribute != null))
        {
            var val = data.GetAttribute(ctrl.Attribute!);
            attrs[ctrl.Id!] = val switch
            {
                null => "null",
                string => "string",
                bool => "boolean",
                int => "int",
                double => "double",
                IEditableScripts => "script",
                IEditableObjectReference => "object",
                IEditableCommandPattern => "simplepattern",
                IEditableDictionary<IEditableScripts> => "scriptdictionary",
                _ => "null"
            };

            // Matches the old Quest 5 desktop editor's RichTextControl.Populate: a <multi> control
            // whose active string sub-editor is richtext (e.g. object descriptions, via
            // <editors>string=richtext</editors>) shows real linebreaks, not the <br/> markup
            // they're stored as (see SetAttribute).
            if (val is string strVal && ctrl.GetDictionary("editors") is { } editors &&
                editors.TryGetValue("string", out var stringSubEditor) && stringSubEditor == "richtext")
            {
                attrs[ctrl.Attribute!] = strVal.Replace("<br/>", "\n").Replace("<br />", "\n");
            }
        }

        foreach (var ctrl in controls.Where(c => c.ControlType == "filter"))
        {
            var filterGroupName = ctrl.GetString("filtergroupname");
            if (filterGroupName == null)
            {
                continue;
            }

            attrs[ctrl.Id!] = data.GetSelectedFilter(filterGroupName)
                ?? ctrl.Parent!.GetDefaultFilterName(filterGroupName, data);
        }

        // Matches the old Quest 5 desktop editor's RichTextControl.Populate: show real linebreaks
        // in the textarea rather than the <br/> markup they're stored as (see SetAttribute).
        foreach (var ctrl in controls.Where(c => c.ControlType == "richtext" && c.Attribute != null))
        {
            if (attrs.TryGetValue(ctrl.Attribute!, out var richtextValue) && richtextValue != null)
            {
                attrs[ctrl.Attribute!] = richtextValue.Replace("<br/>", "\n").Replace("<br />", "\n");
            }
        }
    }

    // ── Script editor API ──────────────────────────────────────────────────────

    [JSExport]
    public static string GetScriptCode(string elementKey, string attribute)
    {
        var scripts = GetScripts(elementKey, attribute);
        if (scripts is not EditableScripts editableScripts)
        {
            return string.Empty;
        }

        return editableScripts.Code;
    }

    // What SetScriptCode will make of the code's curly quotes, so Code view can show the author
    // the code as it was applied.
    [JSExport]
    public static string StraightenScriptQuotes(string code) => CurlyQuotes.Straighten(code);

    [JSExport]
    public static string SetScriptCode(string elementKey, string attribute, string code)
    {
        if (_controller == null)
        {
            return "error";
        }

        var scripts = GetScripts(elementKey, attribute);

        if (scripts is not EditableScripts editableScripts)
        {
            if (string.IsNullOrWhiteSpace(code))
            {
                return "ok";
            }

            // Attribute not yet set — create an empty container then fall through to set Code
            _controller.CreateNewEditableScripts(elementKey, attribute, null!, false);
            scripts = GetScripts(elementKey, attribute);
            if (scripts is not EditableScripts newScripts)
            {
                return "error";
            }

            editableScripts = newScripts;
        }

        try
        {
            editableScripts.Code = code;
            return "ok";
        }
        catch (Exception ex)
        {
            return ex.Message;
        }
    }

    // The code of the scripts at these indexes in one block of a script, as Code view would show them
    [JSExport]
    public static string GetScriptsCode(string elementKey, string attribute, string containerPath, string indicesJson)
    {
        var scripts = GetScripts(elementKey, attribute);
        var container = scripts == null ? null : ResolveContainer(scripts, containerPath);
        var indices = JsonSerializer.Deserialize(indicesJson, WasmEditorJsonContext.Default.Int32Array);
        return container == null || indices == null ? string.Empty : container.CodeOf(indices);
    }

    [JSExport]
    public static string CopyScripts(string elementKey, string attribute, string containerPath, string indicesJson)
    {
        if (_controller == null)
        {
            return "error";
        }

        var scripts = GetScripts(elementKey, attribute);
        if (scripts == null)
        {
            return "error";
        }

        var container = ResolveContainer(scripts, containerPath);
        if (container == null)
        {
            return "error";
        }

        var indices = JsonSerializer.Deserialize(indicesJson, WasmEditorJsonContext.Default.Int32Array);
        if (indices == null || indices.Length == 0)
        {
            return "error";
        }

        container.Copy(indices);
        return "ok";
    }

    [JSExport]
    public static string CutScripts(string elementKey, string attribute, string containerPath, string indicesJson)
    {
        if (_controller == null)
        {
            return "error";
        }

        var scripts = GetScripts(elementKey, attribute);
        if (scripts == null)
        {
            return "error";
        }

        var container = ResolveContainer(scripts, containerPath);
        if (container == null)
        {
            return "error";
        }

        var indices = JsonSerializer.Deserialize(indicesJson, WasmEditorJsonContext.Default.Int32Array);
        if (indices == null || indices.Length == 0)
        {
            return "error";
        }

        try
        {
            container.Cut(indices);
            return "ok";
        }
        catch (Exception ex)
        {
            return ex.Message;
        }
    }

    [JSExport]
    public static string DeleteScripts(string elementKey, string attribute, string containerPath, string indicesJson)
    {
        if (_controller == null)
        {
            return "error";
        }

        var scripts = GetScripts(elementKey, attribute);
        if (scripts == null)
        {
            return "error";
        }

        var container = ResolveContainer(scripts, containerPath);
        if (container == null)
        {
            return "error";
        }

        var indices = JsonSerializer.Deserialize(indicesJson, WasmEditorJsonContext.Default.Int32Array);
        if (indices == null || indices.Length == 0)
        {
            return "ok";
        }

        container.Remove(indices);
        return "ok";
    }

    [JSExport]
    // index: where in the container to paste; -1 (or past the end) pastes at the end.
    public static string PasteScripts(string elementKey, string attribute, string containerPath, int index)
    {
        if (_controller == null)
        {
            return "error";
        }

        if (!_controller.CanPasteScript())
        {
            return "error";
        }

        var scripts = GetScripts(elementKey, attribute);

        // No scripts container yet (attribute never set) — create an empty one then paste
        if (scripts == null && string.IsNullOrEmpty(containerPath))
        {
            _controller.StartTransaction("Paste script");
            try
            {
                _controller.CreateNewEditableScripts(elementKey, attribute, null!, false);
                scripts = GetScripts(elementKey, attribute);
                if (scripts == null)
                {
                    return "error";
                }

                scripts.Paste(0, false);
                return "ok";
            }
            catch (Exception ex)
            {
                return ex.Message;
            }
            finally
            {
                _controller.EndTransaction();
            }
        }

        if (scripts == null)
        {
            return "error";
        }

        var container = ResolveContainer(scripts, containerPath, createIfMissing: true);
        if (container == null)
        {
            return "error";
        }

        container.Paste(index < 0 || index > container.Count ? container.Count : index, true);
        return "ok";
    }

    [JSExport]
    public static bool CanPasteScript()
    {
        return _controller?.CanPasteScript() ?? false;
    }

    [JSExport]
    public static string? GetScriptData(string elementKey, string attribute)
    {
        var scripts = GetScripts(elementKey, attribute);
        if (scripts == null)
        {
            return null;
        }

        return JsonSerializer.Serialize(BuildScriptBlockData(scripts), ScriptDataJsonContext.Default.ScriptBlockData);
    }

    [JSExport]
    public static string SetScriptParameter(string elementKey, string attribute, string containerPath, int scriptIndex,
        string paramName, string value)
    {
        if (_controller == null)
        {
            return "error";
        }

        var scripts = GetScripts(elementKey, attribute);
        if (scripts == null)
        {
            return "error";
        }

        var container = ResolveContainer(scripts, containerPath);
        if (container == null || scriptIndex < 0 || scriptIndex >= container.Count)
        {
            return "error";
        }

        var script = container[scriptIndex];

        _controller.StartTransaction("Set script parameter");
        try
        {
            script.SetParameter(paramName, value);
            return "ok";
        }
        catch (Exception ex)
        {
            return ex.Message;
        }
        finally
        {
            _controller.EndTransaction();
        }
    }

    [JSExport]
    public static string SetIfExpression(string elementKey, string attribute, string containerPath, int scriptIndex,
        string expression)
    {
        if (_controller == null)
        {
            return "error";
        }

        var scripts = GetScripts(elementKey, attribute);
        if (scripts == null)
        {
            return "error";
        }

        var container = ResolveContainer(scripts, containerPath);
        if (container == null || scriptIndex < 0 || scriptIndex >= container.Count)
        {
            return "error";
        }

        var script = container[scriptIndex];
        if (script is not EditableIfScript ifScript)
        {
            return "not an if script";
        }

        _controller.StartTransaction("Set if expression");
        try
        {
            ifScript.SetAttribute("expression", expression);
            return "ok";
        }
        finally
        {
            _controller.EndTransaction();
        }
    }

    [JSExport]
    public static string SetElseIfExpression(string elementKey, string attribute, string containerPath, int scriptIndex,
        int elseIfIndex, string expression)
    {
        if (_controller == null)
        {
            return "error";
        }

        var scripts = GetScripts(elementKey, attribute);
        if (scripts == null)
        {
            return "error";
        }

        var container = ResolveContainer(scripts, containerPath);
        if (container == null || scriptIndex < 0 || scriptIndex >= container.Count)
        {
            return "error";
        }

        var script = container[scriptIndex];
        if (script is not EditableIfScript ifScript)
        {
            return "not an if script";
        }

        var elseIf = ifScript.ElseIfScripts.ElementAtOrDefault(elseIfIndex);
        if (elseIf == null)
        {
            return "error";
        }

        _controller.StartTransaction("Set else-if expression");
        try
        {
            elseIf.SetAttribute("expression", expression);
            return "ok";
        }
        finally
        {
            _controller.EndTransaction();
        }
    }

    [JSExport]
    // index: where in the container to insert; -1 (or past the end) adds at the end.
    public static string AddScript(string elementKey, string attribute, string containerPath, string keyword, int index)
    {
        if (_controller == null)
        {
            return "error";
        }

        var scripts = GetScripts(elementKey, attribute);

        // Attribute not yet set — create a new script container directly on the element
        if (scripts == null && string.IsNullOrEmpty(containerPath))
        {
            try
            {
                _controller.CreateNewEditableScripts(elementKey, attribute, keyword, true);
                return "ok";
            }
            catch (Exception ex)
            {
                return ex.Message;
            }
        }

        if (scripts == null)
        {
            return "error";
        }

        var container = ResolveContainer(scripts, containerPath, createIfMissing: true);
        if (container == null)
        {
            return "error";
        }

        try
        {
            container.AddNew(keyword, elementKey, index < 0 ? null : index);
            return "ok";
        }
        catch (Exception ex)
        {
            return ex.Message;
        }
    }

    [JSExport]
    public static string DeleteScript(string elementKey, string attribute, string containerPath, int scriptIndex)
    {
        if (_controller == null)
        {
            return "error";
        }

        var scripts = GetScripts(elementKey, attribute);
        if (scripts == null)
        {
            return "error";
        }

        var container = ResolveContainer(scripts, containerPath);
        if (container == null || scriptIndex < 0 || scriptIndex >= container.Count)
        {
            return "error";
        }

        container.Remove([scriptIndex]);
        return "ok";
    }

    [JSExport]
    public static string MoveScript(string elementKey, string attribute, string containerPath, int index1, int index2)
    {
        if (_controller == null)
        {
            return "error";
        }

        var scripts = GetScripts(elementKey, attribute);
        if (scripts == null)
        {
            return "error";
        }

        var container = ResolveContainer(scripts, containerPath);
        if (container == null)
        {
            return "error";
        }

        if (index1 < 0 || index1 >= container.Count || index2 < 0 || index2 >= container.Count)
        {
            return "error";
        }

        _controller.StartTransaction("Move script");
        try
        {
            container.Swap(index1, index2);
            return "ok";
        }
        finally
        {
            _controller.EndTransaction();
        }
    }

    // Moves the contiguous run of `count` scripts starting at `start` up (delta -1) or down
    // (delta 1) by one place, as a single undo step: the script just outside the run swaps
    // its way to the other end of it.
    [JSExport]
    public static string MoveScriptRange(string elementKey, string attribute, string containerPath, int start, int count, int delta)
    {
        if (_controller == null)
        {
            return "error";
        }

        var scripts = GetScripts(elementKey, attribute);
        if (scripts == null)
        {
            return "error";
        }

        var container = ResolveContainer(scripts, containerPath);
        if (container == null)
        {
            return "error";
        }

        var end = start + count - 1;
        if (count < 1 || (delta != -1 && delta != 1) || start + Math.Min(delta, 0) < 0 || end + Math.Max(delta, 0) >= container.Count)
        {
            return "error";
        }

        _controller.StartTransaction("Move scripts");
        try
        {
            if (delta < 0)
            {
                for (var i = start; i <= end; i++)
                {
                    container.Swap(i - 1, i);
                }
            }
            else
            {
                for (var i = end; i >= start; i--)
                {
                    container.Swap(i, i + 1);
                }
            }

            return "ok";
        }
        finally
        {
            _controller.EndTransaction();
        }
    }

    [JSExport]
    public static string AddElse(string elementKey, string attribute, string containerPath, int scriptIndex)
    {
        if (_controller == null)
        {
            return "error";
        }

        var scripts = GetScripts(elementKey, attribute);
        if (scripts == null)
        {
            return "error";
        }

        var container = ResolveContainer(scripts, containerPath);
        if (container == null || scriptIndex < 0 || scriptIndex >= container.Count)
        {
            return "error";
        }

        if (container[scriptIndex] is not EditableIfScript ifScript)
        {
            return "not an if script";
        }

        try
        {
            ifScript.AddElse();
            return "ok";
        }
        catch (Exception ex)
        {
            return ex.Message;
        }
    }

    [JSExport]
    public static string AddElseIf(string elementKey, string attribute, string containerPath, int scriptIndex)
    {
        if (_controller == null)
        {
            return "error";
        }

        var scripts = GetScripts(elementKey, attribute);
        if (scripts == null)
        {
            return "error";
        }

        var container = ResolveContainer(scripts, containerPath);
        if (container == null || scriptIndex < 0 || scriptIndex >= container.Count)
        {
            return "error";
        }

        if (container[scriptIndex] is not EditableIfScript ifScript)
        {
            return "not an if script";
        }

        try
        {
            ifScript.AddElseIf();
            return "ok";
        }
        catch (Exception ex)
        {
            return ex.Message;
        }
    }

    [JSExport]
    public static string RemoveElse(string elementKey, string attribute, string containerPath, int scriptIndex)
    {
        if (_controller == null)
        {
            return "error";
        }

        var scripts = GetScripts(elementKey, attribute);
        if (scripts == null)
        {
            return "error";
        }

        var container = ResolveContainer(scripts, containerPath);
        if (container == null || scriptIndex < 0 || scriptIndex >= container.Count)
        {
            return "error";
        }

        if (container[scriptIndex] is not EditableIfScript ifScript)
        {
            return "not an if script";
        }

        try
        {
            ifScript.RemoveElse();
            return "ok";
        }
        catch (Exception ex)
        {
            return ex.Message;
        }
    }

    [JSExport]
    public static string RemoveElseIf(string elementKey, string attribute, string containerPath, int scriptIndex,
        int elseIfIndex)
    {
        if (_controller == null)
        {
            return "error";
        }

        var scripts = GetScripts(elementKey, attribute);
        if (scripts == null)
        {
            return "error";
        }

        var container = ResolveContainer(scripts, containerPath);
        if (container == null || scriptIndex < 0 || scriptIndex >= container.Count)
        {
            return "error";
        }

        if (container[scriptIndex] is not EditableIfScript ifScript)
        {
            return "not an if script";
        }

        var elseIf = ifScript.ElseIfScripts.ElementAtOrDefault(elseIfIndex);
        if (elseIf == null)
        {
            return "error";
        }

        try
        {
            ifScript.RemoveElseIf(elseIf);
            return "ok";
        }
        catch (Exception ex)
        {
            return ex.Message;
        }
    }

    [JSExport]
    public static async Task<string> GetScriptCommandCategories()
    {
        if (_controller == null)
        {
            return "null";
        }

        var scriptData = _controller.GetScriptEditorData();
        var visibleEntries = new List<KeyValuePair<string, EditableScriptData>>();
        foreach (var kv in scriptData)
        {
            // "Call function" (appliesto "()") deliberately has an empty <create> string —
            // the function name and parameters aren't known until the user fills them in,
            // so EditableScripts.AddNewInternal special-cases an empty/null keyword to build
            // a blank FunctionCallScript instead of inserting literal text. Every other entry
            // has a real create string, so this is the one explicit exception to the filter.
            if (!string.IsNullOrEmpty(kv.Value.Category)
                && await kv.Value.IsVisible()
                && (!string.IsNullOrEmpty(kv.Value.CreateString) || kv.Key == "()"))
            {
                visibleEntries.Add(kv);
            }
        }
        var grouped = visibleEntries
            .GroupBy(kv => kv.Value.Category)
            .Select(g => new ScriptCategoryInfo(
                g.Key,
                // Non-advanced commands first (in declared order), then advanced ones
                // (also in declared order) — keeps a mixed category's everyday commands
                // together at the top instead of interleaved with advanced ones.
                g.OrderBy(kv => kv.Value.IsAdvanced).ThenBy(kv => kv.Value.Order)
                    .Select(kv => new ScriptCommandInfo(
                        kv.Key,
                        kv.Value.DisplayString ?? kv.Key,
                        kv.Value.AdderDisplayString ?? kv.Key,
                        kv.Value.CreateString!,
                        kv.Value.IsAdvanced,
                        kv.Value.CommonButton
                    )).ToList(),
                g.All(kv => kv.Value.IsAdvanced)
            ))
            .ToList();
        var data = new ScriptCommandCategoriesData(grouped);
        return JsonSerializer.Serialize(data, WasmEditorJsonContext.Default.ScriptCommandCategoriesData);
    }

    // Pickers list names alphabetically; element order is just creation order, which makes a
    // large game's list hard to scan.
    private static List<string> SortNames(IEnumerable<string> names) =>
        names.Order(StringComparer.InvariantCultureIgnoreCase).ToList();

    [JSExport]
    public static string GetObjectNames()
    {
        if (_controller == null)
        {
            return "[]";
        }

        var names = SortNames(_controller.GetObjectNames("object", false));
        return JsonSerializer.Serialize(names, WasmEditorJsonContext.Default.ListString);
    }

    [JSExport]
    public static string GetExitNames()
    {
        if (_controller == null)
        {
            return "[]";
        }

        var names = SortNames(_controller.GetObjectNames("exit", false));
        return JsonSerializer.Serialize(names, WasmEditorJsonContext.Default.ListString);
    }

    [JSExport]
    public static string GetTimerNames()
    {
        if (_controller == null)
        {
            return "[]";
        }

        var names = SortNames(_controller.GetTimerNames());
        return JsonSerializer.Serialize(names, WasmEditorJsonContext.Default.ListString);
    }

    [JSExport]
    public static string GetExpressionTemplates(string expressionType)
    {
        if (_controller == null)
        {
            return "[]";
        }

        var templates = _controller.GetExpressionEditorNames(expressionType)
            .Select(name => new ExpressionTemplate(name, _controller.GetNewExpression(name)))
            .ToList();
        return JsonSerializer.Serialize(templates, WasmEditorJsonContext.Default.ListExpressionTemplate);
    }

    [JSExport]
    public static string? GetExpressionTemplateData(string expression, string expressionType)
    {
        if (_controller == null || string.IsNullOrEmpty(expression))
        {
            return null;
        }

        var definition = _controller.GetExpressionEditorDefinition(expression, expressionType);
        if (definition == null)
        {
            return null;
        }

        IEditorData templateData;
        try
        {
            templateData = _controller.GetExpressionEditorData(expression, expressionType, null!);
        }
        catch
        {
            return null;
        }

        var controls = definition.Controls
            // A "label" control (e.g. RandomChance's "% of the time") has no <attribute> - it's
            // static caption text, not a value - but it still needs to reach the UI in sequence
            // with the value controls around it, so it can't be dropped by the attribute filter.
            .Where(ctrl => ctrl.Attribute != null || ctrl.ControlType == "label")
            .Select(ctrl =>
            {
                var simpleLabel = ctrl.GetString("simple");
                var simpleEditorTag = ctrl.GetString("simpleeditor");
                var simpleEditor = simpleEditorTag ?? (simpleLabel != null ? "textbox" : null);

                List<ControlOption>? options = null;
                if (simpleEditor is "dropdown" or "colour")
                {
                    var list = ctrl.GetListString("validvalues");
                    if (list != null)
                    {
                        options = list.Select(v => new ControlOption(v, v)).ToList();
                    }
                    else
                    {
                        var dict = ctrl.GetDictionary("validvalues");
                        if (dict != null)
                        {
                            options = dict.Select(kv => new ControlOption(kv.Key, kv.Value)).ToList();
                        }
                    }
                }

                string? paramValue = null;
                if (ctrl.Attribute != null)
                {
                    try
                    {
                        paramValue = (string?) templateData.GetAttribute(ctrl.Attribute);
                    }
                    catch
                    {
                        /* parameter not present in expression */
                    }
                }

                var isNumeric = simpleEditor is "number" or "numberdouble";
                var minimum = isNumeric ? GetNumericHint(ctrl, "minimum") : null;
                var maximum = isNumeric ? GetNumericHint(ctrl, "maximum") : null;
                var increment = isNumeric ? GetNumericHint(ctrl, "increment") : null;

                return new ExpressionTemplateControlData(
                    (ctrl.Attribute ?? ctrl.Id)!,
                    ctrl.ControlType!,
                    ctrl.Caption,
                    paramValue,
                    simpleEditor,
                    simpleLabel,
                    options,
                    minimum,
                    maximum,
                    increment,
                    ctrl.GetBool("breakbefore")
                );
            })
            .ToList();

        return JsonSerializer.Serialize(
            new ExpressionTemplateData(
                definition.Description!,
                definition.OriginalPattern!,
                controls
            ),
            WasmEditorJsonContext.Default.ExpressionTemplateData
        );
    }

    // ── Element creation / deletion ───────────────────────────────────────────

    [JSExport]
    public static string ValidateName(string name, string elementType)
    {
        if (_controller == null)
        {
            return "Not initialised";
        }

        // Templates don't get a name clash caught by CanAdd — a template's element key is
        // auto-generated (e.g. "template12"), so the clash it needs to check for (matching an
        // existing base template from the game file) is a different check. See #2255.
        var result = elementType == "template" ? _controller.CanAddTemplate(name) : _controller.CanAdd(name);
        return result.Valid ? "ok" : EditorController.GetValidationError(result, name);
    }

    [JSExport]
    public static string ValidateExpression(string expression)
    {
        if (_controller == null)
        {
            return "Not initialised";
        }

        var result = _controller.ValidateExpression(expression);
        return result.Valid ? "ok" : EditorController.GetValidationError(result, expression);
    }

    [JSExport]
    public static string GetUniqueName(string baseName)
    {
        if (_controller == null)
        {
            return baseName;
        }

        return _controller.GetUniqueElementName(baseName);
    }

    [JSExport]
    public static string CreateRoom(string name, string? parent)
    {
        if (_controller == null)
        {
            return "error:Not initialised";
        }

        var validation = _controller.CanAdd(name);
        if (!validation.Valid)
        {
            return $"error:{EditorController.GetValidationError(validation, name)}";
        }

        try
        {
            _controller.CreateNewRoom(name, string.IsNullOrEmpty(parent) ? null : parent, null);
            return name;
        }
        catch (Exception ex)
        {
            return $"error:{ex.Message}";
        }
    }

    [JSExport]
    public static string CreateObject(string name, string? parent)
    {
        if (_controller == null)
        {
            return "error:Not initialised";
        }

        var validation = _controller.CanAdd(name);
        if (!validation.Valid)
        {
            return $"error:{EditorController.GetValidationError(validation, name)}";
        }

        try
        {
            _controller.CreateNewObject(name, string.IsNullOrEmpty(parent) ? null : parent, null);
            return name;
        }
        catch (Exception ex)
        {
            return $"error:{ex.Message}";
        }
    }

    [JSExport]
    public static string CreatePage(string name, string? parent)
    {
        if (_controller == null)
        {
            return "error:Not initialised";
        }

        var validation = _controller.CanAdd(name);
        if (!validation.Valid)
        {
            return $"error:{EditorController.GetValidationError(validation, name)}";
        }

        try
        {
            _controller.CreateNewPage(name, string.IsNullOrEmpty(parent) ? null : parent, null);
            return name;
        }
        catch (Exception ex)
        {
            return $"error:{ex.Message}";
        }
    }

    // Object names inheriting the dialoguepage type, for controls with
    // <sourcetype>dialoguepage</sourcetype> (the TA page tab's options control).
    [JSExport]
    public static string GetPageNames()
    {
        if (_controller == null)
        {
            return "[]";
        }

        var names = SortNames(_controller.GetObjectNames("object", false)
            .Where(n => _controller.IsDialoguePage(n)));
        return JsonSerializer.Serialize(names, WasmEditorJsonContext.Default.ListString);
    }

    [JSExport]
    public static string CreateFunction(string name)
    {
        if (_controller == null)
        {
            return "error:Not initialised";
        }

        var validation = _controller.CanAdd(name);
        if (!validation.Valid)
        {
            return $"error:{EditorController.GetValidationError(validation, name)}";
        }

        try
        {
            _controller.CreateNewFunction(name);
            return name;
        }
        catch (Exception ex)
        {
            return $"error:{ex.Message}";
        }
    }

    [JSExport]
    public static string CreateTimer(string name)
    {
        if (_controller == null)
        {
            return "error:Not initialised";
        }

        var validation = _controller.CanAdd(name);
        if (!validation.Valid)
        {
            return $"error:{EditorController.GetValidationError(validation, name)}";
        }

        try
        {
            _controller.CreateNewTimer(name);
            return name;
        }
        catch (Exception ex)
        {
            return $"error:{ex.Message}";
        }
    }

    [JSExport]
    public static string CreateExit(string parent)
    {
        if (_controller == null)
        {
            return "error:Not initialised";
        }

        try
        {
            return _controller.CreateNewExit(parent);
        }
        catch (Exception ex)
        {
            return $"error:{ex.Message}";
        }
    }

    // Index-based opposite-direction lookup into the 12-entry compass list
    // (NW,N,NE,W,E,SW,S,SE,Up,Down,In,Out) — ported from v5's ExitsControl.xaml.cs so it stays
    // correct regardless of the localized caption text.
    private static readonly int[] OppositeDirs = [7, 6, 5, 4, 3, 2, 1, 0, 9, 8, 11, 10];

    private static IEditorControl? FindExitsControl(string roomKey)
    {
        if (_controller == null)
        {
            return null;
        }

        var editorName = _controller.GetElementEditorName(roomKey);
        if (editorName == null)
        {
            return null;
        }

        var def = _controller.GetEditorDefinition(editorName);
        return def.Tabs.Values.SelectMany(t => t.Controls)
            .FirstOrDefault(c => c.ControlType == "exits");
    }

    // Every room and exit in the game, for the editor's map (issue #2917): the input to
    // ui-v2/src/map/layout.ts, as EditorCore's MapData.
    [JSExport]
    public static string GetMapData() => _controller?.GetMapDataJson() ?? "null";

    [JSExport]
    public static string GetExitsData(string roomKey)
    {
        var empty = new ExitsData([], [], []);
        if (_controller == null)
        {
            return JsonSerializer.Serialize(empty, WasmEditorJsonContext.Default.ExitsData);
        }

        var exitsControl = FindExitsControl(roomKey);
        if (exitsControl == null)
        {
            return JsonSerializer.Serialize(empty, WasmEditorJsonContext.Default.ExitsData);
        }

        var directions = exitsControl.GetListString("compass")!.ToList();
        var types = exitsControl.GetDictionary("compasstypes")!;

        var compass = directions.Select((d, i) => new CompassDirectionInfo(
            d, types[d], directions[OppositeDirs[i]], types[directions[OppositeDirs[i]]],
            null, null, false)).ToList();

        var allExits = new List<ExitRowInfo>();
        foreach (var exitKey in _controller.GetObjectNames("exit", roomKey, true))
        {
            var data = _controller.GetEditorData(exitKey)!;
            var to = data.GetAttribute("to") as IEditableObjectReference;
            var alias = data.GetAttribute("alias") as string;
            var lookOnly = data.GetAttribute("lookonly") as bool? == true;
            allExits.Add(new ExitRowInfo(exitKey, alias, to?.Reference, lookOnly));

            var dirIndex = alias != null ? directions.IndexOf(alias) : -1;
            if (dirIndex >= 0)
            {
                compass[dirIndex] = compass[dirIndex] with
                {
                    ExitKey = exitKey, To = to?.Reference, LookOnly = lookOnly
                };
            }
        }

        var objects = _controller.GetObjectNames("object")
            .Where(n => n != roomKey && _controller.IsRoom(n))
            .OrderBy(n => n, StringComparer.CurrentCultureIgnoreCase)
            .Select(n => new ControlOption(n, n)).ToList();

        var result = new ExitsData(compass, allExits, objects);
        return JsonSerializer.Serialize(result, WasmEditorJsonContext.Default.ExitsData);
    }

    [JSExport]
    public static string CreateExitInDirection(string roomKey, string direction, string to, bool createInverse)
    {
        if (_controller == null)
        {
            return "error:Not initialised";
        }

        var exitsControl = FindExitsControl(roomKey);
        if (exitsControl == null)
        {
            return "error:No exits control found";
        }

        var directions = exitsControl.GetListString("compass")!.ToList();
        var types = exitsControl.GetDictionary("compasstypes")!;
        var dirIndex = directions.IndexOf(direction);
        if (dirIndex < 0)
        {
            return "error:Unknown direction";
        }

        var type = types[direction];

        try
        {
            if (!createInverse)
            {
                return _controller.CreateNewExit(roomKey, to, direction, type, false);
            }

            var inverseDirection = directions[OppositeDirs[dirIndex]];
            var inverseType = types[inverseDirection];

            var inverseAlreadyExists = _controller.GetObjectNames("exit", to, true).Any(exitKey =>
            {
                var data = _controller.GetEditorData(exitKey)!;
                var lookOnly = data.GetAttribute("lookonly") as bool? == true;
                return !lookOnly && data.GetAttribute("alias") as string == inverseDirection;
            });

            if (inverseAlreadyExists)
            {
                var newExit = _controller.CreateNewExit(roomKey, to, direction, type, false);
                return $"warning:An exit already exists in that direction from the destination room|{newExit}";
            }

            return _controller.CreateNewExit(roomKey, to, direction, inverseDirection, type, inverseType);
        }
        catch (Exception ex)
        {
            return $"error:{ex.Message}";
        }
    }

    // Like CreateExitInDirection, but to a room it makes there and then, beside this one, as one
    // Undo. Returns the new exit's key, or "error:{message}" (a name that's taken, say).
    [JSExport]
    public static string CreateExitToNewRoom(string roomKey, string direction, string newRoomName, bool createInverse)
    {
        if (_controller == null)
        {
            return "error:Not initialised";
        }

        var nameCheck = _controller.CanAdd(newRoomName);
        if (!nameCheck.Valid)
        {
            return $"error:{EditorController.GetValidationError(nameCheck, newRoomName)}";
        }

        var exitsControl = FindExitsControl(roomKey);
        if (exitsControl == null)
        {
            return "error:No exits control found";
        }

        var directions = exitsControl.GetListString("compass")!.ToList();
        var types = exitsControl.GetDictionary("compasstypes")!;
        var dirIndex = directions.IndexOf(direction);
        if (dirIndex < 0)
        {
            return "error:Unknown direction";
        }

        var inverseDirection = createInverse ? directions[OppositeDirs[dirIndex]] : null;
        try
        {
            return _controller.CreateRoomWithExit(roomKey, newRoomName, direction, types[direction],
                inverseDirection, inverseDirection != null ? types[inverseDirection] : null);
        }
        catch (Exception ex)
        {
            return $"error:{ex.Message}";
        }
    }

    [JSExport]
    public static string CreateLookExitInDirection(string roomKey, string direction)
    {
        if (_controller == null)
        {
            return "error:Not initialised";
        }

        var exitsControl = FindExitsControl(roomKey);
        if (exitsControl == null)
        {
            return "error:No exits control found";
        }

        var types = exitsControl.GetDictionary("compasstypes")!;
        if (!types.TryGetValue(direction, out var type))
        {
            return "error:Unknown direction";
        }

        try
        {
            return _controller.CreateNewExit(roomKey, null, direction, type, true);
        }
        catch (Exception ex)
        {
            return $"error:{ex.Message}";
        }
    }

    [JSExport]
    public static string CreateTurnScript(string parent)
    {
        if (_controller == null)
        {
            return "error:Not initialised";
        }

        try
        {
            return _controller.CreateNewTurnScript(parent);
        }
        catch (Exception ex)
        {
            return $"error:{ex.Message}";
        }
    }

    [JSExport]
    public static string CreateCommand(string? parent)
    {
        if (_controller == null)
        {
            return "error:Not initialised";
        }

        try
        {
            return _controller.CreateNewCommand(string.IsNullOrEmpty(parent) ? null : parent);
        }
        catch (Exception ex)
        {
            return $"error:{ex.Message}";
        }
    }

    [JSExport]
    public static string CreateVerb(string? parent)
    {
        if (_controller == null)
        {
            return "error:Not initialised";
        }

        try
        {
            return _controller.CreateNewVerb(string.IsNullOrEmpty(parent) ? null : parent, true);
        }
        catch (Exception ex)
        {
            return $"error:{ex.Message}";
        }
    }

    [JSExport]
    public static string CreateWalkthrough(string name, string? parent)
    {
        if (_controller == null)
        {
            return "error:Not initialised";
        }

        var validation = _controller.CanAdd(name);
        if (!validation.Valid)
        {
            return $"error:{EditorController.GetValidationError(validation, name)}";
        }

        try
        {
            _controller.CreateNewWalkthrough(name, string.IsNullOrEmpty(parent) ? null : parent);
            return name;
        }
        catch (Exception ex)
        {
            return $"error:{ex.Message}";
        }
    }

    // The editor Preview's Save as walkthrough: a new walkthrough (a sub-walkthrough of parent, when
    // the Preview started by playing that) with the Preview's steps and, unless seed is -1, its
    // random seed. Returns the walkthrough's name, or error:<why>.
    [JSExport]
    public static string CreateWalkthroughWithSteps(string name, string? parent, string stepsJson, int seed)
    {
        if (_controller == null)
        {
            return "error:Not initialised";
        }

        var validation = _controller.CanAdd(name);
        if (!validation.Valid)
        {
            return $"error:{EditorController.GetValidationError(validation, name)}";
        }

        try
        {
            var steps = JsonSerializer.Deserialize(stepsJson, WasmEditorJsonContext.Default.ListString) ?? [];
            _controller.CreateNewWalkthrough(name, string.IsNullOrEmpty(parent) ? null : parent, steps,
                seed < 0 ? null : seed);
            return name;
        }
        catch (Exception ex)
        {
            return $"error:{ex.Message}";
        }
    }

    // Appends steps captured by WasmPlayer's walkthrough recorder (see wasm-player.js's
    // recordWalkthroughName/recordedSteps) onto an existing walkthrough element — the same
    // append-not-replace behaviour as EditorController.RecordWalkthrough, which this just exposes
    // across the JS boundary.
    [JSExport]
    public static string RecordWalkthroughSteps(string name, string stepsJson)
    {
        if (_controller == null)
        {
            return "error:Not initialised";
        }

        try
        {
            var steps = JsonSerializer.Deserialize(stepsJson, WasmEditorJsonContext.Default.ListString);
            _controller.RecordWalkthrough(name, steps ?? []);
            return "ok";
        }
        catch (Exception ex)
        {
            return $"error:{ex.Message}";
        }
    }

    // Branch from here on a walkthrough's step (0-based, among its own steps): see
    // EditorController.BranchWalkthrough. Returns the new, empty branch's name.
    [JSExport]
    public static string BranchWalkthrough(string name, int step)
    {
        if (_controller == null)
        {
            return "error:Not initialised";
        }

        try
        {
            return _controller.BranchWalkthrough(name, step).Branch;
        }
        catch (Exception ex)
        {
            return $"error:{ex.Message}";
        }
    }

    // Keeps a walkthrough run's output, a JSON array of entries, as the walkthrough's recorded
    // output (EditorController.SetWalkthroughOutput): the walkthrough's Accept after its Play.
    [JSExport]
    public static string SetWalkthroughOutput(string name, string entriesJson)
    {
        if (_controller == null)
        {
            return "error:Not initialised";
        }

        try
        {
            var entries = JsonSerializer.Deserialize(entriesJson, WasmEditorJsonContext.Default.ListString);
            _controller.SetWalkthroughOutput(name, entries ?? []);
            return "ok";
        }
        catch (Exception ex)
        {
            return $"error:{ex.Message}";
        }
    }

    [JSExport]
    public static string CreateTemplate(string name)
    {
        if (_controller == null)
        {
            return "error:Not initialised";
        }

        var validation = _controller.CanAddTemplate(name);
        if (!validation.Valid)
        {
            return $"error:{EditorController.GetValidationError(validation, name)}";
        }

        try
        {
            return _controller.CreateNewTemplate(name);
        }
        catch (Exception ex)
        {
            return $"error:{ex.Message}";
        }
    }

    [JSExport]
    public static string CreateDynamicTemplate(string name)
    {
        if (_controller == null)
        {
            return "error:Not initialised";
        }

        var validation = _controller.CanAdd(name);
        if (!validation.Valid)
        {
            return $"error:{EditorController.GetValidationError(validation, name)}";
        }

        try
        {
            _controller.CreateNewDynamicTemplate(name);
            return name;
        }
        catch (Exception ex)
        {
            return $"error:{ex.Message}";
        }
    }

    [JSExport]
    public static string CreateObjectType(string name)
    {
        if (_controller == null)
        {
            return "error:Not initialised";
        }

        var validation = _controller.CanAdd(name);
        if (!validation.Valid)
        {
            return $"error:{EditorController.GetValidationError(validation, name)}";
        }

        try
        {
            _controller.CreateNewType(name);
            return name;
        }
        catch (Exception ex)
        {
            return $"error:{ex.Message}";
        }
    }

    // content is the library file the author uploaded, or empty if the host doesn't have it: the
    // engine can't read an upload itself until the next reload stages it (AddAdjacentFile), and the
    // controller needs it now to tell whether this is a language library.
    [JSExport]
    public static string CreateIncludedLibrary(string filename, byte[] content)
    {
        if (_controller == null)
        {
            return "error:Not initialised";
        }

        try
        {
            return _controller.CreateNewIncludedLibrary(filename, content.Length > 0 ? content : null);
        }
        catch (Exception ex)
        {
            return $"error:{ex.Message}";
        }
    }

    [JSExport]
    public static string CreateJavascript(string src)
    {
        if (_controller == null)
        {
            return "error:Not initialised";
        }

        try
        {
            return _controller.CreateNewJavascript(src);
        }
        catch (Exception ex)
        {
            return $"error:{ex.Message}";
        }
    }

    [JSExport]
    public static void DeleteElement(string key)
    {
        if (_controller == null || !_controller.CanDelete(key))
        {
            return;
        }

        _controller.DeleteElement(key, true);
    }

    // Wraps every deletion in a single transaction (mirrors v5's ExitsControl.xaml.cs
    // toolbar_DeleteClicked) so one Undo reverts all of them together — calling DeleteElement()
    // once per key instead would open/close its own transaction each time, so Undo would only
    // restore the last one.
    [JSExport]
    public static void DeleteElements(string keysJson)
    {
        if (_controller == null)
        {
            return;
        }

        var keys = JsonSerializer.Deserialize(keysJson, WasmEditorJsonContext.Default.ListString);
        if (keys == null || keys.Count == 0)
        {
            return;
        }

        _controller.StartTransaction($"Delete {keys.Count} elements");
        foreach (var key in keys)
        {
            if (_controller.CanDelete(key))
            {
                _controller.DeleteElement(key, false);
            }
        }
        _controller.EndTransaction();
    }

    [JSExport]
    public static string SwapElements(string key1, string key2)
    {
        if (_controller == null)
        {
            return "error";
        }

        // Capture positions before SwapElements fires tree events (Remove+AddToEnd) that would scramble the list.
        var i1 = TreeNodes.FindIndex(n => n.Key == key1);
        var i2 = TreeNodes.FindIndex(n => n.Key == key2);
        _suppressTreeEvents = true;
        try
        {
            _controller.SwapElements(key1, key2);
        }
        finally
        {
            _suppressTreeEvents = false;
        }

        if (i1 >= 0 && i2 >= 0)
        {
            (TreeNodes[i1], TreeNodes[i2]) = (TreeNodes[i2], TreeNodes[i1]);
        }

        return "ok";
    }

    // ── Move / cut / copy / paste ───────────────────────────────────────────

    [JSExport]
    public static bool CanMoveElement(string elementKey)
    {
        return _controller?.CanMoveElement(elementKey) ?? false;
    }

    [JSExport]
    public static string GetMovePossibleParents(string elementKey)
    {
        var parents = _controller?.GetMovePossibleParents(elementKey)?.ToList() ?? [];
        return JsonSerializer.Serialize(parents, WasmEditorJsonContext.Default.ListString);
    }

    [JSExport]
    public static string MoveElement(string elementKey, string newParentKey)
    {
        if (_controller == null || !_controller.CanMoveElement(elementKey, newParentKey))
        {
            return "error";
        }

        _controller.MoveElement(elementKey, newParentKey);
        return "ok";
    }

    [JSExport]
    public static string GetFunctionFolders()
    {
        var folders = _controller?.GetFunctionFolders().ToList() ?? [];
        return JsonSerializer.Serialize(folders, WasmEditorJsonContext.Default.ListString);
    }

    [JSExport]
    public static string SetFunctionFolder(string elementKey, string? folder)
    {
        if (_controller == null)
        {
            return "error";
        }

        _controller.SetFunctionFolder(elementKey, folder);
        // A full rebuild, not just an incremental refresh: SetFunctionFolder can reposition
        // several functions at once (see its own comment), and the AddedNode/RemovedNode pair
        // EditorController fires per repositioned element only ever *appends* to this class's
        // TreeNodes cache when the key isn't already present (see OnAddedNode) - correct only
        // when every repositioned element ends up trailing all its untouched siblings, which
        // isn't guaranteed in general (e.g. inserting into the middle of an existing folder that
        // has more functions after it). SwapElements avoids this the other way, by suppressing
        // the natural events and patching its own two known slots directly; a full rebuild here
        // is simpler to get right for an operation that can touch an arbitrary-sized slice, and
        // is still cheap since it's one pass over the (now name-only) element list rather than
        // the many redundant per-element writes the old implementation made.
        _controller.UpdateTree();
        return "ok";
    }

    [JSExport]
    public static bool CanMoveFunctionUp(string elementKey)
    {
        return _controller?.CanMoveFunctionUp(elementKey) ?? false;
    }

    [JSExport]
    public static bool CanMoveFunctionDown(string elementKey)
    {
        return _controller?.CanMoveFunctionDown(elementKey) ?? false;
    }

    [JSExport]
    public static bool CanMoveFunctionFolderUp(string folder)
    {
        return _controller?.CanMoveFunctionFolderUp(folder) ?? false;
    }

    [JSExport]
    public static bool CanMoveFunctionFolderDown(string folder)
    {
        return _controller?.CanMoveFunctionFolderDown(folder) ?? false;
    }

    [JSExport]
    public static string MoveFunctionFolderUp(string folder)
    {
        if (_controller == null)
        {
            return "error";
        }

        _controller.MoveFunctionFolderUp(folder);
        // Full rebuild, not an incremental patch - same reasoning as SetFunctionFolder's wrapper
        // above: this can reposition an arbitrary-sized slice of functions at once.
        _controller.UpdateTree();
        return "ok";
    }

    [JSExport]
    public static string MoveFunctionFolderDown(string folder)
    {
        if (_controller == null)
        {
            return "error";
        }

        _controller.MoveFunctionFolderDown(folder);
        _controller.UpdateTree();
        return "ok";
    }

    [JSExport]
    public static string GetPossibleNewObjectParentsForCurrentSelection(string elementKey)
    {
        var parents = _controller?.GetPossibleNewObjectParentsForCurrentSelection(elementKey)?.ToList() ?? [];
        return JsonSerializer.Serialize(parents, WasmEditorJsonContext.Default.ListString);
    }

    [JSExport]
    public static void CopyElements(string keysJson)
    {
        if (_controller == null)
        {
            return;
        }

        var keys = JsonSerializer.Deserialize(keysJson, WasmEditorJsonContext.Default.ListString);
        if (keys == null || keys.Count == 0)
        {
            return;
        }

        _controller.CopyElements(keys);
    }

    [JSExport]
    public static void CutElements(string keysJson)
    {
        if (_controller == null)
        {
            return;
        }

        var keys = JsonSerializer.Deserialize(keysJson, WasmEditorJsonContext.Default.ListString);
        if (keys == null || keys.Count == 0)
        {
            return;
        }

        _controller.CutElements(keys);
    }

    // Called after Undo/Redo so the tree can resync which rows are dimmed as "cut" - clipboard
    // state can change there via CutElements' undo action without a Cut/Paste call of its own.
    [JSExport]
    public static string GetCutElementKeys()
    {
        var keys = _controller?.GetCutElementKeys().ToList() ?? [];
        return JsonSerializer.Serialize(keys, WasmEditorJsonContext.Default.ListString);
    }

    [JSExport]
    public static bool CanPasteElements(string parentKey)
    {
        return _controller?.CanPaste(parentKey) ?? false;
    }

    [JSExport]
    public static string PasteElements(string parentKey)
    {
        if (_controller == null || !_controller.CanPaste(parentKey))
        {
            return "error";
        }

        return _controller.PasteElements(parentKey) ?? "error";
    }

    // ── Verbs editor API ─────────────────────────────────────────────────────

    private static IEditorControl? FindVerbsControl(string elementKey)
    {
        if (_controller == null)
        {
            return null;
        }

        var editorName = _controller.GetElementEditorName(elementKey);
        if (editorName == null)
        {
            return null;
        }

        var def = _controller.GetEditorDefinition(editorName);
        return def.Tabs.Values.SelectMany(t => t.Controls)
            .FirstOrDefault(c => c.ControlType == "verbs");
    }

    // Property name -> friendly display pattern (e.g. "lookin" -> "look in") for every verb
    // defined anywhere in the game (library verbs plus any custom ones already added to any
    // object) — used both to identify which of an object's attributes are verbs, and to build
    // the autocomplete list when adding a new one.
    [JSExport]
    public static string GetVerbAttributesInfo()
    {
        if (_controller == null)
        {
            return "[]";
        }

        var verbs = _controller.GetVerbProperties()
            .Select(kv => new VerbInfo(kv.Key, kv.Value))
            .ToList();

        return JsonSerializer.Serialize(verbs, WasmEditorJsonContext.Default.ListVerbInfo);
    }

    // The text processor toolbar's commands, for a richtext box that isn't an editor control
    // with its own TextProcessorCommands (e.g. a verb's "Print a message" on the Verbs tab).
    [JSExport]
    public static string GetTextProcessorCommandsJson()
    {
        if (_controller == null)
        {
            return "[]";
        }

        return JsonSerializer.Serialize(GetTextProcessorCommands() ?? [],
            WasmEditorJsonContext.Default.ListTextProcessorCommand);
    }

    // Feeds the expression-insert helper's Functions list — built-in engine functions plus the
    // game's own (non-library) Function elements, both with real parameter names.
    [JSExport]
    public static string GetExpressionFunctions()
    {
        if (_controller == null)
        {
            return "[]";
        }

        var functions = _controller.GetExpressionFunctions()
            .Select(f => new ExpressionFunctionData(f.Name, f.Parameters.ToList(), f.IsUserDefined, f.IsLibrary))
            .ToList();

        return JsonSerializer.Serialize(functions, WasmEditorJsonContext.Default.ListExpressionFunctionData);
    }

    // Feeds the code view's attribute-name autocomplete: every attribute name ever set on any
    // object in the game (the values GetAttribute/HasAttribute/set/etc. take as their attribute
    // argument), so authors get suggestions for attributes defined on other objects, not just
    // ones already typed in the file open in the editor.
    [JSExport]
    public static string GetAttributeNames()
    {
        if (_controller == null)
        {
            return "[]";
        }

        var names = _controller.GetPropertyNames().ToList();
        return JsonSerializer.Serialize(names, WasmEditorJsonContext.Default.ListString);
    }

    [JSExport]
    public static string AddVerb(string elementKey, string verbPattern)
    {
        if (_controller == null)
        {
            return "error:Not initialised";
        }

        verbPattern = verbPattern.Trim().ToLowerInvariant();
        if (verbPattern.Length == 0)
        {
            return "error:Enter a verb";
        }

        var data = _controller.GetEditorData(elementKey);
        if (data == null)
        {
            return "error:No data";
        }

        var verbsControl = FindVerbsControl(elementKey);
        var verbAttribute = _controller.GetVerbAttributeForPattern(verbPattern);
        var isExistingVerb = _controller.IsVerbAttribute(verbAttribute);

        if (!isExistingVerb)
        {
            var canAdd = _controller.CanAddVerb(verbPattern);
            if (!canAdd.CanAdd)
            {
                var message = $"Verb would clash with the '{canAdd.ClashingCommandDisplay}' command";
                var clashMessages = verbsControl?.GetDictionary("clashmessages");
                if (clashMessages != null && canAdd.ClashingCommand != null &&
                    clashMessages.TryGetValue(canAdd.ClashingCommand, out var extra))
                {
                    message += ". " + extra;
                }

                return $"error:{message}";
            }
        }

        if (data.GetAttribute(verbAttribute) != null)
        {
            return "error:This verb has already been added";
        }

        _controller.StartTransaction($"Add '{verbPattern}' verb");
        try
        {
            if (!isExistingVerb)
            {
                // A custom verb doesn't exist as a game-wide command yet, so create it (this is
                // what makes the pattern actually get parsed by the player at runtime) before
                // recording that this object handles it.
                var newVerbId = _controller.CreateNewVerb(null, false);
                var verbData = _controller.GetEditorData(newVerbId)!;
                verbData.SetAttribute("property", verbAttribute);
                if (verbData.GetAttribute("pattern") is IEditableCommandPattern pattern)
                {
                    pattern.Pattern = verbPattern;
                }

                var defaultExpressionTemplate = verbsControl?.GetString("defaultexpression");
                if (!string.IsNullOrEmpty(defaultExpressionTemplate))
                {
                    verbData.SetAttribute("defaultexpression",
                        defaultExpressionTemplate.Replace("#verb#", verbPattern));
                }
            }

            var result = data.SetAttribute(verbAttribute, string.Empty);
            if (!result.Valid)
            {
                return $"error:{result.Message}";
            }

            return $"ok:{verbAttribute}";
        }
        finally
        {
            _controller.EndTransaction();
        }
    }

    // ── Attributes editor API ──────────────────────────────────────────────────

    [JSExport]
    public static string? GetFullAttributeData(string elementKey)
    {
        if (_controller == null)
        {
            return null;
        }

        // The Stylesheet node edits one of the game's attributes, not all of them
        var data = elementKey == EditorController.StylesheetNode ? null : _controller.GetEditorData(elementKey);
        if (data is not IEditorDataExtendedAttributeInfo extended)
        {
            return null;
        }

        var attributes = extended.GetAttributeData().Select(attr =>
        {
            var val = data.GetAttribute(attr.AttributeName);
            return new AttributeDataItem(attr.AttributeName, SerializeAttributeValue(val), attr.IsInherited,
                attr.Source, attr.IsDefaultType, DetermineAttributeType(val));
        }).ToList();

        var inheritedTypes = extended.GetInheritedTypes()
            .Select(t =>
                new AttributeDataItem(t.AttributeName, t.AttributeName, t.IsInherited, t.Source, t.IsDefaultType,
                    "type"))
            .ToList();

        return JsonSerializer.Serialize(
            new FullAttributeData(attributes, inheritedTypes),
            WasmEditorJsonContext.Default.FullAttributeData);
    }

    // What would still be set, and still take effect in the game, if the feature checkbox
    // featureAttribute were turned off on elementKey - see EditorController.GetFeatureLeftovers.
    // An empty list means unticking it leaves nothing behind.
    [JSExport]
    public static string GetFeatureLeftovers(string elementKey, string featureAttribute)
    {
        if (_controller == null)
        {
            return "[]";
        }

        var result = _controller.GetFeatureLeftovers(elementKey, featureAttribute)
            .Select(l => new FeatureLeftoverInfo(l.ElementKey, [.. l.Labels]))
            .ToList();
        return JsonSerializer.Serialize(result, WasmEditorJsonContext.Default.ListFeatureLeftoverInfo);
    }

    // Unticks a feature checkbox, optionally removing everything still set for it, as one undo step.
    [JSExport]
    public static string TurnOffFeature(string elementKey, string featureAttribute, bool removeLeftovers)
    {
        if (_controller?.GetEditorData(elementKey) is not { } data)
        {
            return "error";
        }

        _controller.StartTransaction($"Turn off {featureAttribute}");
        try
        {
            if (removeLeftovers)
            {
                _controller.RemoveFeatureLeftovers(_controller.GetFeatureLeftovers(elementKey, featureAttribute));
            }

            data.SetAttribute(featureAttribute, false);
            return "ok";
        }
        catch (Exception ex)
        {
            return ex.Message;
        }
        finally
        {
            _controller.EndTransaction();
        }
    }

    // An "orderedlist" control's items (EditorCore's OrderedLists), in order, as [{"id", "shown"}]
    [JSExport]
    public static string GetOrderedList(string elementKey, string source) =>
        _controller?.GetEditorData(elementKey) is { } data && OrderedLists.Get(source) is { } list
            ? JsonSerializer.Serialize(list.Get(data).ToList(), WasmEditorJsonContext.Default.ListOrderedListItem)
            : "[]";

    // Keeps a new order for an "orderedlist" control's items, as one undo step
    [JSExport]
    public static string SetOrderedList(string elementKey, string source, string itemsJson)
    {
        if (_controller?.GetEditorData(elementKey) is not { } data || OrderedLists.Get(source) is not { } list)
        {
            return "error";
        }

        _controller.StartTransaction($"Reorder {source}");
        try
        {
            var items = JsonSerializer.Deserialize(itemsJson, WasmEditorJsonContext.Default.ListOrderedListItem) ?? [];
            list.Set(data, items);
            return "ok";
        }
        catch (Exception ex)
        {
            return $"error:{ex.Message}";
        }
        finally
        {
            _controller.EndTransaction();
        }
    }

    // Removes what elementKey alone still has set for a feature that's turned off, as one undo step.
    [JSExport]
    public static string RemoveFeatureLeftovers(string elementKey, string featureAttribute)
    {
        if (_controller == null)
        {
            return "error";
        }

        _controller.StartTransaction($"Remove {featureAttribute} settings");
        try
        {
            _controller.RemoveFeatureLeftovers(
                _controller.GetFeatureLeftovers(elementKey, featureAttribute, onlyThisElement: true));
            return "ok";
        }
        catch (Exception ex)
        {
            return ex.Message;
        }
        finally
        {
            _controller.EndTransaction();
        }
    }

    [JSExport]
    public static string RemoveAttribute(string elementKey, string attribute)
    {
        if (_controller == null)
        {
            return "error";
        }

        var data = _controller.GetEditorData(elementKey);
        if (data is not IEditorDataExtendedAttributeInfo extended)
        {
            return "error";
        }

        _controller.StartTransaction($"Remove {attribute}");
        try
        {
            extended.RemoveAttribute(attribute);
            return "ok";
        }
        catch (Exception ex)
        {
            return ex.Message;
        }
        finally
        {
            _controller.EndTransaction();
        }
    }

    [JSExport]
    public static string AddInheritedType(string elementKey, string typeName)
    {
        if (_controller == null)
        {
            return "error";
        }

        _controller.StartTransaction($"Add type {typeName}");
        try
        {
            var result = _controller.AddInheritedTypeToElement(elementKey, typeName, false);
            return result.Valid ? "ok" : result.Message.ToString();
        }
        catch (Exception ex)
        {
            return ex.Message;
        }
        finally
        {
            _controller.EndTransaction();
        }
    }

    [JSExport]
    public static string RemoveInheritedType(string elementKey, string typeName)
    {
        if (_controller == null)
        {
            return "error";
        }

        _controller.StartTransaction($"Remove type {typeName}");
        try
        {
            _controller.RemoveInheritedTypeFromElement(elementKey, typeName, false);
            return "ok";
        }
        catch (Exception ex)
        {
            return ex.Message;
        }
        finally
        {
            _controller.EndTransaction();
        }
    }

    [JSExport]
    public static string GetTypeNames()
    {
        if (_controller == null)
        {
            return "[]";
        }

        var names = _controller.GetAddableTypeNames().ToList();
        return JsonSerializer.Serialize(names, WasmEditorJsonContext.Default.ListString);
    }

    [JSExport]
    public static string ChangeAttributeType(string elementKey, string attribute, string newType)
    {
        if (_controller == null)
        {
            return "error";
        }

        var data = _controller.GetEditorData(elementKey);
        if (data == null)
        {
            return "error";
        }

        _controller.StartTransaction($"Change type of {attribute}");
        try
        {
            if (newType == "script")
            {
                _controller.CreateNewEditableScripts(elementKey, attribute, null!, false);
            }
            else if (newType == "scriptdictionary")
            {
                _controller.CreateNewEditableScriptDictionary(elementKey, attribute, null!, null!, false);
            }
            else if (newType == "object")
            {
                _controller.CreateNewEditableObjectReference(elementKey, attribute, false);
            }
            else
            {
                var newValue = newType switch
                {
                    "null" => null,
                    "string" => "",
                    "boolean" => false,
                    "int" => 0,
                    "double" => 0.0,
                    "simplepattern" => new EditorCommandPattern(""),
                    "stringlist" => new QuestList<string>(),
                    "stringdictionary" => (object) new QuestDictionary<string>(),
                    _ => null
                };
                if (newType != "null" && newValue == null)
                {
                    return $"Unsupported type: {newType}";
                }

                var result = data.SetAttribute(attribute, newValue!);
                if (!result.Valid)
                {
                    return result.Message.ToString();
                }
            }

            return "ok";
        }
        catch (Exception ex)
        {
            return ex.Message;
        }
        finally
        {
            _controller.EndTransaction();
        }
    }

    [JSExport]
    public static string SetPatternAttribute(string elementKey, string attribute, string pattern)
    {
        if (_controller == null)
        {
            return "error";
        }

        var data = _controller.GetEditorData(elementKey);
        if (data == null)
        {
            return "error";
        }

        _pendingRetitle = false;
        _controller.StartTransaction($"Set {attribute}");
        try
        {
            if (data.GetAttribute(attribute) is IEditableCommandPattern cmd)
            {
                cmd.Pattern = pattern;
            }
            else
            {
                data.SetAttribute(attribute, new EditorCommandPattern(pattern));
            }

            return _pendingRetitle ? "retitled" : "ok";
        }
        catch (Exception ex)
        {
            return ex.Message;
        }
        finally
        {
            _controller.EndTransaction();
        }
    }

    [JSExport]
    public static string AddDictionaryItem(string elementKey, string attribute, string key, string value)
    {
        if (_controller == null)
        {
            return "error";
        }

        var data = _controller.GetEditorData(elementKey);
        if (data == null)
        {
            return "error";
        }

        try
        {
            if (data.GetAttribute(attribute) is not IEditableDictionary<string> existing)
            {
                _controller.CreateNewEditableStringDictionary(elementKey, attribute, key, value, true);
            }
            else
            {
                // One transaction for the copy onto the element and the edit, so one Undo takes
                // back both (#3257). The dictionary's own Add joins it.
                // Checked first, so a rejected edit doesn't copy the dictionary onto the element
                var validation = existing.CanAdd(key);
                if (!validation.Valid)
                {
                    return validation.Message.ToString();
                }

                _controller.StartTransaction($"Add '{key}={value}'");
                try
                {
                    _controller.EnsureLocalDictionary(data, attribute, existing).Add(key, value);
                }
                finally
                {
                    _controller.EndTransaction();
                }
            }

            return "ok";
        }
        catch (Exception ex)
        {
            return ex.Message;
        }
    }

    [JSExport]
    public static string RemoveDictionaryItem(string elementKey, string attribute, string key)
    {
        if (_controller == null)
        {
            return "error";
        }

        var data = _controller.GetEditorData(elementKey);
        if (data == null)
        {
            return "error";
        }

        // Checked first, so a bad key doesn't copy the dictionary onto the element
        if (data.GetAttribute(attribute) is not IEditableDictionary<string> dict || !dict.Items.ContainsKey(key))
        {
            return "error";
        }

        // One transaction for the copy onto the element and the edit, so one Undo takes back both
        // (#3257)
        _controller.StartTransaction($"Remove '{key}'");
        try
        {
            dict = _controller.EnsureLocalDictionary(data, attribute, dict);
            dict.Remove(key);
            return "ok";
        }
        catch (Exception ex)
        {
            return ex.Message;
        }
        finally
        {
            _controller.EndTransaction();
        }
    }

    [JSExport]
    public static string UpdateDictionaryItem(string elementKey, string attribute, string key, string value)
    {
        if (_controller == null)
        {
            return "error";
        }

        var data = _controller.GetEditorData(elementKey);
        if (data == null)
        {
            return "error";
        }

        // Checked first, so a bad key doesn't copy the dictionary onto the element
        if (data.GetAttribute(attribute) is not IEditableDictionary<string> dict || !dict.Items.ContainsKey(key))
        {
            return "error";
        }

        // One transaction for the copy onto the element and the edit, so one Undo takes back both
        // (#3257)
        _controller.StartTransaction($"Update '{key}={value}'");
        try
        {
            dict = _controller.EnsureLocalDictionary(data, attribute, dict);
            dict.Update(key, value);
            return "ok";
        }
        catch (Exception ex)
        {
            return ex.Message;
        }
        finally
        {
            _controller.EndTransaction();
        }
    }

    // Moves a string dictionary item to newIndex. Order matters for a gamebook page's options,
    // which the player lists in the order they're stored.
    [JSExport]
    public static string MoveDictionaryItem(string elementKey, string attribute, string key, int newIndex)
    {
        if (_controller == null)
        {
            return "error";
        }

        var data = _controller.GetEditorData(elementKey);
        if (data == null)
        {
            return "error";
        }

        // Checked first, so a bad key, or a move to where it already is, doesn't copy the
        // dictionary onto the element
        if (data.GetAttribute(attribute) is not IEditableDictionary<string> dict || !dict.Items.ContainsKey(key)
            || newIndex < 0 || newIndex >= dict.Items.Count)
        {
            return "error";
        }

        if (dict.Items.Keys.ToList().IndexOf(key) == newIndex)
        {
            return "ok";
        }

        // One transaction for the copy onto the element and the edit, so one Undo takes back both
        // (#3257)
        _controller.StartTransaction($"Move '{key}'");
        try
        {
            dict = _controller.EnsureLocalDictionary(data, attribute, dict);
            dict.Move(key, newIndex);
            return "ok";
        }
        catch (Exception ex)
        {
            return ex.Message;
        }
        finally
        {
            _controller.EndTransaction();
        }
    }

    [JSExport]
    public static string MakeScriptEditable(string elementKey, string attribute)
    {
        if (_controller == null)
        {
            return "error";
        }

        var scripts = GetScripts(elementKey, attribute);
        if (scripts == null)
        {
            return "error";
        }

        _controller.StartTransaction($"Copy {attribute} script to {elementKey}");
        try
        {
            scripts.Clone(elementKey, attribute);
            return "ok";
        }
        catch (Exception ex)
        {
            return ex.Message;
        }
        finally
        {
            _controller.EndTransaction();
        }
    }

    [JSExport]
    public static string MakeScriptDictEditable(string elementKey, string attribute)
    {
        if (_controller == null)
        {
            return "error";
        }

        var data = _controller.GetEditorData(elementKey);
        if (data == null)
        {
            return "error";
        }

        if (data.GetAttribute(attribute) is not IEditableDictionary<IEditableScripts>)
        {
            return "error";
        }

        try
        {
            _controller.MakeScriptDictionaryEditable(elementKey, attribute);
            return "ok";
        }
        catch (Exception ex)
        {
            return ex.Message;
        }
    }

    [JSExport]
    public static string AddScriptDictionaryItem(string elementKey, string attribute, string key)
    {
        if (_controller == null)
        {
            return "error";
        }

        var data = _controller.GetEditorData(elementKey);
        if (data == null)
        {
            return "error";
        }

        try
        {
            if (data.GetAttribute(attribute) is not IEditableDictionary<IEditableScripts> existing)
            {
                var emptyScript = _controller.CreateNewEditableScripts(null!, null!, null!, false);
                _controller.CreateNewEditableScriptDictionary(elementKey, attribute, key, emptyScript, true);
            }
            else
            {
                var validation = existing.CanAdd(key);
                if (!validation.Valid)
                {
                    return validation.Message.ToString();
                }

                var emptyScript = _controller.CreateNewEditableScripts(null!, null!, null!, false);
                existing.Add(key, emptyScript);
            }

            return "ok";
        }
        catch (Exception ex)
        {
            return ex.Message;
        }
    }

    [JSExport]
    public static string RemoveScriptDictionaryItem(string elementKey, string attribute, string key)
    {
        if (_controller == null)
        {
            return "error";
        }

        var data = _controller.GetEditorData(elementKey);
        if (data == null)
        {
            return "error";
        }

        if (data.GetAttribute(attribute) is not IEditableDictionary<IEditableScripts> dict)
        {
            return "error";
        }

        try
        {
            dict.Remove(key);
            return "ok";
        }
        catch (Exception ex)
        {
            return ex.Message;
        }
    }

    [JSExport]
    public static string RenameScriptDictionaryItem(string elementKey, string attribute, string oldKey, string newKey)
    {
        if (_controller == null)
        {
            return "error";
        }

        var data = _controller.GetEditorData(elementKey);
        if (data == null)
        {
            return "error";
        }

        if (data.GetAttribute(attribute) is not IEditableDictionary<IEditableScripts> dict)
        {
            return "error";
        }

        if (oldKey == newKey)
        {
            return "ok";
        }

        try
        {
            var validation = dict.CanAdd(newKey);
            if (!validation.Valid)
            {
                return validation.Message.ToString();
            }

            dict.ChangeKey(oldKey, newKey);
            return "ok";
        }
        catch (Exception ex)
        {
            return ex.Message;
        }
    }

    // ── Private helpers ────────────────────────────────────────────────────────

    private static string? SerializeAttributeValue(object? val)
    {
        return val switch
        {
            null => null,
            bool b => b.ToString(),
            int i => i.ToString(),
            double d => d.ToString(CultureInfo.InvariantCulture),
            IEditableObjectReference objRef => objRef.Reference,
            IEditableList<string> list => JsonSerializer.Serialize(
                list.ItemsList.Select(i => new ListItemData(i.Key, i.Value)).ToList(),
                WasmEditorJsonContext.Default.ListListItemData),
            IEditableDictionary<string> dict => JsonSerializer.Serialize(
                dict.Items.Values.Select(i => new ListItemData(i.Key, i.Value)).ToList(),
                WasmEditorJsonContext.Default.ListListItemData),
            IEditableScripts scripts => scripts.DisplayString(-1, string.Empty),
            IEditableCommandPattern cmd => cmd.Pattern,
            IEditableDictionary<IEditableScripts> scriptDict => JsonSerializer.Serialize(
                scriptDict.Items.Values.Select(i => new ListItemData(i.Key, i.Value.DisplayString(-1, string.Empty)))
                    .ToList(),
                WasmEditorJsonContext.Default.ListListItemData),
            _ => val.ToString()
        };
    }

    private static string DetermineAttributeType(object? val)
    {
        return val switch
        {
            null => "null",
            bool => "boolean",
            int => "int",
            double => "double",
            IEditableObjectReference => "object",
            IEditableList<string> => "stringlist",
            IEditableDictionary<string> => "stringdictionary",
            IEditableScripts => "script",
            IEditableCommandPattern => "simplepattern",
            IEditableDictionary<IEditableScripts> => "scriptdictionary",
            _ => "string"
        };
    }

    private static IEditableScripts? GetScripts(string elementKey, string attribute)
    {
        if (_controller == null)
        {
            return null;
        }

        var data = _controller.GetEditorData(elementKey);
        if (data == null)
        {
            return null;
        }

        var bracketIdx = attribute.IndexOf('[');
        if (bracketIdx >= 0 && attribute.EndsWith(']'))
        {
            var attrName = attribute[..bracketIdx];
            var key = attribute[(bracketIdx + 1)..^1];
            if (data.GetAttribute(attrName) is not IEditableDictionary<IEditableScripts> dict || !dict.Items.TryGetValue(key, out var item))
            {
                return null;
            }

            return item.Value;
        }

        return data.GetAttribute(attribute) as IEditableScripts;
    }

    private static IEditableScripts? ResolveContainer(IEditableScripts root, string containerPath,
        bool createIfMissing = false)
    {
        if (string.IsNullOrEmpty(containerPath))
        {
            return root;
        }

        var parts = containerPath.Split('/');
        var current = root;
        var i = 0;

        while (i < parts.Length)
        {
            if (!int.TryParse(parts[i], out var scriptIndex))
            {
                return null;
            }

            i++;

            if (i >= parts.Length)
            {
                return null; // path ends at a script index, not a container
            }

            if (scriptIndex < 0 || scriptIndex >= current.Count)
            {
                return null;
            }

            var script = current[scriptIndex];
            var segment = parts[i];
            i++;

            if (script.Type == ScriptType.If)
            {
                var ifScript = (EditableIfScript) script;
                if (segment == "then")
                {
                    current = ifScript.ThenScript;
                }
                else if (segment == "else")
                {
                    if (ifScript.ElseScript == null)
                    {
                        return null;
                    }

                    current = ifScript.ElseScript;
                }
                else if (segment == "elseif")
                {
                    if (i >= parts.Length || !int.TryParse(parts[i], out var elseIfIndex))
                    {
                        return null;
                    }

                    i++;
                    var elseIf = ifScript.ElseIfScripts.ElementAtOrDefault(elseIfIndex);
                    if (elseIf == null)
                    {
                        return null;
                    }

                    current = elseIf.EditableScripts;
                }
                else
                {
                    return null;
                }
            }
            else
            {
                if (segment == "param")
                {
                    if (i >= parts.Length)
                    {
                        return null;
                    }

                    var paramAttr = parts[i++];
                    var scriptEditorData = _controller!.GetScriptEditorData(script);
                    var paramValue = scriptEditorData.GetAttribute(paramAttr);
                    if (paramValue is not IEditableScripts nestedScripts)
                    {
                        // A script command's own nested-script parameter (e.g. firsttime's
                        // "otherwise" branch) can be genuinely unset rather than an empty
                        // container - unlike an object's top-level script attribute, there's no
                        // separate "create the container" step surfaced in the UI, so the first
                        // add into it has to materialize the container itself.
                        if (!createIfMissing || paramValue != null)
                        {
                            return null;
                        }

                        var newScripts = _controller.CreateNewEditableScripts(null!, null!, null!, false);
                        scriptEditorData.SetAttribute(paramAttr, newScripts);
                        if (scriptEditorData.GetAttribute(paramAttr) is not IEditableScripts createdScripts)
                        {
                            return null;
                        }

                        nestedScripts = createdScripts;
                    }

                    current = nestedScripts;
                }
                else if (segment == "case")
                {
                    // "case" descends into one entry of a "scriptdictionary" parameter (e.g.
                    // switch's "cases") - unlike "param" this needs a second path part beyond
                    // the parameter name, since the parameter itself is keyed. The key is
                    // percent-encoded by the caller so arbitrary case-match expressions (which
                    // may contain "/" or other path-meaningful characters) can't corrupt the
                    // containerPath's own "/"-delimited segmentation.
                    if (i + 1 >= parts.Length)
                    {
                        return null;
                    }

                    var paramAttr = parts[i++];
                    var key = Uri.UnescapeDataString(parts[i++]);
                    var scriptEditorData = _controller!.GetScriptEditorData(script);
                    if (scriptEditorData.GetAttribute(paramAttr) is not IEditableDictionary<IEditableScripts> dict
                        || !dict.Items.TryGetValue(key, out var item))
                    {
                        return null;
                    }

                    current = item.Value;
                }
                else
                {
                    return null;
                }
            }
        }

        return current;
    }

    private static ScriptBlockData BuildScriptBlockData(IEditableScripts scripts)
    {
        return new ScriptBlockData(scripts.Scripts.Select(BuildScriptNodeData).ToList());
    }

    private static ScriptNodeData BuildScriptNodeData(IEditableScript script)
    {
        if (script.Type == ScriptType.If)
        {
            var ifScript = (EditableIfScript) script;
            var elseIfClauses = ifScript.ElseIfScripts
                .Select(ei =>
                    new ElseIfClauseData(ei.Id, ei.Expression, BuildScriptBlockData(ei.EditableScripts).Scripts))
                .ToList();

            return new ScriptNodeData(
                script.Id,
                "if",
                null,
                null,
                ifScript.IfExpression,
                BuildScriptBlockData(ifScript.ThenScript).Scripts,
                elseIfClauses,
                ifScript.ElseScript != null ? BuildScriptBlockData(ifScript.ElseScript).Scripts : null,
                "if"
            );
        }

        string? displayString = null;
        List<ScriptControlData>? controls = null;
        string? keyword = null;

        try
        {
            var def = _controller!.GetEditorDefinition(script);
            var editorData = _controller.GetScriptEditorData(script);
            displayString = script.DisplayString();
            keyword = def.AppliesTo;
            controls = def.Controls
                .Where(c => c.IsControlVisibleSync(editorData))
                .Select(c => BuildScriptControlData(c, editorData))
                .ToList();
        }
        catch
        {
            displayString = script.DisplayString();
            controls = [];
        }

        return new ScriptNodeData(
            script.Id,
            "normal",
            displayString,
            controls,
            null,
            null,
            null,
            null,
            keyword
        );
    }

    private static ScriptControlData BuildScriptControlData(IEditorControl ctrl, IEditorData editorData)
    {
        string? value = null;
        List<ScriptNodeData>? nestedScripts = null;
        List<CaseScriptData>? cases = null;

        if (ctrl.Attribute != null)
        {
            if (ctrl.ControlType == "script")
            {
                var attrValue = editorData.GetAttribute(ctrl.Attribute);
                if (attrValue is IEditableScripts nested)
                {
                    nestedScripts = BuildScriptBlockData(nested).Scripts;
                }
            }
            else if (ctrl.ControlType == "scriptdictionary")
            {
                var attrValue = editorData.GetAttribute(ctrl.Attribute);
                if (attrValue is IEditableDictionary<IEditableScripts> dict)
                {
                    value = SerializeAttributeValue(dict);
                    cases = dict.Items
                        .Select(kv => new CaseScriptData(kv.Key, BuildScriptBlockData(kv.Value.Value).Scripts))
                        .ToList();
                }
            }
            else
            {
                // SerializeAttributeValue (not a plain .ToString()) so a "list" control's
                // IEditableList<string> — e.g. Call function's parameter list — comes through
                // as the same [{key,value}] JSON shape ListEditor.svelte-style controls expect,
                // instead of the useless default object.ToString().
                value = SerializeAttributeValue(editorData.GetAttribute(ctrl.Attribute));
            }
        }

        var info = ScriptControlInfoCache.GetValue(ctrl, BuildScriptControlInfo);
        return new ScriptControlData(
            ctrl.ControlType!,
            ctrl.Caption,
            ctrl.Attribute,
            value,
            info.SimpleEditor,
            info.SimpleLabel,
            info.Source,
            info.Options,
            nestedScripts,
            info.ObjectType,
            info.IsFunctionPicker,
            info.IsFunctionParams,
            info.BreakBefore,
            info.UseTemplates,
            cases,
            info.Multiline,
            info.Expand,
            info.Freetext,
            info.Minimum,
            info.Maximum,
            info.Increment,
            info.Colour
        );
    }

    // What a script control's definition says about how to edit it, which doesn't change while a
    // game is open. Every edit reloads the whole script, so for a big nested script reading these
    // again for every control on every edit added up (#2747). Keyed by the control itself, which
    // EditorController keeps for as long as the game is open; a weak table, so a closed game's
    // controls aren't kept alive.
    private static readonly ConditionalWeakTable<IEditorControl, ScriptControlInfo> ScriptControlInfoCache = new();

    private sealed record ScriptControlInfo(
        string? SimpleEditor,
        string? SimpleLabel,
        string? Source,
        List<ControlOption>? Options,
        string? ObjectType,
        bool IsFunctionPicker,
        bool IsFunctionParams,
        bool BreakBefore,
        string? UseTemplates,
        bool Multiline,
        bool Expand,
        bool Freetext,
        double? Minimum,
        double? Maximum,
        double? Increment,
        string? Colour);

    private static ScriptControlInfo BuildScriptControlInfo(IEditorControl ctrl)
    {
        string? simpleEditor = null;
        List<ControlOption>? options = null;
        string? simpleLabel = null;
        string? source = null;
        string? objectType = null;
        // Read for every control type, not just "expression" — e.g. Call function's plain
        // "textbox" attribute-0 control uses <functionpicker/> to ask the frontend for a
        // dropdown of the game's user-defined functions instead of a free-text box. A
        // dedicated tag rather than reusing <objecttype>, which elsewhere always means one
        // of Quest's real object types (dispatched through WorldModel.GetObjectTypeForTypeString)
        // — functions are ElementType.Function, not ElementType.Object, so that machinery
        // doesn't apply to them and overloading the tag would be misleading.
        var isFunctionPicker = ctrl.GetBool("functionpicker");
        // Marks Call function's "list" parameter control (as opposed to e.g. rundelegate's,
        // whose delegate name is a runtime expression so its arity can't be known ahead of
        // time) so the frontend can relabel each box with the selected function's real
        // parameter name and auto-size the box count to match its arity, instead of the
        // generic +/- item list.
        var isFunctionParams = ctrl.GetBool("functionparams");
        var breakBefore = ctrl.GetBool("breakbefore");
        var multiline = ctrl.GetBool("multiline");
        var expand = ctrl.Expand;
        var freetext = ctrl.GetBool("freetext");
        var colour = ctrl.GetString("colour");

        string? useTemplates = null;

        if (ctrl.ControlType == "expression")
        {
            simpleLabel = ctrl.GetString("simple");
            var simpleEditorTag = ctrl.GetString("simpleeditor");
            // If <simpleeditor> is absent but <simple> is set, default simple editor is a textbox
            simpleEditor = simpleEditorTag ?? (simpleLabel != null ? "textbox" : null);
            source = ctrl.GetString("source");
            objectType = ctrl.GetString("objecttype");
            useTemplates = ctrl.GetString("usetemplates");

            if (simpleEditor is "dropdown" or "colour")
            {
                var list = ctrl.GetListString("validvalues");
                if (list != null)
                {
                    options = list.Select(v => new ControlOption(v, v)).ToList();
                }
                else
                {
                    var dict = ctrl.GetDictionary("validvalues");
                    if (dict != null)
                    {
                        options = dict.Select(kv => new ControlOption(kv.Key, kv.Value)).ToList();
                    }
                }
            }
        }
        else if (ctrl.ControlType == "dropdown")
        {
            var list = ctrl.GetListString("validvalues");
            if (list != null)
            {
                options = list.Select(v => new ControlOption(v, v)).ToList();
            }
            else
            {
                var dict = ctrl.GetDictionary("validvalues");
                if (dict != null)
                {
                    options = dict.Select(kv => new ControlOption(kv.Key, kv.Value)).ToList();
                }
            }
        }

        var isNumericSimpleEditor = simpleEditor is "number" or "numberdouble";
        var minimum = isNumericSimpleEditor ? GetNumericHint(ctrl, "minimum") : null;
        var maximum = isNumericSimpleEditor ? GetNumericHint(ctrl, "maximum") : null;
        var increment = isNumericSimpleEditor ? GetNumericHint(ctrl, "increment") : null;

        return new ScriptControlInfo(
            simpleEditor,
            simpleLabel,
            source,
            options,
            objectType,
            isFunctionPicker,
            isFunctionParams,
            breakBefore,
            useTemplates,
            multiline,
            expand,
            freetext,
            minimum,
            maximum,
            increment,
            colour
        );
    }

    private static void OnAddedNode(object? sender, EditorController.AddedNodeEventArgs e)
    {
        if (_suppressTreeEvents)
        {
            return;
        }

        // Authoritative — mirrors exactly what DeleteElement/DeleteElements will actually allow
        // (see EditorController.CanDelete/CanCopy), rather than the UI guessing from node type/text.
        var node = new TreeNodeData(e.Key, e.Text, e.Parent, e.NodeType,
            e.IsLibraryNode, _controller!.CanDelete(e.Key), _controller.CanCopy(e.Key), e.Filename, e.Folder);
        if (_isRebuilding)
        {
            // ClearTree already emptied the list; all keys are unique in a fresh rebuild.
            TreeNodes.Add(node);
        }
        else
        {
            // Outside a full rebuild, AddedNode can fire for an existing key
            // (e.g. field-update paths re-fire for nodes that move between parents).
            var idx = TreeNodes.FindIndex(n => n.Key == e.Key);
            if (idx >= 0)
            {
                TreeNodes[idx] = node;
            }
            else
            {
                TreeNodes.Add(node);
            }
        }
    }

    private static List<TextProcessorCommand>? GetTextProcessorCommands()
    {
        try
        {
            if (_controller!.GetElementDataAttribute("_RichTextControl_TextProcessorCommands", "data") is not IEnumerable data)
            {
                return null;
            }

            var commands = new List<TextProcessorCommand>();
            foreach (IDictionary<string, string?> commandData in data)
            {
                commandData.TryGetValue("command", out var command);
                commandData.TryGetValue("info", out var info);
                commandData.TryGetValue("insertbefore", out var insertBefore);
                commandData.TryGetValue("insertafter", out var insertAfter);
                if (command != null)
                {
                    commands.Add(new TextProcessorCommand(command, info ?? "", insertBefore ?? "", insertAfter ?? ""));
                }
            }

            return commands.Count > 0 ? commands : null;
        }
        catch
        {
            return null;
        }
    }

    private static ControlInfo ToControlInfo(IEditorControl ctrl, string key)
    {
        List<ControlOption>? options = null;
        var attribute = ctrl.Attribute;
        var freetext = false;

        // A "colour" control (ColourInput.svelte) offers its <validvalues> - the CSS colour names - the
        // same way, as suggestions alongside its swatch and native picker; free text is implied.
        // An "orderedlist" control (OrderedList.svelte) captions its items in its <validvalues>.
        if (ctrl.ControlType is "dropdown" or "colour" or "orderedlist")
        {
            freetext = ctrl.GetBool("freetext");
            var list = ctrl.GetListString("validvalues");
            if (list != null)
            {
                options = list.Select(v => new ControlOption(v, v)).ToList();
            }
            else
            {
                var dict = ctrl.GetDictionary("validvalues");
                if (dict != null)
                {
                    options = dict.Select(kv => new ControlOption(kv.Key, kv.Value)).ToList();
                }
                else
                {
                    var fonts = ctrl.GetString("source") switch
                    {
                        "basefonts" => _controller!.AvailableBaseFonts(),
                        "webfonts" => _controller!.AvailableWebFonts(),
                        _ => null
                    };
                    if (fonts != null)
                    {
                        options = fonts.Select(f => new ControlOption(f, f)).ToList();
                    }
                }
            }
        }
        else if (ctrl.ControlType == "dropdowntypes")
        {
            var dict = ctrl.GetDictionary("types");
            if (dict != null)
            {
                var offered = _controller!.GetOfferedDropdownTypes(key, ctrl);
                options = dict.Where(kv => offered.Contains(kv.Key)).Select(kv => new ControlOption(kv.Key, kv.Value)).ToList();
            }

            attribute = ctrl.Id;
        }
        else if (ctrl.ControlType == "filter")
        {
            var dict = ctrl.GetDictionary("filters");
            options = dict?.Select(kv => new ControlOption(kv.Key, kv.Value)).ToList();

            return new ControlInfo(ctrl.Id, "filter", ctrl.Caption, options, null,
                ctrl.GetString("filtergroupname"), Advanced: ctrl.IsAdvanced, Width: ctrl.Width);
        }
        else if (ctrl.ControlType == "objects")
        {
            // Dialogue Pages opt out of world scoping (see CorePages.aslx) - they're data, not
            // physical objects, so they never belong in an attribute-level object picker,
            // unless the control asks for pages with <objecttype>page</objecttype> (a
            // character's conversation start page), in which case it lists only pages. An
            // exit's "to" destination is further narrowed to rooms only.
            var wantsPages = ctrl.GetString("objecttype") == "page";
            var names = _controller!.GetObjectNames("object", false).Where(n => _controller.IsDialoguePage(n) == wantsPages);
            if (ctrl.Attribute == "to" && _controller.GetObjectType(key) == "exit")
            {
                names = names.Where(n => _controller.IsRoom(n));
            }

            options = SortNames(names).Select(n => new ControlOption(n, n)).ToList();
            // <nullable/>: an empty choice, shown as "(none)", that removes the attribute
            if (ctrl.GetBool("nullable"))
            {
                options.Insert(0, new ControlOption("", ""));
            }
        }
        else if (ctrl.ControlType == "multi")
        {
            var typesDict = ctrl.GetDictionary("types");
            if (typesDict != null)
            {
                options = typesDict.Select(kv => new ControlOption(kv.Key, kv.Value)).ToList();
            }

            var editorsDict = ctrl.GetDictionary("editors");
            var subEditors = editorsDict?.Select(kv => new ControlOption(kv.Key, kv.Value)).ToList();

            var hasRichtextSubEditor = editorsDict?.Values.Any(v => v == "richtext") ?? false;
            var multiTpCommands = hasRichtextSubEditor && !ctrl.GetBool("notextprocessor")
                ? GetTextProcessorCommands()
                : null;

            var caption = ctrl.Caption ?? ctrl.GetString("selfcaption");
            return new ControlInfo(ctrl.Id, ctrl.ControlType, caption, options, subEditors, ctrl.Attribute,
                multiTpCommands, Source: ctrl.GetString("source"), Advanced: ctrl.IsAdvanced, CheckboxCaption: ctrl.GetString("checkbox"));
        }
        else if (ctrl.ControlType == "elementslist")
        {
            return new ControlInfo(null, "elementslist", ctrl.Caption, null, null, null, null, null,
                ctrl.GetString("elementtype"),
                ctrl.GetString("objecttype"),
                ctrl.GetString("listfilter"),
                Advanced: ctrl.IsAdvanced);
        }

        List<TextProcessorCommand>? textProcessorCommands = null;
        if (ctrl.ControlType == "richtext" && !ctrl.GetBool("notextprocessor"))
        {
            textProcessorCommands = GetTextProcessorCommands();
        }

        var addPrompt = ctrl.ControlType == "list" ? ctrl.GetString("editprompt") : null;
        var isWalkthrough = ctrl.ControlType == "list" && ctrl.GetBool("iswalkthrough");
        var isDictionary = ctrl.ControlType is "stringdictionary" or "gamebookoptions";
        var source = ctrl.ControlType is "file" or "orderedlist" || isDictionary ? ctrl.GetString("source") : null;
        var newFile = ctrl.ControlType == "file" ? ctrl.GetString("newfile") : null;
        var lockedAfterCreate = ctrl.ControlType == "file" && ctrl.GetBool("lockedaftercreate");
        var keyPrompt = isDictionary ? ctrl.GetString("keyprompt") : null;
        var valuePrompt = isDictionary ? ctrl.GetString("valueprompt") : null;
        var sourceExclude = isDictionary ? ctrl.GetString("sourceexclude") : null;
        // Restricts an object-sourced dictionary control's key dropdown to objects
        // inheriting the named type (e.g. the TA page tab's options control lists
        // dialogue pages only - filtered by type, not location).
        var sourceType = isDictionary ? ctrl.GetString("sourcetype") : null;

        var href = ctrl.ControlType == "label" ? ctrl.GetString("href") : null;
        var bold = ctrl.ControlType == "label" && ctrl.GetBool("bold");

        var isNumeric = ctrl.ControlType is "number" or "numberdouble";
        var minimum = isNumeric ? GetNumericHint(ctrl, "minimum") : null;
        var maximum = isNumeric ? GetNumericHint(ctrl, "maximum") : null;
        var increment = isNumeric ? GetNumericHint(ctrl, "increment") : null;

        // Only meaningful for a control bound to a single attribute value (dropdown, textbox,
        // number, ...) - the dictionary/list/multi controltypes above return early and never
        // reach here, so this can't misfire on something with no single value to clear.
        var nullable = ctrl.GetBool("nullable");
        var sameRow = ctrl.GetBool("samerow");

        return new ControlInfo(attribute, ctrl.ControlType!, ctrl.Caption ?? ctrl.GetString("selfcaption"), options,
            null, null, textProcessorCommands, addPrompt, Source: source,
            Advanced: ctrl.IsAdvanced,
            KeyPrompt: keyPrompt, ValuePrompt: valuePrompt, SourceExclude: sourceExclude, SourceType: sourceType,
            IsWalkthrough: isWalkthrough, Href: href, NewFile: newFile, LockedAfterCreate: lockedAfterCreate,
            Freetext: freetext,
            Minimum: minimum, Maximum: maximum, Increment: increment,
            Nullable: nullable,
            Width: ctrl.Width,
            Bold: bold,
            SameRow: sameRow,
            PlayerTheme: ctrl.ControlType == "colour" && ctrl.GetBool("playertheme"),
            Overrides: ctrl.ControlType == "dropdowntypes" && ctrl.GetBool("resetoverrides") && ctrl.Parent != null
                ? AttributeCaptions(ctrl.Parent, _controller!.GetDropdownTypeOverrides(key, ctrl))
                : null,
            Previews: ctrl.ControlType == "dropdowntypes" && ctrl.GetBool("previews")
                ? _controller!.GetDropdownTypePreviews(ctrl)
                : null,
            DarkAttribute: ctrl.ControlType == "colour" ? ctrl.GetString("darkattribute") : null,
            Placeholder: ctrl.ControlType == "csseditor" ? ctrl.GetString("placeholder") : null,
            BlankLineAfter: ctrl.ControlType == "orderedlist" ? ctrl.GetString("blanklineafter") : null,
            DefaultCaption: ctrl.ControlType == "font" ? ctrl.GetString("defaultcaption") : null,
            DefaultFont: ctrl.ControlType == "font" ? ctrl.GetString("defaultfont") : null,
            DefaultFrom: ctrl.ControlType == "font" ? ctrl.GetString("defaultfrom") : null,
            TextFontCaption: ctrl.ControlType == "font" ? ctrl.GetString("textfontcaption") : null);
    }

    // The attributes by their captions on the editor, where it has a control for them.
    private static List<string> AttributeCaptions(IEditorDefinition def, IEnumerable<string> attributes)
    {
        var captions = def.Tabs.Values.SelectMany(t => t.Controls)
            .Where(c => c.Attribute != null && !string.IsNullOrEmpty(c.Caption) && c.ControlType != "title" && c.ControlType != "label")
            .GroupBy(c => c.Attribute!)
            .ToDictionary(g => g.Key, g => g.First().Caption!);
        return [.. attributes.Select(a => captions.GetValueOrDefault(a, a)).Distinct()];
    }

    // <minimum>/<maximum>/<increment> can be authored as either an int or a double literal in
    // the .aslx (e.g. a whole-number bound vs. "0.1") - GetInt/GetDouble each only match their
    // own literal type, so try both instead of assuming which one a given hint was written as.
    private static double? GetNumericHint(IEditorControl ctrl, string tag)
    {
        return ctrl.GetDouble(tag) ?? (double?)ctrl.GetInt(tag);
    }

    [JSExport]
    public static string GetGameTemplates()
    {
        var templates = EditorController.GetAvailableTemplates()
            .Values
            .OrderBy(t => t.Type)
            .ThenBy(t => t.TemplateName)
            .Select(t => new GameTemplateInfo(
                t.ResourceName,
                t.TemplateName,
                t.Type == EditorStyle.GameBook ? "gamebook" : "textadventure"))
            .ToList();
        return JsonSerializer.Serialize(templates, WasmEditorJsonContext.Default.ListGameTemplateInfo);
    }

    [JSExport]
    public static string CreateGameFromTemplate(string templateId, string gameName)
    {
        return EditorController.CreateNewGameFile(templateId, gameName);
    }
}