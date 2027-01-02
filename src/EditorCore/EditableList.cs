using System.Collections;
using System.Collections.Specialized;
using QuestViva.Engine;

namespace QuestViva.EditorCore;

public class EditableList<T> : IEditableList<T>, IDataWrapper, INotifyCollectionChanged
{
    private readonly EditorController _controller;

    private readonly QuestList<T> _source;
    private readonly List<string> _wrappedItemKeys = [];
    private readonly Dictionary<string, IEditableListItem<T>> _wrappedItems = [];
    private readonly List<IEditableListItem<T>> _wrappedItemsList = [];
    private int _nextId;

    public EditableList(EditorController controller, QuestList<T> source)
    {
        _controller = controller;
        _source = source;
        _source.Added += OnSourceAdded;
        _source.Removed += OnSourceRemoved;
        PopulateWrappedItems();
    }

    // currently unused
    public event EventHandler<DataWrapperUpdatedEventArgs> UnderlyingValueUpdated
    {
        add { }
        remove { }
    }

    public object GetUnderlyingValue()
    {
        return _source;
    }

    public string DisplayString()
    {
        throw new NotImplementedException();
    }

    public event EventHandler<EditableListUpdatedEventArgs<T>>? Added;
    public event EventHandler<EditableListUpdatedEventArgs<T>>? Removed;

    public IDictionary<string, IEditableListItem<T>> Items => _wrappedItems;

    public void Add(T item)
    {
        string? undoEntry = null;
        if (typeof(T) == typeof(string))
        {
            undoEntry = string.Format("Add '{0}'", item as string);
        }

        if (undoEntry == null)
        {
            throw new InvalidOperationException("Unknown list type");
        }

        InTransaction(undoEntry, () =>
        {
            AddInternal(item);
        });
    }

    public void Remove(params string[] keys)
    {
        string? undoEntry = null;
        if (typeof(T) == typeof(string))
        {
            undoEntry = "Remove items from list";
        }

        if (undoEntry == null)
        {
            throw new InvalidOperationException("Unknown list type");
        }

        InTransaction(undoEntry, () =>
        {
            foreach (var key in keys)
            {
                _source.RemoveByIndex(_wrappedItemKeys.IndexOf(key), UpdateSource.User);
            }
        });
    }

    public void Update(int index, T item)
    {
        string? undoEntry = null;
        if (typeof(T) == typeof(string))
        {
            undoEntry = string.Format("Update '{0}'", item as string);
        }

        if (undoEntry == null)
        {
            throw new InvalidOperationException("Unknown list type");
        }

        InTransaction(undoEntry, () =>
        {
            _source.Remove(_source[index], UpdateSource.User, index);
            _source.Add(item, UpdateSource.User, index);
        });
    }

    public void Update(string key, T item)
    {
        Update(_wrappedItemKeys.IndexOf(key), item);
    }

    public ValidationResult CanAdd(T item)
    {
        // Duplicates are allowed - a list can validly contain the same item more than once, e.g. walkthrough steps
        return new ValidationResult {Valid = true};
    }

    public IEnumerator GetEnumerator()
    {
        return _wrappedItemsList.GetEnumerator();
    }

    public IEnumerable<IEditableListItem<T>> ItemsList => _wrappedItemsList;
    public event NotifyCollectionChangedEventHandler? CollectionChanged;

    private void PopulateWrappedItems()
    {
        _wrappedItems.Clear();
        _wrappedItemsList.Clear();
        _wrappedItemKeys.Clear();
        var index = 0;

        foreach (var item in _source)
        {
            AddWrappedItem(item, EditorUpdateSource.System, index);
            index++;
        }
    }

    internal void AddInternal(T item)
    {
        _source.Add(item, UpdateSource.User);
    }

    private void AddWrappedItem(T item, EditorUpdateSource source, int index)
    {
        var key = GetUniqueId();
        IEditableListItem<T> wrappedValue = new EditableListItem<T>(key, item);
        _wrappedItems.Add(key, wrappedValue);
        _wrappedItemsList.Insert(index, wrappedValue);
        _wrappedItemKeys.Insert(index, key);

        Added?.Invoke(this,
    new EditableListUpdatedEventArgs<T> { UpdatedItem = wrappedValue, Index = index, Source = source });

        CollectionChanged?.Invoke(this,
    new NotifyCollectionChangedEventArgs(NotifyCollectionChangedAction.Add, wrappedValue, index));
    }

    private string GetUniqueId()
    {
        _nextId++;
        return "k" + _nextId;
    }

    private void RemoveWrappedItem(IEditableListItem<T> item, EditorUpdateSource source, int index)
    {
        _wrappedItems.Remove(item.Key);
        _wrappedItemsList.Remove(item);
        _wrappedItemKeys.Remove(item.Key);
        Removed?.Invoke(this, new EditableListUpdatedEventArgs<T> { UpdatedItem = item, Index = index, Source = source });

        CollectionChanged?.Invoke(this,
    new NotifyCollectionChangedEventArgs(NotifyCollectionChangedAction.Remove, item, index));
    }

    private void OnSourceAdded(object? sender, QuestListUpdatedEventArgs<T> e)
    {
        AddWrappedItem(e.UpdatedItem, (EditorUpdateSource) e.Source, e.Index);
    }

    private void OnSourceRemoved(object? sender, QuestListUpdatedEventArgs<T> e)
    {
        RemoveWrappedItem(_wrappedItems[_wrappedItemKeys[e.Index]], (EditorUpdateSource) e.Source, e.Index);
    }

    // Runs this edit in a transaction of its own, unless the caller already has one open (for
    // example to copy an inherited value onto the element first), in which case the edit joins
    // it. The transaction ends even if the edit throws, so a failed edit can't leave it open for
    // every later edit to join.
    private void InTransaction(string description, Action edit)
    {
        var logger = _controller.WorldModel.UndoLogger;
        if (logger.InTransaction)
        {
            edit();
            return;
        }

        logger.StartTransaction(description);
        try
        {
            edit();
        }
        finally
        {
            logger.EndTransaction();
        }
    }

    #region Static DataWrapper

    private static readonly EditableDataWrapper<QuestList<T>, EditableList<T>> Wrapper;

    static EditableList()
    {
        Wrapper = new EditableDataWrapper<QuestList<T>, EditableList<T>>(GetNewInstance);
    }

    public static EditableList<T> GetInstance(EditorController controller, QuestList<T> list)
    {
        return Wrapper.GetInstance(controller, list);
    }

    private static EditableList<T> GetNewInstance(EditorController controller, QuestList<T> list)
    {
        return new EditableList<T>(controller, list);
    }

    public static void Clear()
    {
        Wrapper.Clear();
    }

    #endregion
}