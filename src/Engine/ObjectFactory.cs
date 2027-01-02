using QuestViva.Common;

namespace QuestViva.Engine;

public interface IElementFactory
{
    ElementType CreateElementType { get; }
    WorldModel WorldModel { set; }
    event EventHandler<ObjectsUpdatedEventArgs> ObjectsUpdated;
    Element Create(string name, bool addToUndoLog);
    Element Create(string name);
    Element Create();
    void DestroyElement(string elementName);
    Element CloneElement(Element elementToClone, string newElementName);
}

public abstract class ElementFactoryBase : IElementFactory
{
    protected string FriendlyElementTypeName => ((ElementTypeInfo) typeof(ElementType)
        .GetField(CreateElementType.ToString())!.GetCustomAttributes(typeof(ElementTypeInfo), false)[0]).Name;

    public event EventHandler<ObjectsUpdatedEventArgs>? ObjectsUpdated;

    public abstract ElementType CreateElementType { get; }

    public virtual Element Create(string name)
    {
        return Create(name, true);
    }

    public virtual Element Create(string name, bool addToUndoLog)
    {
        return CreateInternal(name, addToUndoLog, null);
    }

    public virtual Element Create()
    {
        var id = WorldModel.GetUniqueId();
        return Create(id);
    }

    public Element CloneElement(Element elementToClone, string newElementName)
    {
        return CreateInternal(newElementName, true, null, elementToClone: elementToClone);
    }

    // Set by WorldModel straight after the factory is created
    public WorldModel WorldModel { get; set; } = null!;

    public void DestroyElement(string elementName)
    {
        DestroyElement(elementName, false);
    }

    protected Element CreateInternal(string name, bool addToUndoLog, Action<Element>? extraInitialisation,
        IList<string>? initialTypes = null, IDictionary<string, object>? initialFields = null,
        Element? elementToClone = null)
    {
        Element newElement;

        if (elementToClone == null)
        {
            newElement = new Element(WorldModel);
        }
        else
        {
            newElement = new Element(WorldModel, elementToClone);
        }

        if (addToUndoLog)
        {
            // Elements.Add() silently displaces (not destroys - the C# object survives, just
            // detached from the collection) any existing element already registered under this
            // same name - this is how a cut-and-pasted element "moves" (Element.Clone reuses the
            // cut element's own name instead of generating a unique one, see EditorController.
            // PasteElements/_lastelementscutout). Without logging that displacement too, Undo
            // only knew how to destroy the newly created element, freeing the name but leaving
            // the displaced original gone for good. Log it as its own undo entry - reusing
            // CreateDestroyLogEntry with create:false, the same as a plain element deletion -
            // registered before the "create new" entry below so Undo (which runs entries in
            // reverse) destroys the new element first and only then restores the displaced one
            // into the now-free name.
            if (WorldModel.Elements.ContainsKey(name))
            {
                var displacedElement = WorldModel.Elements.Get(name);
                WorldModel.UndoLogger.AddUndoAction(() => new CreateDestroyLogEntry(name, CreateElementType,
                    displacedElement, false, NotifyAddedElement, NotifyRemovedElement));
            }

            WorldModel.UndoLogger.AddUndoAction(() => new CreateDestroyLogEntry(name, CreateElementType, newElement,
                true, NotifyAddedElement, NotifyRemovedElement));
        }

        MakeRoomForNamedElement(name);

        try
        {
            WorldModel.Elements.Add(CreateElementType, name, newElement);
        }
        catch (ArgumentException e)
        {
            throw new Exception(string.Format("Cannot add {0} '{1}': {2}", FriendlyElementTypeName, name, e.Message),
                e);
        }

        newElement.Name = name;
        newElement.ElemType = CreateElementType;

        if (elementToClone != null && CreateElementType == ElementType.Object)
        {
            newElement.Type = elementToClone.Type;
        }

        extraInitialisation?.Invoke(newElement);

        if (initialTypes != null)
        {
            foreach (var type in initialTypes)
            {
                newElement.Fields.AddTypeUndoable(WorldModel.Elements.Get(ElementType.ObjectType, type));
            }
        }

        if (initialFields != null)
        {
            foreach (var field in initialFields)
            {
                newElement.Fields.Set(field.Key, field.Value);
            }
        }

        newElement.FinishedInitialisation();

        WorldModel.UpdateElementSortOrder(newElement);

        NotifyAddedElement(name);

        return newElement;
    }

    // An element the game file doesn't name, such as an exit, gets a name like exit1 when it loads.
    // If an element the author did name exit1 comes later in the file, both are meant to exist, so
    // the unnamed one moves to a fresh name rather than being replaced (issue #2352). A library's
    // unnamed command is left to be replaced, as before: it's named after its pattern, and a game
    // can override it by giving its own command that name.
    private void MakeRoomForNamedElement(string name)
    {
        if (!WorldModel.Elements.IsLoading || !WorldModel.Elements.ContainsKey(name))
        {
            return;
        }

        var existing = WorldModel.Elements.Get(name);
        if (!existing.Fields[FieldDefinitions.Anonymous] ||
            (existing.MetaFields[MetaFieldDefinitions.Library] && existing.Type == ObjectType.Command))
        {
            return;
        }

        existing.Name = WorldModel.GetUniqueId(name.TrimEnd('0', '1', '2', '3', '4', '5', '6', '7', '8', '9'));
    }

    protected void NotifyAddedElement(string elementName)
    {
        ObjectsUpdated?.Invoke(this, new ObjectsUpdatedEventArgs { Added = elementName });
    }

    protected void NotifyRemovedElement(string elementName)
    {
        ObjectsUpdated?.Invoke(this, new ObjectsUpdatedEventArgs { Removed = elementName });
    }

    private void DestroyElement(string elementName, bool silent)
    {
        try
        {
            var destroy = WorldModel.Elements.Get(elementName);

            // get all child elements and delete them too, so they'll be correctly recreated
            // by an undo. We call .ToList() so we get the full list before iterating through it,
            // as the list will change as we destroy child elements.
            IEnumerable<Element> childElements =
                WorldModel.Elements.GetElements().Where(e => e.Parent == destroy).ToList();

            foreach (var child in childElements)
            {
                DestroyElement(child.Name, silent);
            }

            RemoveReferences(destroy);

            if (!silent)
            {
                AddDestroyToUndoLog(destroy, destroy.Type);
            }

            WorldModel.RemoveElement(CreateElementType, elementName);
            NotifyRemovedElement(elementName);
        }
        catch (Exception e)
        {
            throw new Exception(string.Format("Cannot destroy element '{0}': {1}", elementName, e.Message), e);
        }
    }

    protected virtual void RemoveReferences(Element destroyedElement)
    {
        foreach (var e in WorldModel.Elements.GetElements())
        {
            e.Fields.RemoveReferencesTo(destroyedElement);
        }
    }

    private void AddDestroyToUndoLog(Element appliesTo, ObjectType type)
    {
        WorldModel.UndoLogger.AddUndoAction(() => new CreateDestroyLogEntry(appliesTo.Name, appliesTo.ElemType,
            appliesTo, false, NotifyAddedElement, NotifyRemovedElement));
    }

    protected class CreateDestroyLogEntry : UndoLogger.IUndoAction
    {
        private readonly bool _create;
        private readonly Element _element;
        private readonly string _name;
        private readonly Action<string> _notifyAdded;
        private readonly Action<string> _notifyRemoved;
        private readonly ElementType _type;

        // Where the element sits among the elements of its type, and so where the game file lists it,
        // recorded each time this entry takes the element out so that putting it back restores its
        // place rather than adding it at the end. Undo and redo replay a transaction's entries in
        // order, so the list is in the same state each time an element goes back as when it came out.
        // A newly created element has none until its creation is first undone; it was added at the end.
        private int? _saveOrderIndex;

        // Likewise where the element sits among its parent's children, so it goes back to the place
        // the game listed it in, not to the end
        private int _parentIndex = -1;

        public CreateDestroyLogEntry(string name, ElementType type, Element element, bool create,
            Action<string> notifyAdded, Action<string> notifyRemoved)
        {
            _name = name;
            _type = type;
            _create = create;
            _element = element;
            _notifyAdded = notifyAdded;
            _notifyRemoved = notifyRemoved;
            if (!create)
            {
                // Logged just before the element is removed, so this is the place it's taken out of
                _saveOrderIndex = SaveOrderIndex(element.WorldModel, element);
                _parentIndex = element.WorldModel.Elements.IndexInParent(element, element.Parent);
            }
        }

        public void DoUndo(WorldModel worldModel)
        {
            if (_create)
            {
                DestroyElement(worldModel);
            }
            else
            {
                CreateElement(worldModel);
            }
        }

        public void DoRedo(WorldModel worldModel)
        {
            if (_create)
            {
                CreateElement(worldModel);
            }
            else
            {
                DestroyElement(worldModel);
            }
        }

        private static int? SaveOrderIndex(WorldModel worldModel, Element element) =>
            worldModel.Elements.GetSaveOrderIndex(element) is var index and >= 0 ? index : null;

        private void CreateElement(WorldModel worldModel)
        {
            worldModel.Elements.Add(_type, _name, _element, _saveOrderIndex);
            if (_parentIndex >= 0)
            {
                worldModel.Elements.MoveToIndexInParent(_element, _element.Parent, _parentIndex);
            }

            _notifyAdded(_name);
        }

        private void DestroyElement(WorldModel worldModel)
        {
            _saveOrderIndex = SaveOrderIndex(worldModel, _element);
            _parentIndex = worldModel.Elements.IndexInParent(_element, _element.Parent);
            worldModel.Elements.Remove(_type, _name);
            _notifyRemoved(_name);
        }
    }
}

public class ObjectFactory : ElementFactoryBase
{
    public override ElementType CreateElementType => ElementType.Object;

    public override Element Create(string name)
    {
        return CreateObject(name);
    }

    public Element CreateObject(string objectName)
    {
        return CreateObject(objectName, ObjectType.Object);
    }

    public Element CreateObject(string objectName, ObjectType type)
    {
        return CreateObject(objectName, type, true);
    }

    public Element CreateObject(ObjectType type, IList<string>? initialTypes, IDictionary<string, object>? initialFields)
    {
        var id = type == ObjectType.Exit ? WorldModel.GetUniqueId("exit") : WorldModel.GetUniqueId();
        return CreateObject(id, type, true, initialTypes, initialFields);
    }

    internal Element CreateObject(string objectName, ObjectType type, bool addToUndoLog,
        IList<string>? initialTypes = null, IDictionary<string, object>? initialFields = null)
    {
        var defaultType = WorldModel.DefaultTypeNames[type];

        if (WorldModel.State == GameState.Running)
        {
            if (WorldModel.Elements.ContainsKey(ElementType.ObjectType, defaultType))
            {
                if (initialTypes == null)
                {
                    initialTypes = [];
                }

                initialTypes.Insert(0, defaultType);
            }
        }

        var newObject = CreateInternal(objectName, true, newElement => newElement.Type = type, initialTypes,
            initialFields);

        if (WorldModel.State != GameState.Running)
        {
            newObject.Fields.LazyFields.AddDefaultType(defaultType);
        }

        return newObject;
    }

    public Element CreateObject(string objectName, Element parent)
    {
        var newObject = CreateObject(objectName);
        newObject.Parent = parent;
        return newObject;
    }

    public Element CreateCommand(string id)
    {
        var newCommand = CreateObject(id, ObjectType.Command);
        newCommand.Type = ObjectType.Command;
        return newCommand;
    }

    public Element CreateTurnScript(string? id, Element? parent)
    {
        var anonymous = false;
        if (string.IsNullOrEmpty(id))
        {
            anonymous = true;
            id = WorldModel.GetUniqueId();
        }

        var newTurnScript = CreateObject(id, ObjectType.TurnScript);
        newTurnScript.Type = ObjectType.TurnScript;
        newTurnScript.Parent = parent;
        if (anonymous)
        {
            newTurnScript.Fields[FieldDefinitions.Anonymous] = true;
        }

        return newTurnScript;
    }

    public Element CreateExit(string? exitName, Element? fromRoom, Element? toRoom, string? initialType)
    {
        return CreateExit(null, exitName, fromRoom, toRoom, initialType);
    }

    public Element CreateExit(string? exitID, string? exitName, Element? fromRoom, Element? toRoom, string? initialType)
    {
        var anonymous = false;
        if (string.IsNullOrEmpty(exitID))
        {
            exitID = WorldModel.GetUniqueId("exit");
            if (WorldModel.ObjectExists(exitID))
            {
                exitID = WorldModel.GetUniqueId(exitID);
            }

            anonymous = true;
        }

        if (string.IsNullOrEmpty(initialType))
        {
            initialType = null;
        }

        var newExit = CreateObject(exitID, ObjectType.Exit, true,
            initialType == null ? null : new List<string> {initialType});
        newExit.Fields[FieldDefinitions.Alias] = exitName;
        newExit.Parent = fromRoom;
        newExit.Fields[FieldDefinitions.To] = toRoom;
        newExit.Type = ObjectType.Exit;
        if (anonymous)
        {
            newExit.Fields[FieldDefinitions.Anonymous] = true;
        }

        return newExit;
    }

    public Element CreateExitLazy(string? exitName, Element? fromRoom, string? toRoom)
    {
        var newExit = CreateExit(exitName, fromRoom, null, null);
        InitLazyExit(newExit, toRoom);
        return newExit;
    }

    public Element CreateExitLazy(string? exitID, string? exitName, Element? fromRoom, string? toRoom)
    {
        var newExit = CreateExit(exitID, exitName, fromRoom, null, null);
        InitLazyExit(newExit, toRoom);
        return newExit;
    }

    private void InitLazyExit(Element exit, string? toRoom)
    {
        if (toRoom != null)
        {
            exit.Fields.LazyFields.AddObjectField("to", toRoom);
        }
    }
}

internal class ObjectTypeFactory : ElementFactoryBase
{
    public override ElementType CreateElementType => ElementType.ObjectType;

    public override Element Create(string name)
    {
        var newType = base.Create(name);
        if (!WorldModel.EditMode)
        {
            newType.Fields.MutableFieldsLocked = true;
        }

        return newType;
    }

    protected override void RemoveReferences(Element destroyedElement)
    {
        // When deleting an object type, we must also remove references to the deleted type
        // from other elements.

        foreach (var e in WorldModel.Elements.GetElements())
        {
            if (e.Fields.InheritsType(destroyedElement))
            {
                e.Fields.RemoveTypeUndoable(destroyedElement);
            }
        }

        base.RemoveReferences(destroyedElement);
    }
}

internal class EditorFactory : ElementFactoryBase
{
    public override ElementType CreateElementType => ElementType.Editor;
}

internal class EditorTabFactory : ElementFactoryBase
{
    public override ElementType CreateElementType => ElementType.EditorTab;
}

internal class EditorControlFactory : ElementFactoryBase
{
    public override ElementType CreateElementType => ElementType.EditorControl;
}

internal class FunctionFactory : ElementFactoryBase
{
    public override ElementType CreateElementType => ElementType.Function;
}

internal class DelegateFactory : ElementFactoryBase
{
    public override ElementType CreateElementType => ElementType.Delegate;
}

internal class TemplateFactory : ElementFactoryBase
{
    public override ElementType CreateElementType => ElementType.Template;
}

internal class DynamicTemplateFactory : ElementFactoryBase
{
    public override ElementType CreateElementType => ElementType.DynamicTemplate;
}

internal class WalkthroughFactory : ElementFactoryBase
{
    public override ElementType CreateElementType => ElementType.Walkthrough;
}

internal class IncludedLibraryFactory : ElementFactoryBase
{
    public override ElementType CreateElementType => ElementType.IncludedLibrary;
}

internal class ImpliedTypeFactory : ElementFactoryBase
{
    public override ElementType CreateElementType => ElementType.ImpliedType;
}

internal class JavascriptReferenceFactory : ElementFactoryBase
{
    public override ElementType CreateElementType => ElementType.Javascript;
}

internal class TimerFactory : ElementFactoryBase
{
    public override ElementType CreateElementType => ElementType.Timer;
}

internal class ResourceFactory : ElementFactoryBase
{
    public override ElementType CreateElementType => ElementType.Resource;
}

internal class OutputFactory : ElementFactoryBase
{
    public override ElementType CreateElementType => ElementType.Output;
}