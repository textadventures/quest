using System.Diagnostics.CodeAnalysis;

namespace QuestViva.Engine;

public class Elements
{
    private readonly Dictionary<string, Element> _allElements = [];
    private readonly Dictionary<ElementType, Dictionary<string, Element>> _elements = [];
    private readonly Dictionary<ElementType, List<Element>> _elementsLists = [];

    // Index of parent -> direct children, kept in sync by Add/Remove/UpdateParentIndex so that
    // GetDirectChildren doesn't need to do a full scan of every element in the game.
    private readonly List<Element> _rootElements = [];
    private readonly Dictionary<Element, List<Element>> _childrenByParent = [];

    // Elements that have completed at least one Add() call, and so are eligible to have their
    // parent-index entry moved by UpdateParentIndex. Elements being cloned have "parent" copied
    // onto them (via Fields.Clone) before they've been added, so that early parent assignment
    // must not touch the index - Add() below performs the baseline registration instead.
    private readonly HashSet<Element> _indexedElements = [];

    // Per-parent counters backing UpdateElementSortOrder, so assigning a new child's SortIndex
    // doesn't need to scan all existing siblings to find the current max. SortIndex is only ever
    // used for relative ordering (OrderBy) or pairwise swapping of two already-issued values, so
    // a monotonically increasing counter per parent is safe even though it doesn't reclaim gaps
    // left by removed elements.
    private readonly Dictionary<Element, int> _nextSortIndexByParent = [];
    private int _nextRootSortIndex;

    // Next Element.CreationOrder to hand out.
    private long _nextCreationOrder;

    // Library elements that a same-named element has overridden, by name. An override replaces the
    // original in the live graph, but renaming the override (the "copy a library function into the
    // game, then rename it" flow) must leave the original in place, as it would after a reload.
    private readonly Dictionary<string, Element> _overriddenLibraryElements = [];

    internal Elements()
    {
        foreach (ElementType t in Enum.GetValues<ElementType>())
        {
            _elements.Add(t, []);
            _elementsLists.Add(t, []);
        }
    }

    public IEnumerable<Element> Objects => GetElements(ElementType.Object);

    public event EventHandler<NameChangedEventArgs>? ElementRenamed;

    // Raised when renaming a local override of a library element brings the library original
    // back into (or, when the rename is undone, takes it out of) the live element graph.
    public event EventHandler<ElementRefreshEventArgs>? LibraryElementRestored;
    public event EventHandler<ElementRefreshEventArgs>? LibraryElementDisplaced;

    public void Add(ElementType t, string key, Element e) => Add(t, key, e, null);

    // saveOrderIndex puts the element at that position among the elements of its type (see
    // GetSaveOrderIndex), rather than at the end. Undo uses it to put a deleted element back where it was.
    internal void Add(ElementType t, string key, Element e, int? saveOrderIndex)
    {
        if (string.IsNullOrEmpty(key))
        {
            throw new ArgumentException("Invalid object name");
        }

        if (_allElements.ContainsKey(key))
        {
            // An element with this name already exists. This is OK if the new element
            // is of the same type - then it will just override the previous element.

            if (!_elements[t].ContainsKey(key))
            {
                throw new Exception(string.Format(
                    "Element '{0}' of type '{1}' cannot override the existing element of type '{2}'",
                    key,
                    t,
                    _allElements[key].ElemType));
            }

            // element is being overridden, so detach the event handler
            var oldElement = _allElements[key];
            Unregister(oldElement);

            // Quest 5 kept the overriding element in the overridden one's place
            if (e.CreationOrder < 0)
            {
                e.CreationOrder = oldElement.CreationOrder;
            }

            if (oldElement.MetaFields[MetaFieldDefinitions.Library])
            {
                _overriddenLibraryElements[key] = oldElement;
            }
            else if (IsLoading)
            {
                _displacedLocalElements.Add(oldElement);
            }
        }

        Register(t, key, e, saveOrderIndex);
    }

    // The library element that the game's element called name replaces, if it replaces one: a
    // game overrides a library function, say, by having its own copy with the same name.
    public Element? GetOverriddenLibraryElement(string name) =>
        _overriddenLibraryElements.TryGetValue(name, out var original) &&
        _allElements.TryGetValue(name, out var current) && !ReferenceEquals(current, original)
            ? original
            : null;

    // Elements from the game file (or a library the author included) that a later element with the
    // same name replaced while the game loaded. Overriding a library element is how a game
    // customises it, but two of the game's own elements sharing a name is almost always a mistake,
    // which GameChecker reports. Only recorded while loading: the Editor's cut and paste moves an
    // element by displacing it too.
    private readonly List<Element> _displacedLocalElements = [];
    internal IReadOnlyList<Element> DisplacedLocalElements => _displacedLocalElements;

    // Set by GameLoader while the game file and its libraries load.
    internal bool IsLoading { get; set; }

    private void Register(ElementType t, string key, Element e, int? saveOrderIndex = null)
    {
        _allElements[key] = e;
        _elements[t][key] = e;
        var list = _elementsLists[t];
        list.Insert(saveOrderIndex is { } index ? Math.Clamp(index, 0, list.Count) : list.Count, e);

        // An element that comes back (undoing its removal, say) keeps its original place
        if (e.CreationOrder < 0)
        {
            e.CreationOrder = _nextCreationOrder++;
        }

        // Baseline parent-index registration. Covers both fresh elements (Parent is still null
        // at this point) and clones (Parent may already be set, copied from the clone source by
        // Fields.Clone before Add() ran) and undo/redo re-creation of a previously-removed element.
        AddToParentIndex(e, e.Parent);
        _indexedElements.Add(e);

        e.Fields.NameChanged += ElementNameChanged;
    }

    private void Unregister(Element e)
    {
        e.Fields.NameChanged -= ElementNameChanged;

        // remove from ordered elements list
        _elementsLists[e.ElemType].Remove(e);

        // and from the parent index, since it's being displaced from the live element graph
        RemoveFromParentIndex(e, e.Parent);
        _indexedElements.Remove(e);
    }

    private void ElementNameChanged(object? sender, NameChangedEventArgs e)
    {
        if (string.IsNullOrEmpty(e.Element.Name))
        {
            throw new ArgumentException("Invalid object name");
        }

        var t = e.Element.ElemType;

        _allElements.Remove(e.OldName);
        _elements[t].Remove(e.OldName);

        // Renaming (or undoing a rename) back onto the name of a library original that was
        // restored below means the override now shadows it again.
        if (_allElements.TryGetValue(e.Element.Name, out var restored) &&
            _overriddenLibraryElements.TryGetValue(e.Element.Name, out var original) &&
            ReferenceEquals(restored, original))
        {
            _allElements.Remove(e.Element.Name);
            _elements[t].Remove(e.Element.Name);
            Unregister(original);
            LibraryElementDisplaced?.Invoke(this, new ElementRefreshEventArgs(original));
        }

        _allElements.Add(e.Element.Name, e.Element);
        _elements[t].Add(e.Element.Name, e.Element);

        ElementRenamed?.Invoke(this, e);

        // The override no longer occupies the old name, so the library element it replaced
        // is visible again, exactly as it would be after saving and reloading the game.
        if (_overriddenLibraryElements.TryGetValue(e.OldName, out var shadowed) &&
            shadowed.ElemType == t &&
            !_allElements.ContainsKey(e.OldName))
        {
            Register(t, e.OldName, shadowed);
            LibraryElementRestored?.Invoke(this, new ElementRefreshEventArgs(shadowed));
        }
    }

    internal void Remove(ElementType t, string key)
    {
        if (_allElements.TryGetValue(key, out var element))
        {
            RemoveFromParentIndex(element, element.Parent);
            _indexedElements.Remove(element);
        }

        _allElements.Remove(key);
        _elementsLists[t].Remove(_elements[t][key]);
        _elements[t].Remove(key);
    }

    // Called by Element.SetParentFromFields whenever an element's parent changes, so the
    // parent -> children index stays in sync without needing a full rescan of all elements.
    internal void UpdateParentIndex(Element child, Element? oldParent, Element? newParent)
    {
        if (!_indexedElements.Contains(child))
        {
            // Still under construction (e.g. Fields.Clone copying "parent" before the clone has
            // been added) - Add() will perform the baseline registration once it's added.
            return;
        }

        if (oldParent == newParent)
        {
            // Setting the parent it already has (WearGarment does) must not move it
            return;
        }

        RemoveFromParentIndex(child, oldParent);
        AddToParentIndex(child, newParent);
    }

    // Keeps each list of children in creation order, which is what Quest 5 gave: an object goes
    // back to its own place among its new siblings, not to the end. Children are listed in the
    // order of the game file (or, after loading a saved game, of the save, which writes them in
    // SortIndex order), so moving an object in the game never changes where it is listed.
    private void AddToParentIndex(Element child, Element? parent)
    {
        List<Element> children;
        if (parent == null)
        {
            children = _rootElements;
        }
        else if (!_childrenByParent.TryGetValue(parent, out children!))
        {
            children = [];
            _childrenByParent[parent] = children;
        }

        // Loading adds elements in creation order, so appending is the usual case
        var index = children.Count;
        if (index > 0 && children[index - 1].CreationOrder > child.CreationOrder)
        {
            index = children.BinarySearch(child, CreationOrderComparer.Instance);
            index = index < 0 ? ~index : index;
        }

        children.Insert(index, child);
    }

    private sealed class CreationOrderComparer : IComparer<Element>
    {
        public static readonly CreationOrderComparer Instance = new();

        public int Compare(Element? x, Element? y) => (x?.CreationOrder ?? -1).CompareTo(y?.CreationOrder ?? -1);
    }

    private void RemoveFromParentIndex(Element child, Element? parent)
    {
        if (parent == null)
        {
            _rootElements.Remove(child);
            return;
        }

        if (_childrenByParent.TryGetValue(parent, out var children))
        {
            children.Remove(child);
        }
    }

    public Element Get(string key)
    {
        try
        {
            return _allElements[key];
        }
        catch (KeyNotFoundException ex)
        {
            throw new KeyNotFoundException(string.Format("Element not found: '{0}'", key), ex);
        }
    }

    public IEnumerable<Element> ObjectsFiltered(Func<Element, bool> filter)
    {
        return GetElements(ElementType.Object).Where(filter);
    }

    // An element's position among the elements of its type, which is the order GameSaver writes
    // them in. For <include>s that order is the order libraries load in, so it changes behaviour.
    internal int GetSaveOrderIndex(Element e) => _elementsLists[e.ElemType].IndexOf(e);

    internal void MoveToSaveOrderIndex(Element e, int index)
    {
        var list = _elementsLists[e.ElemType];
        list.Remove(e);
        list.Insert(Math.Min(index, list.Count), e);
    }

    public IEnumerable<Element> GetElements(ElementType t)
    {
        foreach (var e in _elementsLists[t])
        {
            yield return e;
        }
    }

    public IEnumerable<Element> GetElements()
    {
        foreach (var e in _allElements.Values)
        {
            yield return e;
        }
    }

    public bool ContainsKey(ElementType t, string key)
    {
        return _elements[t].ContainsKey(key);
    }

    public bool ContainsKey(string key)
    {
        return _allElements.ContainsKey(key);
    }

    public Element Get(ElementType t, string key)
    {
        try
        {
            return _elements[t][key];
        }
        catch (KeyNotFoundException ex)
        {
            throw new KeyNotFoundException(string.Format("No element '{0}' of type '{1}'", key, t), ex);
        }
    }

    public bool TryGetValue(ElementType t, string key, [MaybeNullWhen(false)] out Element element)
    {
        return _elements[t].TryGetValue(key, out element);
    }

    public int Count(ElementType t)
    {
        return _elements[t].Count;
    }

    public Element? GetSingle(ElementType t)
    {
        foreach (var e in _elements[t].Values)
        {
            return e;
        }

        return null;
    }

    public IEnumerable<Element> GetChildElements(Element? parent)
    {
        var visited = new HashSet<Element?> { parent };
        return CollectChildElements(parent, visited);
    }

    private IEnumerable<Element> CollectChildElements(Element? parent, HashSet<Element?> visited)
    {
        foreach (var e in GetDirectChildren(parent))
        {
            if (!visited.Add(e)) continue;
            yield return e;
            foreach (var child in CollectChildElements(e, visited))
            {
                yield return child;
            }
        }
    }

    public IEnumerable<Element> GetDirectChildren(Element? parent)
    {
        if (parent == null)
        {
            return _rootElements;
        }

        return _childrenByParent.TryGetValue(parent, out var children) ? children : [];
    }

    internal int GetNextSortIndex(Element? parent)
    {
        if (parent == null)
        {
            return _nextRootSortIndex++;
        }

        var next = _nextSortIndexByParent.GetValueOrDefault(parent);
        _nextSortIndexByParent[parent] = next + 1;
        return next;
    }
}