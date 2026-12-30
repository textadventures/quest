using System.Collections;
using System.Diagnostics.CodeAnalysis;
using System.Text.RegularExpressions;
using System.Xml;
using QuestViva.Common;
using QuestViva.Engine;
using QuestViva.Engine.GameLoader;
using QuestViva.Engine.Scripts;
using QuestViva.Engine.Types;

namespace QuestViva.EditorCore;

public enum EditorUpdateSource
{
    // These enum values should match those in WorldModel's UpdateSource enum. We don't want
    // to use the same enum here as the Editor component shouldn't access WorldModel directly.
    System,
    User
}

public enum ValidationMessage
{
    OK,
    ItemAlreadyExists,
    ElementAlreadyExists,
    InvalidAttributeName,
    ExceptionOccurred,
    InvalidElementName,
    InvalidElementNameEmpty,
    CircularTypeReference,
    InvalidElementNameMultipleSpaces,
    InvalidElementNameInvalidWord,
    CannotRenamePlayerElement,
    InvalidElementNameStartsWithNumber,
    MismatchingBrackets,
    MismatchingQuotes
}

public enum EditorStyle
{
    TextAdventure,
    GameBook
}

public struct ValidationResult
{
    public bool Valid;
    public ValidationMessage Message;
    public string? MessageData;
    public string? SuggestedName;
}

public class TemplateData
{
    public required string TemplateName { get; set; }
    public required string ResourceName { get; set; }
    public EditorStyle Type { get; set; }
}

public sealed class EditorController : IDisposable
{
    private const string Commands = "_gameCommands";
    private const string Verbs = "_gameVerbs";

    // The game's stylesheet (game.stylesheet) has a node of its own in the tree, under Advanced
    // beside Javascript, so it has a pane to itself. It isn't an element: its editor data is the
    // game's, so its editor (CoreEditorElements.aslx) edits the game's attribute.
    public const string StylesheetNode = "_stylesheet";

    private static readonly Dictionary<ValidationMessage, string> ValidationMessages = new()
    {
        {ValidationMessage.OK, "No error"},
        {ValidationMessage.ItemAlreadyExists, "Item '{0}' already exists in the list"},
        {ValidationMessage.ElementAlreadyExists, "An element called '{0}' already exists in this game"},
        {ValidationMessage.InvalidAttributeName, "Invalid attribute name"},
        {ValidationMessage.ExceptionOccurred, "An error occurred: {1}"},
        {
            ValidationMessage.InvalidElementName,
            "Invalid element name. {1} cannot be used - element names can only contain letters, numbers, underscores and spaces."
        },
        {ValidationMessage.InvalidElementNameEmpty, "Element name cannot be empty."},
        {ValidationMessage.CircularTypeReference, "Circular type reference"},
        {
            ValidationMessage.InvalidElementNameMultipleSpaces,
            "Invalid element name. An element name cannot start or end with a space, and cannot contain multiple consecutive spaces."
        },
        {
            ValidationMessage.InvalidElementNameInvalidWord,
            "Invalid element name. Elements cannot contain these words: " + string.Join(", ", ExpressionKeywords)
        },
        {ValidationMessage.CannotRenamePlayerElement, "The player object cannot be renamed"},
        {
            ValidationMessage.InvalidElementNameStartsWithNumber,
            "Invalid element name. An element name cannot start with a number."
        },
        {
            ValidationMessage.MismatchingBrackets,
            "The number of opening brackets \"(\" does not match the number of closing brackets \")\"."
        },
        {ValidationMessage.MismatchingQuotes, "Missing quote character (\")"}
    };

    private readonly Dictionary<string, EditorDefinition> _editorDefinitions = [];
    private readonly Dictionary<string, EditorDefinition> _expressionDefinitions = [];

    private readonly List<ElementType> _ignoredTypes =
    [
        ElementType.ImpliedType,
        ElementType.Delegate,
        ElementType.Editor,
        ElementType.EditorTab,
        ElementType.EditorControl,
        ElementType.Resource
    ];

    private readonly Regex _startsWithNumberRegex = new(@"^\d");

    private readonly Regex _validNameRegex = new(@"^[\w ]+$");
    private List<Element>? _clipboardElements;
    private ElementType _clipboardElementType;
    private List<IScript>? _clipboardScripts;
    // Set by InitialiseTreeStructure, which UpdateTree runs before anything reads the tree
    private Dictionary<ElementType, TreeHeader> _elementTreeStructure = null!;
    private FilterOptions _filterOptions;
    private FontsManager? _fontsManager;
    private bool _initialised;
    private bool _lastelementscutout;
    // Set by Initialise
    private ScriptFactory _scriptFactory = null!;

    public EditorController()
    {
        _filterOptions = new FilterOptions();
        // set default filters here

        // FontsManager is initialized lazily to avoid firing the Google Fonts network request
        // until fonts are actually needed (e.g. not during test runs).
    }

    public string? GameId => WorldModel.GameID;

    public string? GameName => WorldModel.GameName;

    public string? GameDescription => WorldModel.Description;

    public string? GameCover => WorldModel.Cover;

    // The ASL version the game was loaded as, until the first save changes it to
    // WorldModel.EditorSaveVersion.
    public int AslVersion => WorldModel.ASLVersion;

    public bool SaveWillUpgrade => WorldModel.Version < WorldModel.EditorSaveVersion;

    // What `qv check` finds in the game as it is now, unsaved edits included: scripts and
    // expressions that would fail when the game runs them. Two elements with the same name are
    // only found as the game loads, so a duplicate made since then (through Code View, say) shows
    // once the game is reloaded.
    public IReadOnlyList<CheckProblem> CheckGame() => GameChecker.Check(WorldModel);

    // The .js files the game itself includes. The caller reads them and passes them to
    // FindLegacyUiHacks, since they're assets in the host's storage.
    public IEnumerable<string> OwnJavascriptFiles =>
        WorldModel.Elements.GetElements(ElementType.Javascript)
            .Where(e => !e.MetaFields[MetaFieldDefinitions.Library])
            .Select(e => e.Fields[FieldDefinitions.Src]!);

    // Where the game's own code relies on the legacy player UI, which matters to a game that will
    // play on v2: it's nothing to report once the game has chosen the classic interface.
    public IReadOnlyList<LegacyUiHack> FindLegacyUiHacks(IReadOnlyDictionary<string, string> javascriptFiles)
    {
        return WorldModel.Game.Fields.GetAsType<bool>("classicinterface")
            ? []
            : LegacyUiDetector.Find(OwnScripts(), javascriptFiles.Select(file => (file.Key, file.Value)));
    }

    private IEnumerable<(string Source, string Script)> OwnScripts()
    {
        foreach (var element in WorldModel.Elements.GetElements()
                     .Where(e => !e.MetaFields[MetaFieldDefinitions.Library]))
        {
            foreach (var attribute in element.Fields.GetAttributeNames(false))
            {
                var source = attribute == "script" ? element.Name : $"{element.Name}.{attribute}";
                switch (element.Fields.Get(attribute))
                {
                    case IScript script:
                        yield return (source, script.Save());
                        break;
                    case QuestDictionary<IScript> scripts:
                        foreach (var entry in scripts)
                        {
                            yield return (source, entry.Value.Save());
                        }

                        break;
                }
            }
        }
    }

    // Set by Initialise
    internal EditableScriptFactory ScriptFactory { get; private set; } = null!;

    // Set by Initialise (Dispose and Uninitialise still check for null, in case it never ran)
    internal WorldModel WorldModel { get; private set; } = null!;

    public static IList<string> ExpressionKeywords => Engine.Utility.ExpressionKeywords;

    // Set by Initialise
    public string Filename { get; set; } = null!;

    public EditorStyle EditorStyle { get; private set; } = EditorStyle.TextAdventure;

    public void Dispose()
    {
        WorldModel?.FinishGame();
    }

    // The tree events (ClearTree through RetitledNode) and ShowMessage are raised without a null
    // check, so a host must subscribe to them; the rest are optional.
    public event EventHandler? ClearTree;
    public event EventHandler? BeginTreeUpdate;
    public event EventHandler? EndTreeUpdate;

    public event EventHandler<AddedNodeEventArgs>? AddedNode;

    public event EventHandler<RemovedNodeEventArgs>? RemovedNode;

    public event EventHandler<RenamedNodeEventArgs>? RenamedNode;

    public event EventHandler<RetitledNodeEventArgs>? RetitledNode;

    public event EventHandler<ShowMessageEventArgs>? ShowMessage;

    public event EventHandler? ElementsUpdated;

    public event EventHandler<ElementMovedEventArgs>? ElementMoved;

    public event EventHandler<ScriptClipboardUpdateEventArgs>? ScriptClipboardUpdated;

    public event EventHandler<ElementUpdatedEventArgs>? ElementUpdated;
    public event EventHandler<ElementRefreshedEventArgs>? ElementRefreshed;
    public event EventHandler<UpdateUndoListEventArgs>? UndoListUpdated;
    public event EventHandler<UpdateUndoListEventArgs>? RedoListUpdated;
    public event EventHandler? Dirty;
    public event EventHandler<LoadStatusEventArgs>? LoadStatus;
    public event EventHandler<LibrariesUpdatedEventArgs>? LibrariesUpdated;

    public async Task<bool> Initialise(GameData gameData, bool partialInit = false)
    {
        _lastelementscutout = false;
        Filename = gameData.Filename;
        WorldModel = new WorldModel(gameData, null);
        _scriptFactory = new ScriptFactory(WorldModel);
        WorldModel.ElementFieldUpdated += OnWorldModelElementFieldUpdated;
        WorldModel.ElementRefreshed += OnWorldModelElementRefreshed;
        WorldModel.ElementMetaFieldUpdated += OnWorldModelElementMetaFieldUpdated;
        WorldModel.UndoLogger.TransactionsUpdated += UndoLogger_TransactionsUpdated;
        WorldModel.UndoLogger.TransactionCommitted += (_, _) => Dirty?.Invoke(this, EventArgs.Empty);
        WorldModel.Elements.ElementRenamed += Elements_ElementRenamed;
        WorldModel.Elements.LibraryElementRestored += Elements_LibraryElementRestored;
        WorldModel.Elements.LibraryElementDisplaced += Elements_LibraryElementDisplaced;
        WorldModel.LoadStatus += OnWorldModelLoadStatus;

        var ok = await WorldModel.InitialiseEdit();

        if (ok)
        {
            // TODO: Move this code to another initialisation method - it's not needed when running tests
            if (!partialInit)
            {
                if (WorldModel.IsGamebook)
                {
                    EditorStyle = EditorStyle.GameBook;
                    _ignoredTypes.Add(ElementType.Template);
                    _ignoredTypes.Add(ElementType.ObjectType);
                }

                // need to initialise the EditableScriptFactory after we've loaded the game XML above,
                // as the editor definitions contain the "friendly" templates for script commands.
                ScriptFactory = new EditableScriptFactory(this, _scriptFactory, WorldModel);

                _initialised = true;

                WorldModel.ObjectsUpdated += OnWorldModelObjectsUpdated;

                foreach (var e in WorldModel.Elements.GetElements(ElementType.Editor))
                {
                    var def = new EditorDefinition(WorldModel, e);
                    if (def.AppliesTo != null)
                    {
                        // Normal editor definition for editing an element or a script command
                        _editorDefinitions.Add(def.AppliesTo, def);
                    }
                    else if (def.Pattern != null)
                    {
                        // Editor definition for an expression template in the "if" editor
                        _expressionDefinitions.Add(def.Pattern, def);
                    }
                }

                if (WorldModel.Version == WorldModelVersion.v500)
                {
                    WorldModel.Elements.Get("game").Fields.Set("gameid", GetNewGameId());
                }
            }
        }
        else
        {
            var message = "Failed to load game due to the following errors:" + Environment.NewLine;
            foreach (var error in WorldModel.Errors)
            {
                message += "* " + error + Environment.NewLine;
            }

            ShowMessage!(this, new ShowMessageEventArgs {Message = message});
        }

        return ok;
    }

    private void OnWorldModelLoadStatus(object? sender, Engine.LoadStatusEventArgs e)
    {
        LoadStatus?.Invoke(this, new LoadStatusEventArgs(e.Status));
    }

    private void Elements_ElementRenamed(object? sender, NameChangedEventArgs e)
    {
        var oldName = e.OldName;
        var newName = e.Element.Name;

        RenamedNode!(this, new RenamedNodeEventArgs {OldName = oldName, NewName = newName});
        ElementsUpdated?.Invoke(this, EventArgs.Empty);
    }

    private void Elements_LibraryElementRestored(object? sender, ElementRefreshEventArgs e)
    {
        AddElementToTree(e.Element);
        ElementsUpdated?.Invoke(this, EventArgs.Empty);
    }

    private void Elements_LibraryElementDisplaced(object? sender, ElementRefreshEventArgs e)
    {
        RemovedNode!(this, new RemovedNodeEventArgs {Key = e.Element.Name});
        ElementsUpdated?.Invoke(this, EventArgs.Empty);
    }

    private void UndoLogger_TransactionsUpdated(object? sender, EventArgs e)
    {
        UndoListUpdated?.Invoke(this, new UpdateUndoListEventArgs(WorldModel.UndoLogger.UndoList()));

        RedoListUpdated?.Invoke(this, new UpdateUndoListEventArgs(WorldModel.UndoLogger.RedoList()));
    }

    private void OnWorldModelElementFieldUpdated(object? sender, ElementFieldUpdatedEventArgs e)
    {
        if (!_initialised)
        {
            return;
        }

        ElementUpdated?.Invoke(this,
    new ElementUpdatedEventArgs(e.Element.Name, e.Attribute, WrapValue(e.NewValue, e.Element, e.Attribute),
        e.IsUndo));

        if (e.Attribute == "parent")
        {
            BeginTreeUpdate!(this, new EventArgs());
            RemoveElementAndSubElementsFromTree(e.Element);
            AddElementAndSubElementsToTree(e.Element);
            EndTreeUpdate!(this, new EventArgs());
            ElementsUpdated?.Invoke(this, new EventArgs());
        }

        if (e.Attribute == "anonymous" || e.Attribute == "alias"
                                       || (e.Element.Type == ObjectType.Exit &&
                                           (e.Attribute == "to" || e.Attribute == "name"))
                                       || (e.Element.Type == ObjectType.Command && (e.Attribute == "name" ||
                                           e.Attribute == "pattern" || e.Attribute == "isverb"))
                                       || (e.Element.Type == ObjectType.TurnScript && e.Attribute == "name")
                                       || (e.Element.ElemType == ElementType.IncludedLibrary &&
                                           e.Attribute == "filename")
                                       || (e.Element.ElemType == ElementType.Template && e.Attribute == "templatename")
                                       || (e.Element.ElemType == ElementType.Javascript && e.Attribute == "src"))
        {
            if (e.Element.Name != null)
            {
                // element name might be null if we're undoing an element add
                RetitledNode!(this,
                    new RetitledNodeEventArgs {Key = e.Element.Name, NewTitle = GetDisplayName(e.Element)});
                ElementsUpdated?.Invoke(this, EventArgs.Empty);
            }
        }

        if (e.Element.Type == ObjectType.Command && e.Attribute == "isverb")
        {
            MoveNove(e.Element.Name!, GetDisplayName(e.Element), GetElementTreeParent(e.Element));
        }

        if (e.Attribute == "editorfolder" && e.Element.Name != null)
        {
            // A plain (non-reparenting) field refresh — AddedNode's consumers already upsert an
            // existing key in place, so no RemovedNode is needed first (contrast the "sortindex"/
            // "library" cases above, which reposition the node and so do remove-then-readd).
            AddElementToTree(e.Element);
        }

        if (e.Element.ElemType == ElementType.IncludedLibrary && e.Attribute == "filename")
        {
            LibrariesUpdated?.Invoke(this, new LibrariesUpdatedEventArgs());
        }
    }

    private void OnWorldModelElementMetaFieldUpdated(object? sender, ElementFieldUpdatedEventArgs e)
    {
        if (!_initialised)
        {
            return;
        }

        //System.Diagnostics.Debug.Print("Updated: {0}.{1} = {2}", e.Element, e.Attribute, e.NewValue);

        if (e.Attribute == "sortindex")
        {
            RemovedNode!(this, new RemovedNodeEventArgs {Key = e.Element.Name});
            AddElementAndSubElementsToTree(e.Element, GetElementPosition(e.Element));
            ElementMoved?.Invoke(this, new ElementMovedEventArgs { Key = e.Element.Name });
        }

        if (e.Attribute == "library")
        {
            // Refresh the element in the tree by deleting and readding it
            RemovedNode!(this, new RemovedNodeEventArgs {Key = e.Element.Name});
            AddElementAndSubElementsToTree(e.Element);
        }
    }

    private int GetElementPosition(Element e)
    {
        var siblings = new List<Element>(from Element child in WorldModel.Elements.GetChildElements(e.Parent)
            orderby child.MetaFields[MetaFieldDefinitions.SortIndex]
            select child);
        return siblings.IndexOf(e);
    }

    private void MoveNove(string key, string text, string? newParent)
    {
        RemovedNode!(this, new RemovedNodeEventArgs {Key = key});
        var movedElement = WorldModel.Elements.ContainsKey(key) ? WorldModel.Elements.Get(key) : null;
        AddedNode!(this,
            new AddedNodeEventArgs
            {
                Key = key, Text = text, Parent = newParent, IsLibraryNode = false, Position = null,
                NodeType = movedElement != null ? GetNodeType(movedElement) : null
            });
    }

    private void AddElementAndSubElementsToTree(Element e, int? position = null)
    {
        AddElementToTree(e, position);
        foreach (var child in WorldModel.Elements.GetChildElements(e))
        {
            AddElementToTree(child);
        }
    }

    private void RemoveElementAndSubElementsFromTree(Element e)
    {
        var nodesToRemove = new List<string>(WorldModel.Elements.GetChildElements(e).Select(child => child.Name));

        // reverse the list so we remove children before parents
        nodesToRemove.Reverse();

        foreach (var key in nodesToRemove)
        {
            RemovedNode!(this, new RemovedNodeEventArgs {Key = key});
        }

        // finally remove the parent
        RemovedNode!(this, new RemovedNodeEventArgs {Key = e.Name});
    }

    private void OnWorldModelElementRefreshed(object? sender, ElementRefreshEventArgs e)
    {
        if (_initialised)
        {
            // Raised when an element's inherited types change, which can change its node type
            // (e.g. CreateNewRoom adds editor_room after the object's AddedNode has already fired
            // as a plain "object"), so refresh the node in place, as for "editorfolder" above.
            var name = e.Element.Name;
            if (name != null && WorldModel.Elements.ContainsKey(name))
            {
                AddElementToTree(e.Element);
            }

            ElementRefreshed?.Invoke(this, new ElementRefreshedEventArgs(e.Element.Name));
        }
    }

    private void OnWorldModelObjectsUpdated(object? sender, ObjectsUpdatedEventArgs args)
    {
        if (args.Added != null)
        {
            var addedElement = WorldModel.Elements.Get(args.Added);
            AddElementToTree(addedElement, name: args.Added);
        }

        if (args.Removed != null)
        {
            RemovedNode!(this, new RemovedNodeEventArgs {Key = args.Removed});
        }

        ElementsUpdated?.Invoke(this, new EventArgs());
    }

    private void InitialiseTreeStructure()
    {
        _elementTreeStructure = [];

        AddTreeHeader(EditorStyle.TextAdventure, ElementType.Object, "_objects", "Objects", null);
        AddTreeHeader(EditorStyle.GameBook, ElementType.Object, "_objects", "Pages", null);
        AddTreeHeader(null, null, "_advanced", "Advanced", null);
        AddTreeHeader(null, ElementType.Function, "_functions", "Functions", "_advanced");
        AddTreeHeader(EditorStyle.TextAdventure, ElementType.Timer, "_timers", "Timers", "_advanced");
        AddTreeHeader(EditorStyle.TextAdventure, ElementType.Walkthrough, "_walkthrough", "Walkthrough", "_advanced");
        AddTreeHeader(null, ElementType.IncludedLibrary, "_include", "Included Libraries", "_advanced");
        AddTreeHeader(EditorStyle.TextAdventure, ElementType.Template, "_template", "Templates", "_advanced");
        AddTreeHeader(EditorStyle.TextAdventure, ElementType.DynamicTemplate, "_dynamictemplate", "Dynamic Templates",
            "_advanced");
        AddTreeHeader(EditorStyle.TextAdventure, ElementType.ObjectType, "_objecttype", "Object Types", "_advanced");
        AddTreeHeader(null, ElementType.Javascript, "_javascript", "Javascript", "_advanced");
        AddTreeHeader(EditorStyle.TextAdventure, null, StylesheetNode, "Stylesheet", "_advanced");
    }

    private void AddTreeHeader(EditorStyle? editorStyle, ElementType? type, string key, string title, string? parent)
    {
        if (editorStyle.HasValue && EditorStyle != editorStyle)
        {
            return;
        }

        var header = new TreeHeader {Key = key, Title = title};
        if (type != null)
        {
            _elementTreeStructure.Add(type.Value, header);
        }

        AddedNode!(this,
            new AddedNodeEventArgs
            {
                Key = key, Text = title, Parent = parent, IsLibraryNode = false, Position = null,
                NodeType = "header"
            });
    }

    public void UpdateTree()
    {
        if (BeginTreeUpdate == null)
        {
            return;
        }

        BeginTreeUpdate(this, new EventArgs());
        ClearTree!(this, new EventArgs());
        InitialiseTreeStructure();

        foreach (ElementType type in Enum.GetValues<ElementType>())
        {
            // GetElements returns elements in raw creation/storage order, not SortIndex order -
            // fine normally (the two coincide until something reorders SortIndex without also
            // touching storage order, e.g. SwapElements or SetFunctionFolder's slice
            // redistribution), but a full rebuild like this one must sort explicitly or a
            // reordered element's new tree position silently reverts to its old, pre-reorder spot
            // the next time anything triggers a full UpdateTree() rather than an incremental
            // single-element reposition (see OnWorldModelElementMetaFieldUpdated's own
            // GetElementPosition, which already gets this right for that path).
            foreach (var o in WorldModel.Elements.GetElements(type).Where(e => e.Parent == null)
                         .OrderBy(e => e.MetaFields[MetaFieldDefinitions.SortIndex]))
            {
                AddElementAndChildrenToTree(o);
            }
        }

        EndTreeUpdate!(this, new EventArgs());
    }

    private void AddElementAndChildrenToTree(Element o)
    {
        AddElementToTree(o);
        // Same SortIndex-ordering requirement as the top-level loop in UpdateTree() above -
        // GetDirectChildren is also raw storage order, not SortIndex order.
        foreach (var child in WorldModel.Elements.GetDirectChildren(o)
                     .OrderBy(e => e.MetaFields[MetaFieldDefinitions.SortIndex]))
        {
            AddElementAndChildrenToTree(child);
        }
    }

    // optional name parameter to prevent an exception when redoing object creation, as the
    // object will not have a name attribute immediately
    private void AddElementToTree(Element o, int? position = null, string? name = null)
    {
        if (!IsElementVisible(o))
        {
            return;
        }

        var parent = GetElementTreeParent(o);

        var text = GetDisplayName(o);
        var display = true;
        var isLibrary = o.MetaFields.GetAsType<bool>("library");

        if (isLibrary && !_filterOptions.IsSet("libraries"))
        {
            display = false;
        }

        if (display)
        {
            var key = name ?? o.Name;
            AddedNode!(this,
                new AddedNodeEventArgs
                {
                    Key = key, Text = text, Parent = parent, IsLibraryNode = isLibrary,
                    Filename = o.MetaFields[MetaFieldDefinitions.Filename],
                    Folder = o.ElemType == ElementType.Function ? o.Fields[FieldDefinitions.EditorFolder] : null,
                    Position = position,
                    NodeType = GetNodeType(o)
                });

            if (o.Name == "game" && EditorStyle == EditorStyle.TextAdventure)
            {
                AddedNode!(this,
                    new AddedNodeEventArgs
                    {
                        Key = Verbs, Text = "Verbs", Parent = "game", IsLibraryNode = false, Position = null,
                        NodeType = "header"
                    });
                AddedNode!(this,
                    new AddedNodeEventArgs
                    {
                        Key = Commands, Text = "Commands", Parent = "game", IsLibraryNode = false, Position = null,
                        NodeType = "header"
                    });
            }
        }
    }

    private bool IsElementVisible(Element e)
    {
        // Don't display implied types, editor elements etc.
        if (_ignoredTypes.Contains(e.ElemType))
        {
            return false;
        }

        if (e.ElemType == ElementType.Template)
        {
            // Don't display verb templates (if the user wants to edit a verb's regex,
            // they can do so directly on the verb itself).
            if (e.Fields[FieldDefinitions.IsVerb])
            {
                return false;
            }

            // Don't display templates which have been overridden
            if (e.Fields[FieldDefinitions.TemplateName] is { } templateName &&
                WorldModel.TryGetTemplateElement(templateName) != e)
            {
                return false;
            }
        }

        return true;
    }

    private string? GetElementTreeParent(Element o)
    {
        if (o.Parent != null)
        {
            return o.Parent.Name;
        }

        if (o.ElemType == ElementType.Object && o.Type == ObjectType.Command)
        {
            return o.Fields.GetAsType<bool>("isverb") ? Verbs : Commands;
        }

        return _elementTreeStructure[o.ElemType].Key;
    }

    private string GetDisplayName(Element e)
    {
        if (e.Fields[FieldDefinitions.Anonymous])
        {
            switch (e.ElemType)
            {
                case ElementType.Object:
                    switch (e.Type)
                    {
                        case ObjectType.Exit:
                            var to = e.Fields[FieldDefinitions.To];
                            var lookonly = e.Fields[FieldDefinitions.LookOnly];
                            if (lookonly)
                            {
                                return "Look: " + e.Fields[FieldDefinitions.Alias];
                            }

                            return "Exit: " + (to == null ? "(nowhere)" : to.Name);
                        case ObjectType.Command:
                            var pattern = e.Fields.GetAsType<EditorCommandPattern>("pattern");
                            var isVerb = e.Fields.GetAsType<bool>("isverb");
                            return (isVerb ? "Verb" : "Command") + ": " +
                                   (pattern == null ? "(blank)" : pattern.Pattern);
                        case ObjectType.TurnScript:
                            return "Turn script";
                    }

                    break;
                case ElementType.Walkthrough:
                    return "Walkthrough";
                case ElementType.IncludedLibrary:
                    var filename = e.Fields[FieldDefinitions.Filename];
                    if (!string.IsNullOrEmpty(filename))
                    {
                        return filename;
                    }

                    return "(filename not set)";
                case ElementType.Template:
                    // Templates.AddTemplate always sets templatename
                    return e.Fields[FieldDefinitions.TemplateName]!;
                case ElementType.Javascript:
                    var src = e.Fields[FieldDefinitions.Src];
                    if (!string.IsNullOrEmpty(src))
                    {
                        return src;
                    }

                    return "(filename not set)";
            }
        }

        return e.Name;
    }

    // The node-type string is consumed directly by the frontend (AppShell's TreePanel.svelte)
    // both for behaviour (e.g. which "add" options a node offers) and for picking a tree icon —
    // keep this as the single source of truth rather than adding another translation layer.
    private string GetNodeType(Element o)
    {
        switch (o.ElemType)
        {
            case ElementType.Object:
                switch (o.Type)
                {
                    case ObjectType.Game: return "game";
                    case ObjectType.Exit: return "exit";
                    case ObjectType.Command:
                        return o.Fields.GetAsType<bool>("isverb") ? "verb" : "command";
                    case ObjectType.TurnScript: return "turnscript";
                    case ObjectType.Object:
                        if (EditorStyle == EditorStyle.GameBook)
                        {
                            return "page";
                        }

                        if (IsDialoguePage(o))
                        {
                            return "page";
                        }

                        return IsRoom(o) ? "room" : "object";
                    default: return "other";
                }
            case ElementType.Function: return "function";
            case ElementType.Timer: return "timer";
            case ElementType.Walkthrough: return "walkthrough";
            case ElementType.IncludedLibrary: return "include";
            case ElementType.Template: return "template";
            case ElementType.DynamicTemplate: return "dynamictemplate";
            case ElementType.ObjectType: return "type";
            case ElementType.Javascript: return "javascript";
            default: return "other";
        }
    }

    public void UpdateFilterOptions(FilterOptions options)
    {
        _filterOptions = options;
        UpdateTree();
    }

    // The seed a walkthrough's Play and Record use: its own, or its parent's (see Walkthrough.GetSeed),
    // or null when neither sets one.
    public bool IsWalkthrough(string elementKey) =>
        WorldModel.Elements.ContainsKey(elementKey) && WorldModel.Elements.Get(elementKey).ElemType == ElementType.Walkthrough;

    public int? GetWalkthroughSeed(string elementKey) =>
        WorldModel.Elements.ContainsKey(elementKey) && WorldModel.Elements.Get(elementKey) is { ElemType: ElementType.Walkthrough } e
            ? Walkthrough.GetSeed(e)
            : null;

    public string? GetElementEditorName(string elementKey)
    {
        // elementKey is "game", "k1" (a command), "someobject", "myexit" etc.
        // we return the editor type name, e.g. "game", "command", "object", "exit".

        if (WorldModel.Elements.ContainsKey(elementKey))
        {
            var e = WorldModel.Elements.Get(elementKey);

            string? type = null;

            if (e.ElemType == ElementType.Object)
            {
                type = e.Fields.GetString("type");
            }

            if (string.IsNullOrEmpty(type))
            {
                // Every element has an elementtype field (set by Element itself)
                type = e.Fields.GetString("elementtype")!;
            }
            else
            {
                if (type == "command")
                {
                    if (e.Fields.GetAsType<bool>("isverb"))
                    {
                        type = "verb";
                    }
                }
            }

            if (_editorDefinitions.ContainsKey(type))
            {
                return type;
            }
        }
        else if (_editorDefinitions.ContainsKey(elementKey))
        {
            return elementKey;
        }

        return null;
    }

    public Dictionary<string, EditableScriptData> GetScriptEditorData()
    {
        return ScriptFactory.ScriptData;
    }

    public IEditorDefinition GetEditorDefinition(IEditableScript script)
    {
        if (script.EditorName.StartsWith("(function)"))
        {
            // see if we have a specific editor definition for this function
            if (_editorDefinitions.TryGetValue(script.EditorName, out var result))
            {
                return result;
            }

            // if not, return the default function call editor definition, and reset
            // the EditorName for the script so it knows to get/set parameters via a
            // parameter dictionary instead of individually.
            script.EditorName = "()";
        }

        return _editorDefinitions[script.EditorName];
    }

    public IEditorDefinition GetEditorDefinition(string editorName)
    {
        return _editorDefinitions[editorName];
    }

    /// <summary>
    /// The game's current value of each attribute on its editor's &lt;liveinterface/&gt; tabs (the
    /// Display and Interface tabs) and the Stylesheet node's (<see cref="StylesheetNode"/>), including inherited ones, for the editor's Preview to copy onto
    /// the running game before re-running InitInterface. Only strings, booleans and numbers: the
    /// tabs' other controls (scripts, most lists) aren't what InitInterface reads. The exception is
    /// a list of strings, such as the game's font files (fontfiles), given as a copy. A null value
    /// means the game doesn't set the attribute.
    /// </summary>
    public IDictionary<string, object?> GetLiveInterfaceAttributes()
    {
        var result = new SortedDictionary<string, object?>(StringComparer.Ordinal);
        var editorName = GetElementEditorName("game");
        if (editorName == null) return result;
        var attributes = new[] { editorName, GetElementEditorName(StylesheetNode) }
            .OfType<string>()
            .SelectMany(name => GetEditorDefinition(name).Tabs.Values)
            .Where(tab => tab.IsLiveInterface)
            .SelectMany(tab => tab.Controls)
            // An ordered list is made from several attributes (OrderedLists)
            .SelectMany(control => control.ControlType == "orderedlist"
                ? OrderedLists.Get(control.GetString("source"))?.Attributes ?? []
                : control.Attribute is { } attribute ? [attribute] : []);
        foreach (var attribute in attributes)
        {
            var value = WorldModel.Game.Fields.Get(attribute);
            if (value is null or string or bool or int or double)
            {
                result[attribute] = value;
            }
            else if (value is QuestList<string> list)
            {
                result[attribute] = list.ToList();
            }
        }

        return result;
    }

    /// <summary>
    /// The exit back from where this exit leads, the opposite way (see <see cref="ExitPairs"/>), or
    /// null if there isn't exactly one.
    /// </summary>
    public string? GetReturnExit(string exitKey) =>
        WorldModel.Elements.ContainsKey(ElementType.Object, exitKey)
            ? ExitPairs.FindReturnExit(WorldModel, WorldModel.Elements.Get(ElementType.Object, exitKey))?.Name
            : null;

    /// <summary>
    /// After an exit's map length or offset has been set (in the same transaction, so one Undo
    /// takes back both), sets its return exit's to match, if they matched before. Returns the
    /// return exit, or null if it was left alone.
    /// </summary>
    public string? KeepReturnExitInStep(string exitKey, string attribute, object? oldValue)
    {
        if (!ExitPairs.IsKeptInStep(attribute) || !WorldModel.Elements.ContainsKey(ElementType.Object, exitKey))
        {
            return null;
        }

        var exit = WorldModel.Elements.Get(ElementType.Object, exitKey);
        var returnExit = ExitPairs.FindReturnExit(WorldModel, exit);
        if (returnExit == null ||
            ExitPairs.Number(oldValue) is not { } before ||
            ExitPairs.Number(exit.Fields.Get(attribute)) is not { } after ||
            ExitPairs.Number(returnExit.Fields.Get(attribute)) is not { } current ||
            ExitPairs.ReturnValue(attribute, before, after, current) is not { } value)
        {
            return null;
        }

        // Whole numbers stay ints, as the Map tab's number boxes set them
        object typed = Math.Abs(value - Math.Round(value)) < 1e-9 ? (object)(int)Math.Round(value) : value;
        GetEditorData(returnExit.Name)!.SetAttribute(attribute, typed);
        return returnExit.Name;
    }

    /// <summary>
    /// Makes an exit's map length and offsets match its return exit's (the same length, opposite
    /// offsets), as one undoable change, for an exit and return exit that disagree on the map.
    /// False if it has no return exit.
    /// </summary>
    public bool MatchReturnExit(string exitKey)
    {
        if (!WorldModel.Elements.ContainsKey(ElementType.Object, exitKey))
        {
            return false;
        }

        var exit = WorldModel.Elements.Get(ElementType.Object, exitKey);
        var returnExit = ExitPairs.FindReturnExit(WorldModel, exit);
        if (returnExit == null)
        {
            return false;
        }

        var data = GetEditorData(exitKey)!;
        StartTransaction("Match the exit back");
        try
        {
            foreach (var (attribute, value) in ExitPairs.MatchingValues(returnExit))
            {
                if (ExitPairs.Number(exit.Fields.Get(attribute)) is { } current && Math.Abs(current - value) < 1e-9)
                {
                    continue;
                }

                data.SetAttribute(attribute,
                    Math.Abs(value - Math.Round(value)) < 1e-9 ? (object)(int)Math.Round(value) : value);
            }
        }
        finally
        {
            EndTransaction();
        }

        return true;
    }

    /// <summary>The game's rooms and exits, for the editor's map (see <see cref="MapData"/>).</summary>
    public MapData GetMapData() => MapDataBuilder.Build(WorldModel);

    /// <summary><see cref="GetMapData"/> as JSON, in the shape the map's layout reads.</summary>
    public string GetMapDataJson() => MapDataBuilder.ToJson(GetMapData());

    public IEditorData? GetEditorData(string elementKey)
    {
        if (elementKey == StylesheetNode)
        {
            elementKey = "game";
        }

        if (!WorldModel.Elements.ContainsKey(elementKey))
        {
            return null;
        }

        return new EditorData(WorldModel.Elements.Get(elementKey), this);
    }

    // Turns a library-origin element (loaded from Core.aslx or another included library) into a
    // normal, editable game element. On the next save this element then gets written into the
    // user's own game file (GameSaver skips anything still flagged "library"), which is how
    // library overriding works — the local copy shadows the library original from then on.
    public void MakeElementLocal(string key)
    {
        if (GetEditorData(key) is not IEditorDataExtendedAttributeInfo data || !data.IsLibraryElement)
        {
            return;
        }

        var element = WorldModel.Elements.Get(key);

        WorldModel.UndoLogger.StartTransaction($"Copy '{GetDisplayName(element)}' into game");

        if (WorldModel.Elements.GetDirectChildren(element).Any())
        {
            data.MakeElementLocal();
        }
        else
        {
            // A real, same-named copy that displaces the library original, rather than flipping the
            // original's own flag: Elements remembers the original, so renaming the copy leaves it
            // in place — as it would be after saving and reloading — and undo puts it back.
            element.Clone(_ => true, true);
        }

        WorldModel.UndoLogger.EndTransaction();

        RemovedNode!(this, new RemovedNodeEventArgs {Key = key});
        AddElementToTree(WorldModel.Elements.Get(key));
    }

    public IEditorData GetScriptEditorData(IEditableScript script)
    {
        switch (script.Type)
        {
            case ScriptType.Normal:
                return new ScriptCommandEditorData(this, script);
            default:
                throw new NotImplementedException();
        }
    }

    public string Save()
    {
        return WorldModel.Save(SaveMode.Editor);
    }

    public void StartTransaction(string description)
    {
        WorldModel.UndoLogger.StartTransaction(description);
    }

    public void EndTransaction()
    {
        WorldModel.UndoLogger.EndTransaction();
    }

    // Undo and Redo change the model without committing a transaction, so TransactionCommitted
    // (which raises Dirty for every other edit) doesn't fire. Raise it here, or the host thinks
    // the game is still saved and never writes the undone/redone change (#3256). It's raised in a
    // finally block because the logger pops the transaction before applying it, so an Undo/Redo
    // that throws partway through has still changed the model, and that change must be saved.
    public async Task Undo()
    {
        var hadUndo = WorldModel.UndoLogger.UndoList().Any();
        try
        {
            await WorldModel.UndoLogger.Undo();
        }
        finally
        {
            if (hadUndo)
            {
                Dirty?.Invoke(this, EventArgs.Empty);
            }
        }
    }

    public void Redo()
    {
        var hadRedo = WorldModel.UndoLogger.RedoList().Any();
        try
        {
            WorldModel.UndoLogger.Redo();
        }
        finally
        {
            if (hadRedo)
            {
                Dirty?.Invoke(this, EventArgs.Empty);
            }
        }
    }

    public IEnumerable<string> GetUndoItems()
    {
        return WorldModel.UndoLogger.UndoList();
    }

    public IEnumerable<string> GetRedoItems()
    {
        return WorldModel.UndoLogger.RedoList();
    }

    [return: NotNullIfNotNull(nameof(value))]
    internal object? WrapValue(object? value)
    {
        return WrapValue(value, null, null);
    }

    [return: NotNullIfNotNull(nameof(value))]
    internal object? WrapValue(object? value, Element? element, string? attribute)
    {
        if (value is IScript)
        {
            return EditableScripts.GetInstance(this, (IScript) value);
        }

        if (value is QuestList<string>)
        {
            return EditableList<string>.GetInstance(this, (QuestList<string>) value);
        }

        if (value is QuestDictionary<string>)
        {
            return EditableDictionary<string>.GetInstance(this, (QuestDictionary<string>) value);
        }

        if (value is QuestDictionary<IScript>)
        {
            return EditableWrappedItemDictionary<IScript, IEditableScripts>.GetInstance(this,
                (QuestDictionary<IScript>) value);
        }

        if (value is Element)
        {
            if (element == null || attribute == null)
            {
                throw new InvalidOperationException(
                    "Parent element and attribute must be specified to wrap object reference");
            }

            return new EditableObjectReference(this, (Element) value, element, attribute);
        }

        if (value is EditorCommandPattern)
        {
            if (element == null || attribute == null)
            {
                throw new InvalidOperationException(
                    "Parent element and attribute must be specified to wrap command pattern");
            }

            return new EditableCommandPattern(this, (EditorCommandPattern) value, element, attribute);
        }

        return value;
    }

    public EditableScripts CreateNewEditableScripts(string? parent, string? attribute, string? keyword,
        bool useTransaction, bool nullKeywordIsFunctionCall = false)
    {
        if (useTransaction)
        {
            WorldModel.UndoLogger.StartTransaction(string.Format("Set '{0}' {1} script to '{2}'", parent, attribute,
                keyword));
        }

        var element = parent == null ? null : WorldModel.Elements.Get(parent);
        var newValue = EditableScripts.GetInstance(this, new MultiScript(WorldModel));
        if (keyword != null || nullKeywordIsFunctionCall)
        {
            newValue.AddNewInternal(keyword);
        }

        if (element != null && attribute != null)
        {
            element.Fields.Set(attribute, newValue.GetUnderlyingValue());
            // Setting the element field value will clone the IScript, so we need to return an updated reference
            newValue = EditableScripts.GetInstance(this, element.Fields.GetAsType<IScript>(attribute)!);
        }

        if (useTransaction)
        {
            WorldModel.UndoLogger.EndTransaction();
        }

        return newValue;
    }

    public IEditableList<string> CreateNewEditableList(string? parent, string attribute, string? item,
        bool useTransaction)
    {
        if (useTransaction)
        {
            WorldModel.UndoLogger.StartTransaction(string.Format("Set '{0}' {1} to '{2}'", parent, attribute, item));
        }

        var element = parent == null ? null : WorldModel.Elements.Get(parent);

        var newList = new QuestList<string>();

        if (item != null)
        {
            newList.Add(item);
        }

        if (element != null)
        {
            element.Fields.Set(attribute, newList);

            // setting an element field will clone the value, so we want to return the new list
            newList = element.Fields.GetAsType<QuestList<string>>(attribute)!;
        }

        var newValue = new EditableList<string>(this, newList);

        if (useTransaction)
        {
            WorldModel.UndoLogger.EndTransaction();
        }

        return newValue;
    }

    /// <summary>
    /// If the element gets this list from a type, copies it onto the element so it can be edited
    /// there, and returns the copy. Otherwise returns the list as it is. Call it inside the same
    /// transaction as the edit, so one Undo takes back both and the element inherits the type's
    /// list again (#3257).
    /// </summary>
    public IEditableList<string> EnsureLocalList(IEditorData data, string attribute, IEditableList<string> list)
    {
        RequireTransaction();
        if (!IsInheritedAttribute(data, attribute))
        {
            return list;
        }

        var copy = new QuestList<string>();
        foreach (var item in list.ItemsList)
        {
            copy.Add(item.Value);
        }

        data.SetAttribute(attribute, copy);
        return (IEditableList<string>)data.GetAttribute(attribute)!;
    }

    /// <summary>
    /// <see cref="EnsureLocalList"/> for an edit to one item, given by its key in
    /// <paramref name="list"/>. Returns that item's key in the list to edit, as a copy's items
    /// have keys of their own.
    /// </summary>
    public (IEditableList<string> List, string Key) EnsureLocalList(IEditorData data, string attribute,
        IEditableList<string> list, string key)
    {
        var index = list.ItemsList.Select(i => i.Key).ToList().IndexOf(key);
        if (index < 0)
        {
            throw new ArgumentException($"Key '{key}' not found", nameof(key));
        }

        var local = EnsureLocalList(data, attribute, list);
        return (local, local.ItemsList.ElementAt(index).Key);
    }

    /// <summary>
    /// The dictionary version of <see cref="EnsureLocalList"/>.
    /// </summary>
    public IEditableDictionary<string> EnsureLocalDictionary(IEditorData data, string attribute,
        IEditableDictionary<string> dictionary)
    {
        RequireTransaction();
        if (!IsInheritedAttribute(data, attribute))
        {
            return dictionary;
        }

        var copy = new QuestDictionary<string>();
        foreach (var kvp in dictionary.Items)
        {
            copy.Add(kvp.Key, kvp.Value.Value);
        }

        data.SetAttribute(attribute, copy);
        return (IEditableDictionary<string>)data.GetAttribute(attribute)!;
    }

    // Without one, the copy onto the element isn't recorded, and Undo can't take it back (#3257)
    private void RequireTransaction()
    {
        if (!WorldModel.UndoLogger.InTransaction)
        {
            throw new InvalidOperationException("Copying an inherited value onto an element needs a transaction");
        }
    }

    private static bool IsInheritedAttribute(IEditorData data, string attribute)
    {
        if (data is not IEditorDataExtendedAttributeInfo extended)
        {
            return false;
        }

        var attrInfo = extended.GetAttributeData().FirstOrDefault(a => a.AttributeName == attribute);
        return attrInfo is {IsInherited: true} or {IsDefaultType: true};
    }

    public IEditableDictionary<string> CreateNewEditableStringDictionary(string? parent, string attribute, string? key,
        string item, bool useTransaction)
    {
        if (useTransaction)
        {
            WorldModel.UndoLogger.StartTransaction(string.Format("Set '{0}' {1} to '{2}'", parent, attribute, item));
        }

        var element = parent == null ? null : WorldModel.Elements.Get(parent);

        var newDictionary = new QuestDictionary<string>();

        if (key != null)
        {
            newDictionary.Add(key, item);
        }

        if (element != null)
        {
            element.Fields.Set(attribute, newDictionary);

            // setting an element field will clone the value, so we want to return the new dictionary
            newDictionary = element.Fields.GetAsType<QuestDictionary<string>>(attribute)!;
        }

        var newValue = new EditableDictionary<string>(this, newDictionary);

        if (useTransaction)
        {
            WorldModel.UndoLogger.EndTransaction();
        }

        return newValue;
    }

    public IEditableDictionary<IEditableScripts> CreateNewEditableScriptDictionary(string? parent, string attribute,
        string? key, IEditableScripts script, bool useTransaction)
    {
        if (useTransaction)
        {
            WorldModel.UndoLogger.StartTransaction(string.Format("Set '{0}' {1} to '{2}'", parent, attribute,
                script.DisplayString()));
        }

        var element = parent == null ? null : WorldModel.Elements.Get(parent);

        var newDictionary = new QuestDictionary<IScript>();

        if (key != null)
        {
            newDictionary.Add(key, (IScript) script.GetUnderlyingValue()!);
        }

        if (element != null)
        {
            element.Fields.Set(attribute, newDictionary);

            // setting an element field will clone the value, so we want to return the new dictionary
            newDictionary = element.Fields.GetAsType<QuestDictionary<IScript>>(attribute)!;
        }

        var newValue = (IEditableDictionary<IEditableScripts>) WrapValue(newDictionary);

        if (useTransaction)
        {
            WorldModel.UndoLogger.EndTransaction();
        }

        return newValue;
    }

    public void MakeScriptDictionaryEditable(string parent, string attribute)
    {
        var element = WorldModel.Elements.Get(parent);
        var existing = element.Fields.GetAsType<QuestDictionary<IScript>>(attribute);
        if (existing == null)
        {
            return;
        }

        WorldModel.UndoLogger.StartTransaction($"Copy {attribute} to {parent}");
        try
        {
            var newDict = new QuestDictionary<IScript>();
            foreach (var kvp in existing)
            {
                newDict.Add(kvp.Key, (IScript) kvp.Value.Clone());
            }

            element.Fields.Set(attribute, newDict);
        }
        finally
        {
            WorldModel.UndoLogger.EndTransaction();
        }
    }

    public IEditableObjectReference CreateNewEditableObjectReference(string parent, string attribute,
        bool useTransaction)
    {
        if (useTransaction)
        {
            WorldModel.UndoLogger.StartTransaction(string.Format("Set '{0}' {1} to object", parent, attribute));
        }

        var element = WorldModel.Elements.Get(parent);

        if (attribute != "parent")
        {
            // Point to itself as a sensible default
            element.Fields.Set(attribute, element);
        }

        if (useTransaction)
        {
            WorldModel.UndoLogger.EndTransaction();
        }

        return new EditableObjectReference(this, element, element, attribute);
    }

    private IEnumerable<Element> GetElements(string elementType)
    {
        var t = WorldModel.GetElementTypeForTypeString(elementType);
        return WorldModel.Elements.GetElements(t).Where(e => e.Name != null);
    }

    public IEnumerable<string> GetElementNames(string elementType)
    {
        return GetElements(elementType).Select(e => e.Name);
    }

    // The game's own timers, leaving out any that a library defines, as the object and exit
    // pickers do.
    public IEnumerable<string> GetTimerNames()
    {
        return GetElements("timer").Where(e => !e.MetaFields[MetaFieldDefinitions.Library]).Select(e => e.Name);
    }

    public IEnumerable<string> GetAddableTypeNames()
    {
        return GetElementNames("type").Where(t => !IsDefaultTypeName(t));
    }

    public object? GetElementDataAttribute(string elementName, string attribute)
    {
        var element = WorldModel.Elements.Get(elementName);
        return element.Fields.Get(attribute);
    }

    public string? GetObjectType(string element)
    {
        if (!WorldModel.Elements.ContainsKey(element))
        {
            return null;
        }

        return WorldModel.GetTypeStringForObjectType(WorldModel.Elements.Get(element).Type);
    }

    private IEnumerable<Element> GetObjectNamesInternal(string objectType, string? parent = null,
        bool includeAnonymous = false)
    {
        var t = WorldModel.GetObjectTypeForTypeString(objectType);
        var result = WorldModel.Elements.GetElements(ElementType.Object).Where(e => e.Type == t && e.Name != null);
        if (parent != null)
        {
            result = result.Where(e => e.Parent != null && e.Parent.Name == parent);
        }

        if (!includeAnonymous)
        {
            result = result.Where(e => !e.Fields[FieldDefinitions.Anonymous]);
        }

        return result.OrderBy(e => e.MetaFields[MetaFieldDefinitions.SortIndex]);
    }

    public IEnumerable<string> GetObjectNames(string objectType, string? parent = null, bool includeAnonymous = false)
    {
        return GetObjectNamesInternal(objectType, parent, includeAnonymous).Select(e => e.Name);
    }

    public IEnumerable<string> GetObjectNames(string objectType, bool includeLibraryObjects, string? parent = null,
        bool includeAnonymous = false)
    {
        if (includeLibraryObjects)
        {
            return GetObjectNames(objectType, parent);
        }

        return GetObjectNamesInternal(objectType, parent, includeAnonymous)
            .Where(o => !o.MetaFields[MetaFieldDefinitions.Library]).Select(o => o.Name);
    }

    public IDictionary<string, string> GetVerbProperties()
    {
        // get all verbs

        var verbElements = WorldModel.Elements.GetElements(ElementType.Object)
            .Where(e =>
                e.Type == ObjectType.Command
                && e.Fields.GetAsType<bool>("isverb")
                && e.Fields.GetString("property") != null);

        // return a dictionary where key=verb property, value=verb pattern (if verb has a simple pattern)
        // e.g. eat=eat; drink=drink; lookin=look in

        var result = new Dictionary<string, string>();
        foreach (var verb in verbElements)
        {
            // verbElements only includes verbs with a property
            var verbProperty = verb.Fields[FieldDefinitions.Property]!;
            var pattern = verb.Fields.Get(FieldDefinitions.Pattern.Property);
            var displayName = pattern is EditorCommandPattern simplePattern ? simplePattern.Pattern : verbProperty;
            result[verbProperty] = FriendlyVerbDisplayName(displayName);
        }

        return result;
    }

    private string FriendlyVerbDisplayName(string input)
    {
        var verbs = input.Split([";", "; "], StringSplitOptions.None);
        var result = string.Empty;
        foreach (var verb in verbs)
        {
            var verbToAdd = verb.EndsWith(" #object#") ? verb.Substring(0, verb.Length - 9) : verb;
            if (result.Length > 0)
            {
                result += "; ";
            }

            result += verbToAdd.Trim();
        }

        return result;
    }

    public bool IsDefaultTypeName(string elementType)
    {
        return elementType == "defaultverb" || WorldModel.IsDefaultTypeName(elementType);
    }

    public ValidationResult AddInheritedTypeToElement(string elementName, string typeName, bool useTransaction)
    {
        var element = WorldModel.Elements.Get(elementName);
        var type = WorldModel.Elements.Get(ElementType.ObjectType, typeName);

        if (element.ElemType == ElementType.ObjectType &&
            (element == type || type.Fields.InheritsTypeRecursive(element)))
        {
            return new ValidationResult {Valid = false, Message = ValidationMessage.CircularTypeReference};
        }

        if (useTransaction)
        {
            WorldModel.UndoLogger.StartTransaction(string.Format("Add type '{0}' to '{1}'", typeName, elementName));
        }

        element.Fields.AddTypeUndoable(type);

        if (useTransaction)
        {
            WorldModel.UndoLogger.EndTransaction();
        }

        return new ValidationResult {Valid = true};
    }

    public void RemoveInheritedTypeFromElement(string elementName, string typeName, bool useTransaction)
    {
        if (useTransaction)
        {
            WorldModel.UndoLogger.StartTransaction(string.Format("Remove type '{0}' from '{1}'", typeName,
                elementName));
        }

        var element = WorldModel.Elements.Get(elementName);
        var type = WorldModel.Elements.Get(ElementType.ObjectType, typeName);
        element.Fields.RemoveTypeUndoable(type);

        if (useTransaction)
        {
            WorldModel.UndoLogger.EndTransaction();
        }
    }

    // What's still set for a feature after it's turned off. A feature ticked on an object
    // (feature_container) covers that object; one ticked on the game (feature_asktell) covers every
    // object, since its tabs appear on all of them. With onlyThisElement, just the given element is
    // checked, against every tab for the feature that it has.
    public List<FeatureLeftovers> GetFeatureLeftovers(string elementKey, string featureAttribute,
        bool onlyThisElement = false)
    {
        var gameWide = !onlyThisElement && elementKey == WorldModel.Game.Name;
        var elements = gameWide ? WorldModel.Objects : [WorldModel.Elements.Get(elementKey)];
        var result = new List<FeatureLeftovers>();

        foreach (var element in elements)
        {
            var editorName = GetElementEditorName(element.Name);
            if (editorName == null)
            {
                continue;
            }

            var leftovers = GetEditorDefinition(editorName).Tabs.Values
                .OfType<EditorTab>()
                .Where(t => t.FeatureAttribute == featureAttribute && (onlyThisElement || t.IsGameFeature == gameWide))
                .Select(t => t.GetLeftovers(element))
                .OfType<FeatureLeftovers>()
                .ToList();

            if (leftovers.Count > 0)
            {
                result.Add(new FeatureLeftovers(element.Name,
                    [.. leftovers.SelectMany(l => l.Types).Distinct()],
                    [.. leftovers.SelectMany(l => l.Attributes).Distinct()],
                    [.. leftovers.SelectMany(l => l.Labels).Distinct()]));
            }
        }

        return result;
    }

    // Removes the leftovers' types and attributes, as part of the caller's transaction.
    public void RemoveFeatureLeftovers(IEnumerable<FeatureLeftovers> leftovers)
    {
        foreach (var leftover in leftovers)
        {
            var element = WorldModel.Elements.Get(leftover.ElementKey);
            foreach (var typeName in leftover.Types)
            {
                element.Fields.RemoveTypeUndoable(WorldModel.Elements.Get(ElementType.ObjectType, typeName));
            }

            foreach (var attribute in leftover.Attributes)
            {
                element.Fields.RemoveField(attribute);
            }
        }
    }

    // A dropdowntypes control's types to offer the element: all but its <hiddentypes> (a retired
    // theme), which are offered only to an element that already has one, so it can see and change it.
    public List<string> GetOfferedDropdownTypes(string elementKey, IEditorControl control)
    {
        var hidden = (control.GetListString("hiddentypes") ?? []).ToHashSet();
        return [.. (control.GetDictionary("types") ?? new Dictionary<string, string>()).Keys
            .Where(t => !hidden.Contains(t) || DoesElementInheritType(elementKey, t))];
    }

    // For a dropdowntypes control with <previews/> (the game's Theme): the look of each of its
    // types, from the attributes it sets, for the editor to draw. A colour the type leaves unset is
    // null, which means the player's own (v2's) light or dark one.
    public List<DropdownTypePreview> GetDropdownTypePreviews(IEditorControl control)
    {
        if (!control.GetBool("previews"))
        {
            return [];
        }

        string? Value(Element? type, string attribute)
        {
            var value = type?.Fields.GetString(attribute)?.Trim();
            return string.IsNullOrEmpty(value) ? null : value;
        }

        var result = new List<DropdownTypePreview>();
        foreach (var typeName in (control.GetDictionary("types") ?? new Dictionary<string, string>()).Keys)
        {
            Element? type = null;
            if (typeName != "*" && !WorldModel.Elements.TryGetValue(ElementType.ObjectType, typeName, out type))
            {
                continue;
            }

            var background = Value(type, "defaultbackground");
            var darkBackground = Value(type, "darkbackground");
            result.Add(new DropdownTypePreview(
                typeName,
                Value(type, "defaultfont"),
                background,
                background == null ? null : Value(type, "defaultforeground") ?? "Black",
                background == null ? Value(type, "accentcolour") : Value(type, "defaultlinkforeground") ?? "Blue",
                darkBackground,
                darkBackground == null ? null : Value(type, "darkforeground"),
                darkBackground == null ? null : Value(type, "darklinkforeground") ?? Value(type, "darkaccentcolour")));
        }

        return result;
    }

    // For a dropdowntypes control with <resetoverrides/> (the game's Theme): the element's own
    // values that choosing a type clears, so the type's look isn't hidden by options chosen under
    // another. That's every attribute any of the control's types sets, and those in its
    // <resetattributes> list, which no type sets yet but which would clash with one (a margin or
    // menu colour, say). Empty for any other control.
    public List<string> GetDropdownTypeOverrides(string elementKey, IEditorControl control)
    {
        if (!control.GetBool("resetoverrides"))
        {
            return [];
        }

        var scope = (control.GetDictionary("types") ?? new Dictionary<string, string>()).Keys
            .Where(k => k != "*")
            .Select(t => WorldModel.Elements.TryGetValue(ElementType.ObjectType, t, out var type) ? type : null)
            .OfType<Element>()
            .SelectMany(t => t.Fields.GetAttributeNames(true))
            .Concat(control.GetListString("resetattributes") ?? [])
            .Where(a => a != "name" && a != "elementtype")
            .ToHashSet();

        return [.. WorldModel.Elements.Get(elementKey).Fields.GetAttributeNames(false).Where(scope.Contains)];
    }

    // Sets which of a dropdowntypes control's types the element inherits, in one undo step, and
    // clears what GetDropdownTypeOverrides finds. Choosing the type the element already has just
    // clears them, which is how the Theme's Reset button works. Returns the attributes it removed.
    public SetDropdownTypeResult SetDropdownType(string elementKey, IEditorControl control, string selectedType)
    {
        const string noType = "*";
        var typeNames = (control.GetDictionary("types") ?? new Dictionary<string, string>()).Keys
            .Where(k => k != noType)
            .ToList();

        if (selectedType != noType && !typeNames.Contains(selectedType))
        {
            return new SetDropdownTypeResult(false, $"Unknown type '{selectedType}'", []);
        }

        var element = WorldModel.Elements.Get(elementKey);
        var reset = GetDropdownTypeOverrides(elementKey, control);

        WorldModel.UndoLogger.StartTransaction(string.Format("Set type of '{0}'", elementKey));
        try
        {
            foreach (var typeName in typeNames.Where(t => DoesElementInheritType(elementKey, t)))
            {
                RemoveInheritedTypeFromElement(elementKey, typeName, false);
            }

            if (selectedType != noType)
            {
                var result = AddInheritedTypeToElement(elementKey, selectedType, false);
                if (!result.Valid)
                {
                    return new SetDropdownTypeResult(false, result.Message.ToString(), []);
                }
            }

            foreach (var attribute in reset)
            {
                element.Fields.RemoveField(attribute);
            }
        }
        finally
        {
            WorldModel.UndoLogger.EndTransaction();
        }

        return new SetDropdownTypeResult(true, null, reset);
    }

    public bool DoesElementInheritType(string elementName, string typeName)
    {
        var element = WorldModel.Elements.Get(elementName);
        var type = WorldModel.Elements.Get(ElementType.ObjectType, typeName);
        return element.Fields.InheritsType(type);
    }

    public void CreateNewObject(string name, string? parent, string? alias)
    {
        WorldModel.UndoLogger.StartTransaction(string.Format("Create object '{0}'", name));
        CreateNewObject(name, parent, "editor_object", alias);
        WorldModel.UndoLogger.EndTransaction();
    }

    // A Text Adventure dialogue page (see CorePages.aslx) is an ordinary object plus the
    // "dialoguepage" inherited type. Gamebook games have no such type - their pages are
    // plain objects - so this degrades to CreateNewObject there.
    public void CreateNewPage(string name, string? parent, string? alias)
    {
        WorldModel.UndoLogger.StartTransaction(string.Format("Create page '{0}'", name));
        CreateNewObject(name, parent, "editor_object", alias);
        if (WorldModel.Elements.ContainsKey(ElementType.ObjectType, "dialoguepage"))
        {
            WorldModel.Elements.Get(ElementType.Object, name).Fields.AddTypeUndoable(
                WorldModel.Elements.Get(ElementType.ObjectType, "dialoguepage"));
        }
        WorldModel.UndoLogger.EndTransaction();
    }

    public bool IsDialoguePage(string elementName)
    {
        return WorldModel.Elements.ContainsKey(ElementType.Object, elementName) &&
               IsDialoguePage(WorldModel.Elements.Get(ElementType.Object, elementName));
    }

    private bool IsDialoguePage(Element o)
    {
        return o.Type == ObjectType.Object &&
               WorldModel.Elements.ContainsKey(ElementType.ObjectType, "dialoguepage") &&
               o.Fields.InheritsTypeRecursive(WorldModel.Elements.Get(ElementType.ObjectType, "dialoguepage"));
    }

    public bool IsRoom(string elementName)
    {
        return WorldModel.Elements.ContainsKey(ElementType.Object, elementName) &&
               IsRoom(WorldModel.Elements.Get(ElementType.Object, elementName));
    }

    private bool IsRoom(Element o)
    {
        return o.Type == ObjectType.Object && o.Fields.GetAsType<bool>("isroom");
    }

    public void CreateNewRoom(string name, string? parent, string? alias)
    {
        WorldModel.UndoLogger.StartTransaction(string.Format("Create room '{0}'", name));
        CreateNewObject(name, parent, "editor_room", alias);
        WorldModel.UndoLogger.EndTransaction();
    }

    /// <summary>
    /// Makes a new room beside fromRoom (with the same parent) and an exit to it in a direction,
    /// and the exit back if inverseAlias is given, as one Undo: the Exits tab's "a new room" and,
    /// later, the map's. Returns the new exit's key.
    /// </summary>
    public string CreateRoomWithExit(string fromRoom, string newRoom, string alias, string type,
        string? inverseAlias, string? inverseType)
    {
        var parent = WorldModel.Elements.Get(ElementType.Object, fromRoom).Parent?.Name;
        WorldModel.UndoLogger.StartTransaction($"Create room '{newRoom}' {alias} of {fromRoom}");
        try
        {
            CreateNewObject(newRoom, parent, "editor_room", null);
            var exit = CreateNewExitInternal(fromRoom, newRoom, alias, false, type, false);
            if (inverseAlias != null && inverseType != null)
            {
                CreateNewExitInternal(newRoom, fromRoom, inverseAlias, false, inverseType, false);
            }

            SizeRoomThroughInOrOut(fromRoom, newRoom, type);
            return exit;
        }
        finally
        {
            WorldModel.UndoLogger.EndTransaction();
        }
    }

    // The map puts a room an in or out exit leads to centred on the same square as the room it's
    // from (Grid_CalculateMapCoordinates), so a new one the same size would hide it. So the room
    // "in" goes to is made smaller, a square in from each side, and the room grows to fit it if it
    // has to (it's only a whole number of squares, at least 1); the room "out" goes to is made
    // bigger, a square out from each side.
    private void SizeRoomThroughInOrOut(string fromRoom, string newRoom, string type)
    {
        var from = GetEditorData(fromRoom)!;
        var to = GetEditorData(newRoom)!;
        foreach (var attribute in new[] { "grid_width", "grid_length" })
        {
            var size = (int)Math.Round(ExitPairs.Number(from.GetAttribute(attribute)) ?? 1);
            if (type == "indirection")
            {
                if (size < 3)
                {
                    from.SetAttribute(attribute, 3);
                    size = 3;
                }

                SetSize(to, attribute, size - 2);
            }
            else if (type == "outdirection")
            {
                SetSize(to, attribute, size + 2);
            }
        }

        static void SetSize(IEditorData room, string attribute, int size)
        {
            if (ExitPairs.Number(room.GetAttribute(attribute)) != size)
            {
                room.SetAttribute(attribute, size);
            }
        }
    }

    public string CreateNewExit(string parent)
    {
        return CreateNewAnonymousObject(parent, "exit", ObjectType.Exit);
    }

    public string CreateNewExit(string parent, string? to, string alias, string type, bool lookonly)
    {
        return CreateNewExitInternal(parent, to, alias, true, type, lookonly);
    }

    public string CreateNewExitInternal(string parent, string? to, string alias, bool useTransaction, string type,
        bool lookonly)
    {
        if (to == null && lookonly)
        {
            return CreateNewAnonymousObject(parent, "exit", ObjectType.Exit, [type],
                new Dictionary<string, object>
                {
                    {"to", WorldModel.Elements.Get(parent)},
                    {"alias", alias},
                    {"lookonly", lookonly},
                    {"look", ""}
                }, useTransaction);
        }

        return CreateNewAnonymousObject(parent, "exit", ObjectType.Exit, [type],
            new Dictionary<string, object>
            {
                // Only a look-only exit can be created without a destination
                {"to", WorldModel.Elements.Get(to!)},
                {"alias", alias}
            }, useTransaction);
    }

    public string CreateNewExit(string parent, string to, string alias, string inverseAlias, string type,
        string inverseType, bool lookonly = false)
    {
        WorldModel.UndoLogger.StartTransaction(string.Format("Create two-way exit {0} to {1}", parent, to));
        var result = CreateNewExitInternal(parent, to, alias, false, type, lookonly);
        CreateNewExitInternal(to, parent, inverseAlias, false, inverseType, lookonly);
        WorldModel.UndoLogger.EndTransaction();

        return result;
    }

    public string CreateNewTurnScript(string parent)
    {
        return CreateNewAnonymousObject(parent, "turn script", ObjectType.TurnScript);
    }

    public string CreateNewCommand(string? parent)
    {
        return CreateNewAnonymousObject(parent, "command", ObjectType.Command);
    }

    public string CreateNewVerb(string? parent, bool useTransaction)
    {
        return CreateNewAnonymousObject(parent, "command", ObjectType.Command,
            ["defaultverb"],
            new Dictionary<string, object> {{"isverb", true}},
            useTransaction);
    }

    private string CreateNewAnonymousObject(string? parent, string typeName, ObjectType type,
        IList<string>? initialTypes = null, IDictionary<string, object>? initialFields = null, bool useTransaction = true)
    {
        string desc;
        Element? parentEl;
        if (parent != null)
        {
            desc = string.Format("Create new {0} in '{1}'", typeName, parent);
            parentEl = WorldModel.Elements.Get(ElementType.Object, parent);
        }
        else
        {
            desc = string.Format("Create new {0}", typeName);
            parentEl = null;
        }

        if (useTransaction)
        {
            WorldModel.UndoLogger.StartTransaction(desc);
        }

        var newObject = WorldModel.ObjectFactory.CreateObject(type, initialTypes, initialFields);
        newObject.Parent = parentEl;
        newObject.Fields[FieldDefinitions.Anonymous] = true;

        if (useTransaction)
        {
            WorldModel.UndoLogger.EndTransaction();
        }

        return newObject.Name;
    }

    private void CreateNewObject(string name, string? parent, string editorType, string? alias)
    {
        var newObject = WorldModel.GetElementFactory(ElementType.Object).Create(name);
        if (parent != null)
        {
            newObject.Parent = WorldModel.Elements.Get(ElementType.Object, parent);
        }

        if (!string.IsNullOrEmpty(alias))
        {
            newObject.Fields[FieldDefinitions.Alias] = alias;
        }

        if (WorldModel.Elements.ContainsKey(ElementType.ObjectType, editorType))
        {
            newObject.Fields.AddTypeUndoable(WorldModel.Elements.Get(ElementType.ObjectType, editorType));
        }
    }

    private string CreateNewElement(ElementType type, string typeName, string? elementName, string? parent = null,
        IDictionary<string, object>? initialFields = null, Action<Element>? afterCreate = null)
    {
        WorldModel.UndoLogger.StartTransaction(string.Format("Create {0} '{1}'", typeName, elementName));
        Element newElement;

        if (elementName != null)
        {
            newElement = WorldModel.GetElementFactory(type).Create(elementName);
        }
        else
        {
            newElement = WorldModel.GetElementFactory(type).Create();
            newElement.Fields[FieldDefinitions.Anonymous] = true;
        }

        if (parent != null)
        {
            newElement.Parent = WorldModel.Elements.Get(parent);
        }

        if (initialFields != null)
        {
            foreach (var field in initialFields)
            {
                newElement.Fields.Set(field.Key, field.Value);
            }
        }

        afterCreate?.Invoke(newElement);

        WorldModel.UndoLogger.EndTransaction();

        return newElement.Name;
    }

    public void CreateNewFunction(string name)
    {
        CreateNewElement(ElementType.Function, "function", name);
    }

    public void CreateNewTimer(string name)
    {
        CreateNewElement(ElementType.Timer, "timer", name,
            initialFields: new Dictionary<string, object> {{"interval", 1}});
    }

    public void CreateNewWalkthrough(string name, string? parent)
    {
        CreateNewElement(ElementType.Walkthrough, "walkthrough", name, parent);
    }

    // A walkthrough with steps already, as one undo step: the editor Preview's Save as walkthrough.
    // seed is the random seed the Preview's game started with, or null to use the parent's.
    public void CreateNewWalkthrough(string name, string? parent, IEnumerable<string> steps, int? seed)
    {
        if (parent != null && !IsWalkthrough(parent))
        {
            throw new InvalidOperationException($"The game has no walkthrough called \"{parent}\"");
        }

        var fields = new Dictionary<string, object> { { "steps", new QuestList<string>(steps) } };
        if (seed != null)
        {
            fields.Add("seed", seed.Value);
        }

        CreateNewElement(ElementType.Walkthrough, "walkthrough", name, parent, fields);
    }

    // content is the library's file, when the caller has it: a library the author has just
    // uploaded isn't available to the engine until the game reloads.
    public string CreateNewIncludedLibrary(string filename, byte[]? content = null)
    {
        return CreateNewElement(ElementType.IncludedLibrary, "included library", null,
            initialFields: new Dictionary<string, object> {{"filename", filename}},
            afterCreate: newElement =>
            {
                // A language library has to load before Core.aslx: Core's commands take their
                // patterns from the language templates as Core loads, so a language library
                // included after it only translates some of the game.
                if (!IsLanguageLibrary(filename, content))
                {
                    return;
                }

                var core = WorldModel.Elements.GetElements(ElementType.IncludedLibrary)
                    .FirstOrDefault(e => e != newElement && IsCoreLibrary(e.Fields[FieldDefinitions.Filename]));
                if (core != null)
                {
                    WorldModel.MoveElementBefore(newElement, core);
                }
            });
    }

    private static bool IsCoreLibrary(string? filename) =>
        string.Equals(filename, "Core.aslx", StringComparison.OrdinalIgnoreCase) ||
        string.Equals(filename, "GamebookCore.aslx", StringComparison.OrdinalIgnoreCase);

    // Whether a library defines the LanguageId template, as every language library does.
    private bool IsLanguageLibrary(string filename, byte[]? content)
    {
        try
        {
            using var stream = content != null ? new MemoryStream(content) : WorldModel.GetLibraryStream(filename);
            using var reader = XmlReader.Create(stream, new XmlReaderSettings {DtdProcessing = DtdProcessing.Prohibit});
            reader.MoveToContent();
            if (reader.Name != "library")
            {
                return false;
            }

            var depth = reader.Depth;
            while (reader.Read())
            {
                if (reader.NodeType == XmlNodeType.Element && reader.Depth == depth + 1 &&
                    reader.Name == "template" && reader.GetAttribute("name") == "LanguageId")
                {
                    return true;
                }
            }
        }
        catch (Exception)
        {
            // A library that can't be read or parsed fails when the game reloads, which reports
            // the problem properly; here it's just not a language library.
        }

        return false;
    }

    public string CreateNewTemplate(string name)
    {
        WorldModel.UndoLogger.StartTransaction(string.Format("Add new template '{0}'", name));
        // Null if a base template (one defined in the game file itself) already has this name -
        // CanAddTemplate checks for that
        var newTemplate = WorldModel.AddNewTemplate(name)!;
        newTemplate.Fields[FieldDefinitions.Anonymous] = true;
        WorldModel.UndoLogger.EndTransaction();
        return newTemplate.Name;
    }

    public void CreateNewDynamicTemplate(string name)
    {
        CreateNewElement(ElementType.DynamicTemplate, "dynamic template", name,
            initialFields: new Dictionary<string, object> {{"text", ""}});
    }

    public void CreateNewType(string name)
    {
        CreateNewElement(ElementType.ObjectType, "object type", name);
    }

    public string CreateNewJavascript(string src)
    {
        return CreateNewElement(ElementType.Javascript, "javascript", null,
            initialFields: new Dictionary<string, object> {{"src", src}});
    }

    public bool CanMoveElement(string elementKey)
    {
        if (!WorldModel.Elements.ContainsKey(elementKey))
        {
            return false;
        }

        var element = WorldModel.Elements.Get(elementKey);
        return (element.ElemType == ElementType.Object && element.Type != ObjectType.Game)
               || element.ElemType == ElementType.Walkthrough;
    }

    public bool CanMoveElement(string elementKey, string newParentKey)
    {
        if (elementKey == newParentKey)
        {
            return false;
        }

        if (!WorldModel.Elements.ContainsKey(elementKey))
        {
            return false;
        }

        if (newParentKey != "_objects" && newParentKey != "_walkthrough" && !WorldModel.Elements.ContainsKey(newParentKey))
        {
            return false;
        }

        var element = WorldModel.Elements.Get(elementKey);
        if (element.ElemType == ElementType.Object && element.Type != ObjectType.Game)
        {
            if (newParentKey == "_objects")
            {
                // Can always drag an object to the "Objects" header to unset its parent property
                return true;
            }

            if (newParentKey == "_walkthrough")
            {
                return false;
            }

            var newParent = WorldModel.Elements.Get(newParentKey);

            if (newParent.ElemType == ElementType.Object)
            {
                // Can't drag a parent object onto one of its own children
                return !WorldModel.ObjectContains(element, newParent);
            }
        }
        else if (element.ElemType == ElementType.Walkthrough)
        {
            if (newParentKey == "_walkthrough")
            {
                // Can always drag a walkthrough to the "Walkthrough" header to unset its parent
                return true;
            }

            if (newParentKey == "_objects")
            {
                return false;
            }

            var newParent = WorldModel.Elements.Get(newParentKey);

            if (newParent.ElemType == ElementType.Walkthrough)
            {
                // Can't drag a parent walkthrough onto one of its own children
                return !WorldModel.ObjectContains(element, newParent);
            }
        }

        return false;
    }

    public void MoveElement(string elementKey, string newParentKey)
    {
        WorldModel.UndoLogger.StartTransaction(string.Format("Move object '{0}' to '{1}'", elementKey, newParentKey));
        var element = WorldModel.Elements.Get(elementKey);
        var newParent = newParentKey is "_objects" or "_walkthrough" ? null : WorldModel.Elements.Get(newParentKey);
        element.Parent = newParent;
        WorldModel.UndoLogger.EndTransaction();
    }

    public IEnumerable<string>? GetPossibleNewObjectParentsForCurrentSelection(string elementKey)
    {
        return GetPossibleNewParentsForCurrentSelection(elementKey, "object");
    }

    public IEnumerable<string>? GetPossibleNewParentsForCurrentSelection(string elementKey, string elementTypeString)
    {
        // When an object is selected and the user clicks "Add object", we can either create the
        // object as a sub-object of the current selection, or as a sibling of the current object.
        // It could also be created with no parent at all (it's up to the GUI to provide that option).

        var elementType = WorldModel.GetElementTypeForTypeString(elementTypeString);

        if (elementKey == null)
        {
            return null;
        }

        if (!WorldModel.Elements.ContainsKey(elementType, elementKey))
        {
            return null;
        }

        var currentSelection = WorldModel.Elements.Get(elementKey);

        // For the object element type, we can only have parents with object types of object or game
        if (elementType != ElementType.Object || currentSelection.Type == ObjectType.Object ||
            currentSelection.Type == ObjectType.Game)
        {
            var result = new List<string>
            {
                elementKey
            };

            var thisElement = currentSelection;
            while (thisElement.Parent != null)
            {
                result.Add(thisElement.Parent.Name);
                thisElement = thisElement.Parent;
            }

            // return the list with highest ancestor at the top
            result.Reverse();
            return result;
        }

        return null;
    }

    public IEnumerable<string>? GetMovePossibleParents(string elementKey)
    {
        if (!CanMoveElement(elementKey))
        {
            return null;
        }

        var element = WorldModel.Elements.Get(elementKey);

        if (element.ElemType == ElementType.Walkthrough)
        {
            return from possibleParent in WorldModel.Elements.GetElements(ElementType.Walkthrough)
                where possibleParent != element
                      && possibleParent != element.Parent
                      && !WorldModel.ObjectContains(element, possibleParent)
                orderby possibleParent.Name
                select possibleParent.Name;
        }

        return from possibleParent in WorldModel.Elements.GetElements(ElementType.Object)
            where possibleParent != element
                  && possibleParent != element.Parent
                  && possibleParent.Type == ObjectType.Object
                  && !WorldModel.ObjectContains(element, possibleParent)
            orderby possibleParent.Name
            select possibleParent.Name;
    }

    public ValidationResult CanAdd(string name)
    {
        if (WorldModel.Elements.ContainsKey(name))
        {
            return new ValidationResult
            {
                Valid = false, Message = ValidationMessage.ElementAlreadyExists,
                SuggestedName = GetUniqueElementName(name)
            };
        }

        return ValidateElementName(name);
    }

    internal ValidationResult CanRename(Element element, string newName)
    {
        if (EditorStyle == EditorStyle.GameBook && element.Name == "player")
        {
            return new ValidationResult {Valid = false, Message = ValidationMessage.CannotRenamePlayerElement};
        }

        if (WorldModel.Elements.ContainsKey(newName) && WorldModel.Elements.Get(newName) != element)
        {
            return new ValidationResult {Valid = false, Message = ValidationMessage.ElementAlreadyExists};
        }

        return ValidateElementName(newName);
    }

    private ValidationResult ValidateElementName(string name)
    {
        if (string.IsNullOrEmpty(name))
        {
            return new ValidationResult {Valid = false, Message = ValidationMessage.InvalidElementNameEmpty};
        }

        if (!_validNameRegex.IsMatch(name))
        {
            var invalidChars = Regex.Matches(name, "[^\\w ]").Select(m => m.Value).Distinct().ToList();
            return new ValidationResult
            {
                Valid = false, Message = ValidationMessage.InvalidElementName,
                MessageData = FormatInvalidCharacterList(invalidChars)
            };
        }

        if (name.StartsWith(" ") || name.EndsWith(" ") || name.Contains("  "))
        {
            return new ValidationResult {Valid = false, Message = ValidationMessage.InvalidElementNameMultipleSpaces};
        }

        if (_startsWithNumberRegex.IsMatch(name))
        {
            return new ValidationResult {Valid = false, Message = ValidationMessage.InvalidElementNameStartsWithNumber};
        }

        var words = name.Split(' ');
        var keywords = Engine.Utility.ExpressionKeywords;
        foreach (var word in words)
        {
            if (keywords.Contains(word))
            {
                return new ValidationResult {Valid = false, Message = ValidationMessage.InvalidElementNameInvalidWord};
            }
        }

        return new ValidationResult {Valid = true};
    }

    // e.g. ["-"] -> "'-'", ["-", "."] -> "'-' and '.'", ["-", ".", "!"] -> "'-', '.' and '!'"
    private static string FormatInvalidCharacterList(List<string> chars)
    {
        var quoted = chars.Select(c => $"'{c}'").ToList();
        return quoted.Count == 1
            ? quoted[0]
            : string.Join(", ", quoted.Take(quoted.Count - 1)) + " and " + quoted[^1];
    }

    public ValidationResult CanAddTemplate(string name)
    {
        var existingTemplate = WorldModel.TryGetTemplateElement(name);
        bool canAdd;

        // Can always add a template if one doesn't exist with that name already. But if one does exist with that
        // name, we can only add it if it's overriding an existing template specified in a library.
        if (existingTemplate == null)
        {
            canAdd = true;
        }
        else
        {
            canAdd = existingTemplate.MetaFields[MetaFieldDefinitions.Library];
        }

        if (!canAdd)
        {
            return new ValidationResult {Valid = false, Message = ValidationMessage.ElementAlreadyExists};
        }

        return new ValidationResult {Valid = true};
    }

    public void DeleteElement(string elementKey, bool useTransaction)
    {
        if (useTransaction)
        {
            WorldModel.UndoLogger.StartTransaction(string.Format("Delete '{0}'", elementKey));
        }

        var element = WorldModel.Elements.Get(elementKey);
        WorldModel.GetElementFactory(element.ElemType).DestroyElement(element.Name);
        if (useTransaction)
        {
            WorldModel.UndoLogger.EndTransaction();
        }
    }

    public bool IsVerbAttribute(string attributeName)
    {
        attributeName = attributeName.Trim();
        return WorldModel.Elements.GetElements(ElementType.Object).Any(e =>
            e.Fields.GetAsType<bool>("isverb") && e.Fields.GetString("property") == attributeName);
    }

    public bool ElementExists(string elementKey)
    {
        return WorldModel.Elements.ContainsKey(elementKey);
    }

    public void CopyElements(IEnumerable<string> elementNames)
    {
        _clipboardElements = (from name in elementNames select WorldModel.Elements.Get(name)).ToList();

        var first = true;

        foreach (var e in _clipboardElements)
        {
            if (first)
            {
                _clipboardElementType = e.ElemType;
                first = false;
            }
            else
            {
                if (_clipboardElementType != e.ElemType)
                {
                    throw new InvalidOperationException("Cannot mix element types in the clipboard");
                }
            }
        }

        _lastelementscutout = false;
    }

    public string? PasteElements(string parentName)
    {
        if (!CanPaste(parentName))
        {
            return null;
        }

        string? lastPastedElement = null;

        var parent = GetPasteParent(parentName);
        var previousCutOut = _lastelementscutout;

        WorldModel.UndoLogger.StartTransaction("Paste");

        foreach (var e in _clipboardElements)
        {
            Element newElement;
            if (EditorStyle == EditorStyle.TextAdventure)
            {
                newElement = e.Clone(el => true, _lastelementscutout);
            }
            else if (EditorStyle == EditorStyle.GameBook)
            {
                newElement = e.Clone(el => el.Name != "player", _lastelementscutout);
            }
            else
            {
                throw new NotImplementedException("Paste not implemented for this editor type");
            }

            newElement.Parent = parent;
            lastPastedElement = newElement.Name;
        }

        // Paste "completes" a cut by clearing the cut-in-progress flag below - log that as part
        // of this same transaction so Undo puts the clipboard back into its "cut, not yet
        // pasted" state (what GetCutElementKeys/the tree's dimmed styling reflect) instead of
        // leaving it looking like nothing was ever cut. _clipboardElements itself doesn't need
        // its own undo entry - Paste never clears or replaces it, and the displaced-element fix
        // in ElementFactoryBase.CreateInternal already restores the very same Element instances
        // it still references.
        WorldModel.UndoLogger.AddUndoAction(() => new PasteClipboardUndoAction(this, previousCutOut));

        WorldModel.UndoLogger.EndTransaction();

        _lastelementscutout = false;

        return lastPastedElement;
    }

    private class PasteClipboardUndoAction : UndoLogger.IUndoAction
    {
        private readonly EditorController _controller;
        private readonly bool _previousCutOut;

        public PasteClipboardUndoAction(EditorController controller, bool previousCutOut)
        {
            _controller = controller;
            _previousCutOut = previousCutOut;
        }

        public void DoUndo(WorldModel worldModel)
        {
            _controller._lastelementscutout = _previousCutOut;
        }

        public void DoRedo(WorldModel worldModel)
        {
            _controller._lastelementscutout = false;
        }
    }

    public void CutElements(IEnumerable<string> elementNames)
    {
        var previousClipboardElements = _clipboardElements;
        var previousClipboardElementType = _clipboardElementType;
        var previousCutOut = _lastelementscutout;

        WorldModel.UndoLogger.StartTransaction("Cut");
        CopyElements(elementNames);
        _lastelementscutout = true;

        // Cut doesn't touch the world model at all - it only stages the clipboard, and the actual
        // move happens on Paste (see the comment below). Without this, the "Cut" transaction would
        // record no IUndoAction, so UndoLogger.EndTransaction would silently drop it, and an Undo
        // right after a Cut would fall through to whatever real transaction preceded it instead of
        // just cancelling the cut.
        WorldModel.UndoLogger.AddUndoAction(() => new CutClipboardUndoAction(this,
            previousClipboardElements, previousClipboardElementType, previousCutOut,
            _clipboardElements, _clipboardElementType));

        /*
         * The cut out elements should be displayed in gray.
         * Unfortunately, I have not yet been able to do this from the EditorController.cs.
         * (SoonGames)

        foreach (string name in elementNames)
        {
            Element element = m_worldModel.Elements.Get(name);
            element.Fields.Set("forecolor", "color"); // ??? With Set I was only able to change the element name.
        }
        */

        WorldModel.UndoLogger.EndTransaction();
    }

    // Currently cut-but-not-yet-pasted element names, so the frontend can resync its "cut" dimming
    // after an Undo/Redo - those change clipboard state via CutClipboardUndoAction rather than
    // through CutElements/PasteElements directly.
    public IEnumerable<string> GetCutElementKeys()
    {
        return _lastelementscutout && _clipboardElements != null
            ? _clipboardElements.Select(e => e.Name)
            : [];
    }

    private class CutClipboardUndoAction : UndoLogger.IUndoAction
    {
        private readonly List<Element>? _cutElements;
        private readonly ElementType _cutElementType;
        private readonly EditorController _controller;
        private readonly List<Element>? _previousElements;
        private readonly ElementType _previousElementType;
        private readonly bool _previousCutOut;

        public CutClipboardUndoAction(EditorController controller, List<Element>? previousElements,
            ElementType previousElementType, bool previousCutOut, List<Element>? cutElements,
            ElementType cutElementType)
        {
            _controller = controller;
            _previousElements = previousElements;
            _previousElementType = previousElementType;
            _previousCutOut = previousCutOut;
            _cutElements = cutElements;
            _cutElementType = cutElementType;
        }

        public void DoUndo(WorldModel worldModel)
        {
            _controller._clipboardElements = _previousElements;
            _controller._clipboardElementType = _previousElementType;
            _controller._lastelementscutout = _previousCutOut;
        }

        public void DoRedo(WorldModel worldModel)
        {
            _controller._clipboardElements = _cutElements;
            _controller._clipboardElementType = _cutElementType;
            _controller._lastelementscutout = true;
        }
    }

    [MemberNotNullWhen(true, nameof(_clipboardElements))]
    public bool CanPaste(string parentName)
    {
        if (_clipboardElements == null || _clipboardElements.Count == 0)
        {
            return false;
        }

        if (GetPasteTargetType(parentName) != _clipboardElementType)
        {
            return false;
        }

        var parent = GetPasteParent(parentName);
        if (parent == null)
        {
            return true;
        }

        if (parent.MetaFields[MetaFieldDefinitions.Library])
        {
            return false;
        }

        // A cut element is pasted under its own name, replacing the original and everything
        // inside it. Pasting it onto something it contains would parent it to an element that
        // the paste has just replaced, and the room and its contents would be lost on save
        // (#3255). CanMoveElement refuses the same move for drag and drop. A copy gets new
        // names, so pasting it inside the original is fine. The parent can also be a cut element
        // itself, when the clipboard holds a room and an object inside it and the paste target is
        // that object (GetPasteParent then gives the room).
        if (_lastelementscutout &&
            _clipboardElements.Any(clipboardElement =>
                clipboardElement == parent || WorldModel.ObjectContains(clipboardElement, parent)))
        {
            return false;
        }

        return parent.ElemType == _clipboardElementType;
    }

    // The element type that belongs at a tree node (an element or a header), or null when
    // nothing can be pasted there. Without it, anything on the clipboard could be pasted onto
    // any node - e.g. a copied object pasted with a function selected became a new room.
    private ElementType? GetPasteTargetType(string targetKey)
    {
        if (WorldModel.Elements.ContainsKey(targetKey))
        {
            var e = WorldModel.Elements.Get(targetKey);

            // Exits, commands, turn scripts and the game can't contain pasted objects, and
            // GetPasteParent would make anything pasted onto them top-level instead
            if (e.ElemType == ElementType.Object && e.Type != ObjectType.Object)
            {
                return null;
            }

            return e.ElemType;
        }

        foreach (var (type, header) in _elementTreeStructure)
        {
            if (header.Key == targetKey)
            {
                return type;
            }
        }

        return null;
    }

    private Element? GetPasteParent(string parentName)
    {
        if (EditorStyle == EditorStyle.GameBook)
        {
            return null;
        }

        if (WorldModel.Elements.ContainsKey(parentName))
        {
            var e = WorldModel.Elements.Get(parentName);

            // If the selected item is an object or walkthrough, it is valid to paste something
            // as a child of this element

            if (e.ElemType == ElementType.Walkthrough ||
                (e.ElemType == ElementType.Object && e.Type == ObjectType.Object))
            {
                // But don't paste a copy of an object inside itself

                // Only called once CanPaste has found elements on the clipboard
                if (_clipboardElements!.Any(clipboardElement => clipboardElement == e))
                {
                    return e.Parent;
                }

                return e;
            }

            return null;
        }

        return null;
    }

    public bool CanCopy(string elementName)
    {
        if (!ElementExists(elementName))
        {
            return false;
        }

        if (elementName == "game")
        {
            return false;
        }

        if (EditorStyle == EditorStyle.GameBook && elementName == "player")
        {
            return false;
        }

        var e = WorldModel.Elements.Get(elementName);
        return e.ElemType is not (ElementType.IncludedLibrary or ElementType.Javascript or ElementType.Template);
    }

    public bool CanDelete(string elementName)
    {
        if (!ElementExists(elementName))
        {
            return false;
        }

        if (elementName == "game")
        {
            return false;
        }

        if (EditorStyle == EditorStyle.GameBook && elementName == "player")
        {
            return false;
        }

        if (EditorStyle == EditorStyle.GameBook && WorldModel.ObjectContains(WorldModel.Elements.Get(elementName),
                WorldModel.Elements.Get("player")))
        {
            return false;
        }

        var element = WorldModel.Elements.Get(elementName);
        // Engine-shipped libraries (Core.aslx, GamebookCore.aslx, and every per-language file
        // such as English.aslx) can't be deleted — the game can't load without them, and there's
        // no way to re-add one short of recreating the game. A user-uploaded custom library is
        // unaffected and stays deletable.
        if (element.ElemType == ElementType.IncludedLibrary &&
            WorldModel.IsBuiltInLibrary(element.Fields[FieldDefinitions.Filename] ?? string.Empty))
        {
            return false;
        }

        return true;
    }

    [MemberNotNullWhen(true, nameof(_clipboardScripts))]
    public bool CanPasteScript()
    {
        return _clipboardScripts != null && _clipboardScripts.Count > 0;
    }

    internal void SetClipboardScript(IEnumerable<IScript> script)
    {
        // Snapshot the scripts as they are now. Holding the live scripts meant that editing
        // a copied script before pasting it (adding to the body of a copied wait, say)
        // changed what was pasted (#2662). Paste clones again, so each paste is independent.
        _clipboardScripts = [.. script.Select(ScriptFactory.Clone)];
        ScriptClipboardUpdated?.Invoke(this, new ScriptClipboardUpdateEventArgs { HasScript = _clipboardScripts.Count > 0 });
    }

    internal IEnumerable<IScript> GetClipboardScript()
    {
        // Script paste is only offered once scripts have been copied
        return _clipboardScripts!.AsReadOnly();
    }

    public IEnumerable<string> GetPropertyNames()
    {
        return WorldModel.GetAllAttributeNames;
    }

    public IEnumerable<string> GetExpressionEditorNames(string expressionType)
    {
        // Expression template editors always define a description
        return _expressionDefinitions.Values.Where(d => d.ExpressionType == expressionType).Select(d => d.Description!);
    }

    public IEditorDefinition? GetExpressionEditorDefinition(string expression, string expressionType)
    {
        return GetExpressionEditorDefinitionInternal(expression, expressionType);
    }

    private EditorDefinition? GetExpressionEditorDefinitionInternal(string expression, string expressionType)
    {
        // Get the Expression Editor Definition which matches the current expression.
        // e.g. if the expression is "(Got(myobject))", we want to return the Editor
        // Definition which corresponds to "(Got(#object#))" [note: this is turned into a
        // regex by the SimplePattern attribute loader]

        // Initialise only puts definitions with a pattern into _expressionDefinitions
        EditorDefinition? best = null;
        var bestStrength = int.MinValue;
        foreach (var def in _expressionDefinitions.Values)
        {
            if (def.ExpressionType != expressionType || !def.PatternRegex!.IsMatch(expression))
            {
                continue;
            }

            var strength = Engine.Utility.GetMatchStrength(def.PatternRegex, expression);
            if (strength > bestStrength)
            {
                best = def;
                bestStrength = strength;
            }
        }

        return best;
    }

    public IEditorData GetExpressionEditorData(string expression, string expressionType, IEditorData parentData)
    {
        // Callers first check GetExpressionEditorDefinition finds a definition
        return new ExpressionTemplateEditorData(expression,
            GetExpressionEditorDefinitionInternal(expression, expressionType)!, parentData);
    }

    public string? GetNewExpression(string templateName)
    {
        var definitions = from def in _expressionDefinitions.Values
            where def.Description == templateName
            select def;

        var definition = definitions.First();

        return definition.Create;
    }

    public ValidationResult Publish(string? filename,
        IEnumerable<PackageIncludeFile>? includeFiles = null, Stream? outputStream = null)
    {
        string error;
        if (WorldModel.CreatePackage(filename, out error, includeFiles == null
                ? null
                : includeFiles.Select(f => new WorldModel.PackageIncludeFile
                {
                    Filename = f.Filename,
                    Content = f.Content
                }), outputStream))
        {
            return new ValidationResult {Valid = true, Message = ValidationMessage.OK};
        }

        return new ValidationResult {Valid = false, Message = ValidationMessage.ExceptionOccurred, MessageData = error};
    }

    // Feeds the editor's expression-insert helper: built-in engine functions plus every aslx
    // Function element — the game's own, plus any from included libraries (both the always-
    // embedded Core/English libraries and ones the author added, e.g. DiceRoll from
    // CoreCombat.aslx). Unlike GetObjectNames() and friends, library elements are deliberately
    // NOT filtered out here: a library function is exactly as callable as a game-authored one
    // (WorldModel.Procedure() doesn't distinguish them), and both consumers of this list
    // (ExpressionInput's popover, ScriptEditor's Call-function picker) are typeahead-filtered,
    // so a larger pool isn't the UX problem a flat unfiltered dropdown would make it. IsLibrary
    // lets those consumers group game-authored functions ahead of library/built-in ones, since
    // a game's own functions are the more likely thing an author wants to call.
    public IEnumerable<(string Name, string[] Parameters, bool IsUserDefined, bool IsLibrary)> GetExpressionFunctions()
    {
        var builtIn = WorldModel.GetBuiltInFunctionSignatures()
            .Select(f => (f.Name, f.Parameters, IsUserDefined: false, IsLibrary: false));

        var userFunctions = WorldModel.Elements.GetElements(ElementType.Function)
            // A freshly-created function has no ParamNames field set yet (only populated by the
            // aslx <function parameters="..."> loader), so Fields[...] is null until the user
            // adds a parameter.
            .Select(e => (e.Name, e.Fields[FieldDefinitions.ParamNames]?.ToArray() ?? [], IsUserDefined: true,
                IsLibrary: e.MetaFields[MetaFieldDefinitions.Library]));

        return builtIn.Concat(userFunctions).OrderBy(f => f.Name, StringComparer.Ordinal);
    }

    public static Dictionary<string, TemplateData> GetAvailableTemplates()
    {
        var resources = WorldModel.GetEmbeddedResources()
            .Where(name => name.StartsWith("QuestViva.Engine.Core.Templates") && name.EndsWith(".template"));

        var templates = new Dictionary<string, TemplateData>();

        foreach (var resource in resources)
        {
            AddTemplateData(templates, resource);
        }

        return templates;
    }

    private static void AddTemplateData(Dictionary<string, TemplateData> templates, string resourceName)
    {
        // Default to the stem of the resource name (e.g. "Dansk" from "QuestViva.Engine.Core.Templates.Dansk.template")
        var stem = resourceName[(resourceName.LastIndexOf('.', resourceName.Length - ".template".Length - 1) + 1)..^".template".Length];
        var templateName = stem;
        var templateEditorStyle = EditorStyle.TextAdventure;

        // resourceName comes from GetEmbeddedResources
        var stream = WorldModel.GetEmbeddedResourceStream(resourceName)!;
        var xmlReader = new XmlTextReader(stream);

        xmlReader.Read();
        if (xmlReader.Name == "asl")
        {
            var templateAttr = xmlReader.GetAttribute("template");
            if (!string.IsNullOrEmpty(templateAttr))
            {
                templateName = templateAttr;
            }

            var templateType = xmlReader.GetAttribute("templatetype");
            switch (templateType)
            {
                case "gamebook":
                    templateEditorStyle = EditorStyle.GameBook;
                    break;
            }
        }

        templates.Add(resourceName, new TemplateData
        {
            ResourceName = resourceName,
            TemplateName = templateName,
            Type = templateEditorStyle
        });
    }

    public static string CreateNewGameFile(string template, string gameName)
    {
        // template is a resource name from GetAvailableTemplates
        var stream = WorldModel.GetEmbeddedResourceStream(template)!;
        var templateText = new StreamReader(stream).ReadToEnd();
        var initialFileText = templateText
            .Replace("$NAME$", Engine.Utility.SafeXML(gameName))
            .Replace("$ID$", GetNewGameId())
            .Replace("$YEAR$", DateTime.Now.Year.ToString());

        return initialFileText;
    }

    public CanAddVerbResult CanAddVerb(string verbPattern)
    {
        // Split into each verb, and trim
        var verbList = verbPattern.Split(';').Select(p => p.Trim()).ToList();


        // Check against the disallowed list first
        var disallowedList = "ask;tell;look;enter".Split(';');
        foreach (var disallowed in disallowedList)
        {
            if (verbList.Contains(disallowed))
            {
                return new CanAddVerbResult
                {
                    CanAdd = false,
                    ClashingCommand = disallowed,
                    ClashingCommandDisplay = disallowed
                };
            }
        }


        // Now see if "verb object" is a match for the regex of an existing command in the game
        var result = new CanAddVerbResult();
        // Iterate through each verb in the pattern the user offered
        foreach (var matchVerb in verbList)
        {
            var matchPattern = matchVerb + " object";

            // iterate through each command
            foreach (var cmd in from e in WorldModel.Objects
                     where e.Type == ObjectType.Command
                     where e.Parent == null
                     where !e.Fields[FieldDefinitions.IsVerb]
                     select e)
            {
                string? regexPattern = null;

                var pattern = cmd.Fields.Get(FieldDefinitions.Pattern.Property);
                var editorCommandPattern = pattern as EditorCommandPattern;
                var stringPattern = pattern as string;

                if (editorCommandPattern != null)
                {
                    regexPattern = Engine.Utility.ConvertVerbSimplePattern(editorCommandPattern.Pattern, null);
                }
                else
                {
                    regexPattern = stringPattern;
                }

                if (regexPattern != null)
                {
                    var isClash = false;
                    var regex = new Regex(regexPattern);
                    if (regex.IsMatch(matchPattern))
                    {
                        isClash = true;
                        IDictionary<string, string> parseResult = Engine.Utility.Populate(regexPattern, matchPattern);

                        // if verbPattern is "get in object", then it will match the regex for the "get" command -
                        // but we still want to allow this to be added, as it's not "really" a clash. So, if the
                        // potential clash only has one object group in its pattern, it's only a clash if the
                        // match is the entire string "object". In the case of "get in", we will have object="in object",
                        // so this can be allowed.

                        if (parseResult.Count == 1)
                        {
                            var kvp = parseResult.First();
                            if (kvp.Key.StartsWith("object") && kvp.Value != "object")
                            {
                                isClash = false;
                            }
                        }
                    }

                    if (isClash)
                    {
                        result.ClashingCommand = cmd.Name;
                        result.ClashingCommandDisplay = cmd.Name;
                        if (cmd.Fields[FieldDefinitions.Anonymous])
                        {
                            if (editorCommandPattern != null)
                            {
                                result.ClashingCommandDisplay = editorCommandPattern.Pattern;
                            }
                            else
                            {
                                result.ClashingCommandDisplay = stringPattern;
                            }
                        }

                        result.CanAdd = false;
                        return result;
                    }
                }
            }
        }

        result.CanAdd = true;
        return result;
    }

    public void SwapElements(string key1, string key2)
    {
        var a = WorldModel.Elements.Get(key1);
        var b = WorldModel.Elements.Get(key2);

        // Wrap in a transaction so the swap is undoable/redoable — MetaFields
        // mutations only register with the UndoLogger while one is open.
        WorldModel.UndoLogger.StartTransaction(string.Format("Move '{0}' and '{1}'", a.Name, b.Name));
        var index = a.MetaFields[MetaFieldDefinitions.SortIndex];
        a.MetaFields[MetaFieldDefinitions.SortIndex] = b.MetaFields[MetaFieldDefinitions.SortIndex];
        b.MetaFields[MetaFieldDefinitions.SortIndex] = index;
        WorldModel.UndoLogger.EndTransaction();
    }

    // Distinct, alphabetically-ordered folder names currently assigned to any user-authored
    // Function — powers the "Move to folder" dropdown (existing folders + free-text new name).
    public IEnumerable<string> GetFunctionFolders()
    {
        return WorldModel.Elements.GetElements(ElementType.Function)
            .Select(e => e.Fields[FieldDefinitions.EditorFolder])
            .OfType<string>()
            .Where(f => f.Length > 0)
            .Distinct()
            .OrderBy(f => f, StringComparer.OrdinalIgnoreCase);
    }

    // Sets a Function's editor-only organisational folder (empty/null clears it back to "top
    // level"). Purely a display grouping in ElementsList/TreePanel, no effect on the game itself.
    // Assigning to a non-empty folder also relocates the function's SortIndex to sit immediately
    // after the last existing member of that folder (or at the end of the list for a brand-new
    // folder), so the display grouping's "contiguous run" assumption holds without needing the
    // frontend to do anything fancier than #2113's existing library-filename grouping.
    public void SetFunctionFolder(string key, string? folder)
    {
        var element = WorldModel.Elements.Get(key);

        WorldModel.UndoLogger.StartTransaction(string.Format("Set folder for '{0}'", element.Name));
        element.Fields[FieldDefinitions.EditorFolder] = folder;

        if (!string.IsNullOrEmpty(folder))
        {
            // GetElements(Function) includes every built-in library function too (there can be
            // hundreds, across Core.aslx/English.aslx/etc.) - moving one function only ever needs
            // to shift it past its immediate neighbours, so only the slice of the list strictly
            // between its old and new position is touched. Reassigning every function's SortIndex
            // from scratch (as this used to) rewrote hundreds of untouched library functions too,
            // each triggering a full tree-reposition event - the multi-second UI freeze this fixes.
            var all = WorldModel.Elements.GetElements(ElementType.Function)
                .OrderBy(e => e.MetaFields[MetaFieldDefinitions.SortIndex])
                .ToList();
            var oldIndex = all.IndexOf(element);
            all.RemoveAt(oldIndex);

            var lastInFolder = all.LastOrDefault(e => e.Fields[FieldDefinitions.EditorFolder] == folder);
            var newIndex = lastInFolder != null ? all.IndexOf(lastInFolder) + 1 : all.Count;
            all.Insert(newIndex, element);

            var lo = Math.Min(oldIndex, newIndex);
            var hi = Math.Max(oldIndex, newIndex);
            // Redistribute the touched slice's own original SortIndex values among its new
            // member order, rather than assigning fresh numbers - keeps every untouched element
            // (on either side of the slice) numerically unaffected.
            var originalValues = all.Skip(lo).Take(hi - lo + 1)
                .Select(e => e.MetaFields[MetaFieldDefinitions.SortIndex])
                .OrderBy(i => i)
                .ToList();
            for (var i = 0; i <= hi - lo; i++)
            {
                all[lo + i].MetaFields[MetaFieldDefinitions.SortIndex] = originalValues[i];
            }
        }

        WorldModel.UndoLogger.EndTransaction();
    }

    public bool CanMoveFunctionUp(string key) => CanMoveFunctionAdjacent(key, up: true);

    public bool CanMoveFunctionDown(string key) => CanMoveFunctionAdjacent(key, up: false);

    // Move up/down is a plain adjacent SortIndex swap (see SwapElements) with no concept of
    // folders, so unrestricted it can split a multi-member folder in two (visually duplicating
    // that folder's header) two different ways: an outsider swapping past the near edge of a
    // *different* 2+-member folder lands directly between two of its members, or a member of a
    // 2+-member folder swapping out past its own edge leaves the rest of the folder behind while
    // it keeps carrying that folder's name to its new, disconnected spot. Neither is safe, so a
    // 2+-member folder's own members may only reorder among themselves (leaving is done via
    // "Move to folder"), and no one may swap into the middle of someone else's 2+-member folder.
    // A *solo* folder member is exempt either way - relocating the only thing wearing a label
    // can never split it.
    private bool CanMoveFunctionAdjacent(string key, bool up)
    {
        var all = GetFunctionsOrderedBySortIndex();
        var element = WorldModel.Elements.Get(key);
        var index = all.IndexOf(element);
        var neighborIndex = index + (up ? -1 : 1);
        if (neighborIndex < 0 || neighborIndex >= all.Count)
        {
            return false;
        }

        var myFolder = element.Fields[FieldDefinitions.EditorFolder];
        var neighborFolder = all[neighborIndex].Fields[FieldDefinitions.EditorFolder];

        if (!string.IsNullOrEmpty(myFolder) && neighborFolder != myFolder
            && all.Count(e => e.Fields[FieldDefinitions.EditorFolder] == myFolder) > 1)
        {
            return false;
        }

        if (string.IsNullOrEmpty(neighborFolder) || neighborFolder == myFolder)
        {
            return true;
        }

        return all.Count(e => e.Fields[FieldDefinitions.EditorFolder] == neighborFolder) <= 1;
    }

    private List<Element> GetFunctionsOrderedBySortIndex()
    {
        return WorldModel.Elements.GetElements(ElementType.Function)
            .OrderBy(e => e.MetaFields[MetaFieldDefinitions.SortIndex])
            .ToList();
    }

    public bool CanMoveFunctionFolderUp(string folder) => CanMoveFunctionFolderAdjacent(folder, up: true);

    public bool CanMoveFunctionFolderDown(string folder) => CanMoveFunctionFolderAdjacent(folder, up: false);

    private bool CanMoveFunctionFolderAdjacent(string folder, bool up)
    {
        var all = GetFunctionsOrderedBySortIndex();
        var (start, end) = GetFolderRange(all, folder);
        if (start < 0)
        {
            return false;
        }

        return up ? start > 0 : end < all.Count - 1;
    }

    // A folder is always a contiguous run of same-folder functions in SortIndex order (an
    // invariant SetFunctionFolder maintains), so unlike a single function's move up/down, moving
    // the whole block can never split anything - there's nothing to guard beyond "is there
    // something on that side at all" (see CanMoveFunctionFolderAdjacent above).
    public void MoveFunctionFolderUp(string folder) => MoveFunctionFolder(folder, up: true);

    public void MoveFunctionFolderDown(string folder) => MoveFunctionFolder(folder, up: false);

    private void MoveFunctionFolder(string folder, bool up)
    {
        var all = GetFunctionsOrderedBySortIndex();
        var (start, end) = GetFolderRange(all, folder);
        if (start < 0)
        {
            return;
        }

        int neighborStart, neighborEnd;
        if (up)
        {
            if (start == 0)
            {
                return;
            }

            (neighborStart, neighborEnd) = GetAdjacentBlock(all, start - 1, towardsStart: true);
        }
        else
        {
            if (end == all.Count - 1)
            {
                return;
            }

            (neighborStart, neighborEnd) = GetAdjacentBlock(all, end + 1, towardsStart: false);
        }

        var lo = Math.Min(start, neighborStart);
        var hi = Math.Max(end, neighborEnd);

        var folderBlock = all.Skip(start).Take(end - start + 1).ToList();
        var neighborBlock = all.Skip(neighborStart).Take(neighborEnd - neighborStart + 1).ToList();
        // Moving up puts the folder before its neighbour; moving down puts it after.
        var newOrder = up ? folderBlock.Concat(neighborBlock) : neighborBlock.Concat(folderBlock);

        // Same technique as SetFunctionFolder: redistribute the touched slice's own original
        // SortIndex values among its new order, leaving every untouched element (on either side
        // of the slice) numerically unaffected.
        var originalValues = all.Skip(lo).Take(hi - lo + 1)
            .Select(e => e.MetaFields[MetaFieldDefinitions.SortIndex])
            .OrderBy(i => i)
            .ToList();

        WorldModel.UndoLogger.StartTransaction(string.Format("Move folder '{0}'", folder));
        var i = 0;
        foreach (var element in newOrder)
        {
            element.MetaFields[MetaFieldDefinitions.SortIndex] = originalValues[i];
            i++;
        }
        WorldModel.UndoLogger.EndTransaction();
    }

    // The folder's own contiguous member run - assumed contiguous (SetFunctionFolder's own
    // invariant), so the first and last matching indexes fully bound it.
    private static (int start, int end) GetFolderRange(List<Element> all, string folder)
    {
        var start = all.FindIndex(e => e.Fields[FieldDefinitions.EditorFolder] == folder);
        if (start < 0)
        {
            return (-1, -1);
        }

        var end = start;
        while (end + 1 < all.Count && all[end + 1].Fields[FieldDefinitions.EditorFolder] == folder)
        {
            end++;
        }

        return (start, end);
    }

    // The block immediately beside the folder on the given side: if that neighbour itself belongs
    // to a (different) non-empty folder, extends across that folder's whole contiguous run;
    // otherwise it's just the one lone non-foldered function at fromIndex.
    private static (int start, int end) GetAdjacentBlock(List<Element> all, int fromIndex, bool towardsStart)
    {
        var neighborFolder = all[fromIndex].Fields[FieldDefinitions.EditorFolder];
        if (string.IsNullOrEmpty(neighborFolder))
        {
            return (fromIndex, fromIndex);
        }

        var start = fromIndex;
        var end = fromIndex;
        if (towardsStart)
        {
            while (start > 0 && all[start - 1].Fields[FieldDefinitions.EditorFolder] == neighborFolder)
            {
                start--;
            }
        }
        else
        {
            while (end + 1 < all.Count && all[end + 1].Fields[FieldDefinitions.EditorFolder] == neighborFolder)
            {
                end++;
            }
        }

        return (start, end);
    }

    public void RecordWalkthrough(string name, IEnumerable<string> steps)
    {
        if (!steps.Any())
        {
            return;
        }

        StartTransaction(string.Format("Add {0} walkthrough steps", steps.Count()));
        var walkthrough = WorldModel.Elements.Get(ElementType.Walkthrough, name);
        var newSteps = new QuestList<string>(steps);
        // TO DO: Use MergeLists
        walkthrough.Fields[FieldDefinitions.Steps] = walkthrough.Fields[FieldDefinitions.Steps] + newSteps;
        EndTransaction();
    }

    // Keeps a run's output as the walkthrough's recorded output, which its runs compare with (see
    // PlayerCore's WalkthroughOutput): one entry for each of its own steps. One undo step: what the
    // walkthrough's Accept does after its Play.
    public void SetWalkthroughOutput(string name, IEnumerable<string> entries)
    {
        if (!IsWalkthrough(name))
        {
            throw new InvalidOperationException($"The game has no walkthrough called \"{name}\"");
        }

        StartTransaction("Keep walkthrough output");
        WorldModel.Elements.Get(ElementType.Walkthrough, name).Fields
            .Set(Walkthrough.OutputAttribute, new QuestList<string>(entries));
        EndTransaction();
    }

    // Branch from here (#3320, part 3): splits a walkthrough after its own step `step` (0-based), so
    // the walkthroughs make a tree of playthroughs like Inform's Skein. The walkthrough keeps its
    // steps up to and including that one. The steps after it move into a new sub-walkthrough (Moved),
    // which also takes the walkthrough's sub-walkthroughs, as they played those steps first. A
    // second, empty sub-walkthrough (Branch) is the new branch for the author to record into. The
    // two get the next free names "<name>_<n>". Neither has a seed of its own, so both play with the
    // walkthrough's random numbers (Walkthrough.GetSeed), and so do the moved sub-walkthroughs
    // without a seed of their own. Every run of every walkthrough plays the same steps as before.
    // One undo step.
    public (string Moved, string Branch) BranchWalkthrough(string name, int step)
    {
        if (!IsWalkthrough(name))
        {
            throw new InvalidOperationException($"The game has no walkthrough called \"{name}\"");
        }

        var walkthrough = WorldModel.Elements.Get(ElementType.Walkthrough, name);
        var steps = walkthrough.Fields[FieldDefinitions.Steps]?.ToList() ?? [];
        // At the last step there's nothing to move: that's adding a sub-walkthrough.
        if (step < 0 || step >= steps.Count - 1)
        {
            throw new InvalidOperationException("A walkthrough can branch only after one of its steps but the last");
        }

        var (keptOutput, restOutput) = SplitWalkthroughOutput(walkthrough, steps, step + 1);
        var children = WorldModel.Elements.GetElements(ElementType.Walkthrough)
            .Where(e => e.Parent == walkthrough).ToList();
        var restName = NextBranchName(name, null);
        var branchName = NextBranchName(name, restName);

        StartTransaction($"Branch walkthrough '{name}'");
        walkthrough.Fields[FieldDefinitions.Steps] = new QuestList<string>(steps.Take(step + 1));
        if (keptOutput is { Count: > 0 })
        {
            walkthrough.Fields.Set(Walkthrough.OutputAttribute, new QuestList<string>(keptOutput));
        }
        else if (keptOutput != null)
        {
            walkthrough.Fields.RemoveField(Walkthrough.OutputAttribute);
        }

        var rest = WorldModel.GetElementFactory(ElementType.Walkthrough).Create(restName);
        rest.Parent = walkthrough;
        rest.Fields[FieldDefinitions.Steps] = new QuestList<string>(steps.Skip(step + 1));
        if (restOutput is { Count: > 0 })
        {
            rest.Fields.Set(Walkthrough.OutputAttribute, new QuestList<string>(restOutput));
        }

        foreach (var child in children)
        {
            child.Parent = rest;
        }

        var branch = WorldModel.GetElementFactory(ElementType.Walkthrough).Create(branchName);
        branch.Parent = walkthrough;
        EndTransaction();

        return (restName, branchName);
    }

    private string NextBranchName(string name, string? taken)
    {
        for (var n = 1; ; n++)
        {
            var candidate = $"{name}_{n}";
            if (candidate != taken && !WorldModel.Elements.ContainsKey(candidate))
            {
                return candidate;
            }
        }
    }

    // Splits a walkthrough's recorded output (PlayerCore's WalkthroughOutput: one entry for each of
    // its own steps, each starting with the step's line) where its steps split: the first `at`
    // entries stay, and the rest go with the steps after them. Only the entries a run would compare
    // with move, those up to the first whose step line isn't its step's; entries after that are
    // stale. Output printed after a wait: or pause: step is recorded with the step that began the
    // wait (skipping tick: steps between), so if the moved steps start with such a wait, the entry
    // of the step that began it - which stays - holds output that the walkthrough's own runs no
    // longer print, and it and the entries after it are dropped. Returns null for the first when
    // the walkthrough has no recorded output, which then stays as it is.
    private static (List<string>? Kept, List<string>? Moved) SplitWalkthroughOutput(Element walkthrough, List<string> steps, int at)
    {
        if (walkthrough.Fields.Get(Walkthrough.OutputAttribute) is not IEnumerable<string?> output)
        {
            return (null, null);
        }

        var entries = output.Select(e => e ?? "").ToList();
        var matching = 0;
        while (matching < steps.Count && matching < entries.Count &&
               EntryStep(entries[matching]) == steps[matching].Trim())
        {
            matching++;
        }

        var keep = Math.Min(at, matching);
        var next = at;
        while (next < steps.Count && steps[next].Trim().StartsWith("tick:", StringComparison.Ordinal))
        {
            next++;
        }

        if (next < steps.Count && IsWaitEnd(steps[next]))
        {
            var began = at - 1;
            while (began >= 0 && (IsWaitEnd(steps[began]) || steps[began].Trim().StartsWith("tick:", StringComparison.Ordinal)))
            {
                began--;
            }

            // began < 0: the wait began in the parent's steps, and its output was never this
            // walkthrough's
            if (began >= 0)
            {
                keep = Math.Min(keep, began);
            }
        }

        return (entries.Take(keep).ToList(), entries.Skip(at).Take(Math.Max(matching - at, 0)).ToList());

        static string EntryStep(string entry)
        {
            entry = entry.Replace("\r\n", "\n");
            var newline = entry.IndexOf('\n');
            return newline < 0 ? entry : entry[..newline];
        }

        static bool IsWaitEnd(string step) => step.Trim() is "wait:" or "pause:";
    }

    public void Uninitialise()
    {
        if (_editorDefinitions != null)
        {
            _editorDefinitions.Clear();
        }

        if (_expressionDefinitions != null)
        {
            _expressionDefinitions.Clear();
        }

        if (_elementTreeStructure != null)
        {
            _elementTreeStructure.Clear();
        }

        if (_clipboardElements != null)
        {
            _clipboardElements.Clear();
        }

        if (_clipboardScripts != null)
        {
            _clipboardScripts.Clear();
        }

        if (WorldModel != null)
        {
            WorldModel.ElementFieldUpdated -= OnWorldModelElementFieldUpdated;
            WorldModel.ElementRefreshed -= OnWorldModelElementRefreshed;
            WorldModel.ElementMetaFieldUpdated -= OnWorldModelElementMetaFieldUpdated;
            WorldModel.UndoLogger.TransactionsUpdated -= UndoLogger_TransactionsUpdated;
            WorldModel.Elements.ElementRenamed -= Elements_ElementRenamed;
            WorldModel.Elements.LibraryElementRestored -= Elements_LibraryElementRestored;
            WorldModel.Elements.LibraryElementDisplaced -= Elements_LibraryElementDisplaced;
            WorldModel.ObjectsUpdated -= OnWorldModelObjectsUpdated;
        }

        EditableScripts.Clear();
        EditableDictionary<string>.Clear();
        EditableList<string>.Clear();
        EditableWrappedItemDictionary<IScript, IEditableScripts>.Clear();
    }

    public static string GetNewGameId()
    {
        return Guid.NewGuid().ToString();
    }

    public string GetUniqueElementName(string elementName)
    {
        return WorldModel.GetUniqueElementName(elementName);
    }

    public string? GetSelectedDropDownType(IEditorControl ctl, string element)
    {
        const string noType = "*";

        // dropdowntypes controls always define their types
        var types = ctl.GetDictionary("types")!;
        var inheritedTypes = new List<string>();

        // The inherited types look like:
        // *=default; typename1=Type 1; typename2=Type2

        // Find out which of the handled types are inherited by the object

        foreach (var item in types.Where(i => i.Key != noType))
        {
            if (DoesElementInheritType(element, item.Key))
            {
                inheritedTypes.Add(item.Key);
            }
        }

        switch (inheritedTypes.Count)
        {
            case 0:
                // Default - no types inherited
                return noType;
            case 1:
                return inheritedTypes[0];
            default:
                return null;
        }
    }

    public string GetVerbAttributeForPattern(string selectedPattern)
    {
        var availableVerbs = GetVerbProperties();

        var attributeForSelectedPattern = from verb in availableVerbs.Keys
            where availableVerbs[verb] == selectedPattern
            select verb;

        var selectedAttribute = attributeForSelectedPattern.FirstOrDefault();

        if (selectedAttribute == null)
        {
            // we couldn't find a matching verb property name, so see if there is a matching verb
            // pattern instead. For example, if the user typed "sit on" then we want to match
            // the "sit" verb, as "sit on" is one of its patterns.

            foreach (var verb in availableVerbs)
            {
                var patterns = new List<string>(verb.Value.Split(';').Select(p => p.Trim()));
                if (patterns.Contains(selectedPattern))
                {
                    selectedAttribute = verb.Key;
                    break;
                }
            }
        }

        if (selectedAttribute == null)
        {
            // selectedPattern may be like "look in", "grab; snatch". We need to get a valid
            // attribute name from the pattern.

            var semicolonPos = selectedPattern.IndexOf(';');
            if (semicolonPos > -1)
            {
                selectedAttribute = selectedPattern.Substring(0, semicolonPos);
            }
            else
            {
                selectedAttribute = selectedPattern;
            }

            selectedAttribute = selectedAttribute.Replace(" ", "").Replace("#object#", "");
        }

        return selectedAttribute;
    }

    internal void UpdateDictionariesReferencingRenamedObject(string oldName, string newName)
    {
        // This function is used so we can safely rename gamebook pages and have the corresponding links
        // be updated. Because these are stored as dictionary keys, they won't be updated automatically
        // as they don't point directly to the object. So we need to scan all objects with any "affectable"
        // string/script dictionaries (determined by their corresponding control having a source of "object",
        // and update keys if necessary

        var objectEditor = _editorDefinitions["object"];
        foreach (var tab in objectEditor.Tabs.Values)
        {
            foreach (var ctl in tab.Controls.Where(c => c.GetString("source") == "object"))
            {
                // So now we know that we need to scan all objects in the game which have a dictionary for
                // ctl.Attribute, because the keys to this dictionary are object names.

                foreach (var element in WorldModel.Elements.GetElements(ElementType.Object))
                {
                    // Controls with an object source always edit an attribute
                    if (element.Fields.Get(ctl.Attribute!) is IDictionary dictionary && dictionary.Contains(oldName))
                    {
                        var wrappedValue = WrapValue(dictionary);
                        if (wrappedValue is IEditableDictionary<string> editableStringDictionary)
                        {
                            editableStringDictionary.ChangeKey(oldName, newName);
                        }

                        if (wrappedValue is IEditableDictionary<IEditableScripts> editableScriptDictionary)
                        {
                            editableScriptDictionary.ChangeKey(oldName, newName);
                        }
                    }
                }
            }
        }
    }

    public ValidationResult ValidateExpression(string expression)
    {
        var obscured = string.Empty;
        try
        {
            obscured = Engine.Utility.ObscureStrings(expression);
        }
        catch (MismatchingQuotesException)
        {
            return new ValidationResult {Valid = false, Message = ValidationMessage.MismatchingQuotes};
        }

        var braceCount = 0;
        foreach (var c in obscured)
        {
            if (c == '(')
            {
                braceCount++;
            }

            if (c == ')')
            {
                braceCount--;
            }
        }

        if (braceCount != 0)
        {
            return new ValidationResult {Valid = false, Message = ValidationMessage.MismatchingBrackets};
        }

        return new ValidationResult {Valid = true};
    }

    public static string GetValidationError(ValidationResult result, object input)
    {
        return string.Format(ValidationMessages[result.Message], input, result.MessageData);
    }

    public List<string> AvailableBaseFonts()
    {
        if (_fontsManager == null)
        {
            _fontsManager = new FontsManager();
        }

        return _fontsManager.GetBaseFonts();
    }

    public List<string> AvailableWebFonts()
    {
        if (_fontsManager == null)
        {
            _fontsManager = new FontsManager();
        }

        return _fontsManager.GetWebFonts();
    }

    public class AddedNodeEventArgs : EventArgs
    {
        public required string Key { get; set; }
        public required string Text { get; set; }
        public string? Parent { get; set; }
        public bool IsLibraryNode { get; set; }
        public string? Filename { get; set; }
        public string? Folder { get; set; }
        public int? Position { get; set; }
        public string? NodeType { get; set; }
    }

    public class RemovedNodeEventArgs : EventArgs
    {
        public required string Key { get; set; }
    }

    public class RenamedNodeEventArgs : EventArgs
    {
        public required string OldName { get; set; }
        public required string NewName { get; set; }
    }

    public class RetitledNodeEventArgs : EventArgs
    {
        public required string Key { get; set; }
        public required string NewTitle { get; set; }
    }

    public class ShowMessageEventArgs : EventArgs
    {
        public required string Message { get; set; }
    }

    public class ElementMovedEventArgs : EventArgs
    {
        public required string Key { get; set; }
    }

    public class ScriptClipboardUpdateEventArgs : EventArgs
    {
        public bool HasScript { get; set; }
    }

    public class ElementUpdatedEventArgs : EventArgs
    {
        internal ElementUpdatedEventArgs(string element, string attribute, object? newValue, bool isUndo)
        {
            Element = element;
            Attribute = attribute;
            NewValue = newValue;
            IsUndo = isUndo;
        }

        public string Element { get; private set; }
        public string Attribute { get; private set; }
        public object? NewValue { get; private set; }
        public bool IsUndo { get; private set; }
    }

    public class ElementRefreshedEventArgs : EventArgs
    {
        internal ElementRefreshedEventArgs(string element)
        {
            Element = element;
        }

        public string Element { get; private set; }
    }

    public class UpdateUndoListEventArgs : EventArgs
    {
        internal UpdateUndoListEventArgs(IEnumerable<string> undoList)
        {
            UndoList = undoList;
        }

        public IEnumerable<string> UndoList { get; private set; }
    }

    public class LoadStatusEventArgs : EventArgs
    {
        public LoadStatusEventArgs(string status)
        {
            Status = status;
        }

        public string Status { get; private set; }
    }

    public class LibrariesUpdatedEventArgs : EventArgs
    {
    }

    private class TreeHeader
    {
        public required string Key;
        public required string Title;
    }

    public class PackageIncludeFile
    {
        public required string Filename { get; set; }
        public required Stream Content { get; set; }
    }

    public struct CanAddVerbResult
    {
        public bool CanAdd;
        public string? ClashingCommand;
        public string? ClashingCommandDisplay;
    }
}