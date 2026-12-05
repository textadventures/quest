using System.Collections;
using System.Diagnostics.CodeAnalysis;
using System.Globalization;
using QuestViva.Common;
using QuestViva.Engine.Scripts;

namespace QuestViva.Engine.Functions;

[SuppressMessage("ReSharper", "MemberCanBePrivate.Global")]
[SuppressMessage("Performance", "CA1822:Mark members as static")]
[SuppressMessage("ReSharper", "UnusedMember.Global")]
internal class ExpressionOwner(WorldModel worldModel)
{

    private static T GetParameter<T>(object? parameter, string caller, string expectedType) where T : class
    {
        if (parameter is not T result)
        {
            throw new Exception(
                $"{caller} function expected {expectedType} parameter but was passed '{parameter ?? "null"}'");
        }

        return result;
    }

    public string Template(string? template)
    {
        ArgumentNullException.ThrowIfNull(template);
        return worldModel.Template.GetText(template)!;
    }

    public Task<string> DynamicTemplate(string? template, params Element[] obj)
    {
        ArgumentNullException.ThrowIfNull(template);
        return worldModel.Template.GetDynamicTextAsync(template, obj);
    }

    public Task<string> DynamicTemplate(string? template, string? text)
    {
        ArgumentNullException.ThrowIfNull(template);
        ArgumentNullException.ThrowIfNull(text);
        return worldModel.Template.GetDynamicTextAsync(template, text);
    }

    public bool HasString( /* Element */ object? obj, string? property)
    {
        ArgumentNullException.ThrowIfNull(obj);
        ArgumentNullException.ThrowIfNull(property);
        var element = GetParameter<Element>(obj, "HasString", "object");
        return element.Fields.HasString(property);
    }

    public string? GetString( /* Element */ object? obj, string? property)
    {
        ArgumentNullException.ThrowIfNull(obj);
        ArgumentNullException.ThrowIfNull(property);
        var element = GetParameter<Element>(obj, "GetString", "object");
        return element.Fields.GetString(property);
    }

    public bool HasBoolean( /* Element */ object? obj, string? property)
    {
        ArgumentNullException.ThrowIfNull(obj);
        ArgumentNullException.ThrowIfNull(property);
        var element = GetParameter<Element>(obj, "HasBoolean", "object");
        return element.Fields.HasType<bool>(property);
    }

    public bool GetBoolean( /* Element */ object? obj, string? property)
    {
        ArgumentNullException.ThrowIfNull(obj);
        ArgumentNullException.ThrowIfNull(property);
        var element = GetParameter<Element>(obj, "GetBoolean", "object");
        return element.Fields.GetAsType<bool>(property);
    }

    public bool HasInt( /* Element */ object? obj, string? property)
    {
        ArgumentNullException.ThrowIfNull(obj);
        ArgumentNullException.ThrowIfNull(property);
        var element = GetParameter<Element>(obj, "HasInt", "object");
        return element.Fields.HasType<int>(property);
    }

    public int GetInt( /* Element */ object? obj, string? property)
    {
        ArgumentNullException.ThrowIfNull(obj);
        ArgumentNullException.ThrowIfNull(property);
        var element = GetParameter<Element>(obj, "GetInt", "object");
        return element.Fields.GetAsType<int>(property);
    }

    public bool HasDouble( /* Element */ object? obj, string? property)
    {
        ArgumentNullException.ThrowIfNull(obj);
        ArgumentNullException.ThrowIfNull(property);
        var element = GetParameter<Element>(obj, "HasDouble", "object");
        return element.Fields.HasType<double>(property);
    }

    public double GetDouble( /* Element */ object? obj, string? property)
    {
        ArgumentNullException.ThrowIfNull(obj);
        ArgumentNullException.ThrowIfNull(property);
        var element = GetParameter<Element>(obj, "GetDouble", "object");
        return element.Fields.GetAsType<double>(property);
    }

    public bool HasScript( /* Element */ object? obj, string? property)
    {
        ArgumentNullException.ThrowIfNull(obj);
        ArgumentNullException.ThrowIfNull(property);
        var element = GetParameter<Element>(obj, "HasScript", "object");
        return element.Fields.HasType<IScript>(property);
    }

    public bool HasObject( /* Element */ object? obj, string? property)
    {
        ArgumentNullException.ThrowIfNull(obj);
        ArgumentNullException.ThrowIfNull(property);
        var element = GetParameter<Element>(obj, "HasObject", "object");
        return element.Fields.HasType<Element>(property);
    }

    public bool HasDelegateImplementation( /* Element */ object? obj, string? property)
    {
        ArgumentNullException.ThrowIfNull(obj);
        ArgumentNullException.ThrowIfNull(property);
        var element = GetParameter<Element>(obj, "HasDelegateImplementation", "object");
        return element.Fields.HasType<DelegateImplementation>(property);
    }

    public object? GetAttribute( /* Element */ object? obj, string? property)
    {
        ArgumentNullException.ThrowIfNull(obj);
        ArgumentNullException.ThrowIfNull(property);
        var element = GetParameter<Element>(obj, "GetAttribute", "object");
        return element.Fields.Get(property);
    }

    public bool HasAttribute( /* Element */ object? obj, string? property)
    {
        ArgumentNullException.ThrowIfNull(obj);
        ArgumentNullException.ThrowIfNull(property);
        var element = GetParameter<Element>(obj, "HasAttribute", "object");
        return element.Fields.Exists(property, true);
    }

    public QuestList<string> GetAttributeNames( /* Element */ object? obj, bool includeInheritedAttributes)
    {
        ArgumentNullException.ThrowIfNull(obj);
        var element = GetParameter<Element>(obj, "GetAttributeNames", "object");
        return [.. element.Fields.GetAttributeNames(includeInheritedAttributes)];
    }

    public string? GetExitByLink( /* Element */ object? from, /* Element */ object? to)
    {
        ArgumentNullException.ThrowIfNull(from);
        ArgumentNullException.ThrowIfNull(to);
        var fromElement = GetParameter<Element>(from, "GetExitByLink", "object");
        var toElement = GetParameter<Element>(to, "GetExitByLink", "object");
        return (from e in worldModel.Objects
            where e.Parent == fromElement && e.Fields[FieldDefinitions.To] == toElement
            select e.Name).FirstOrDefault();
    }

    public string? GetExitByName( /* Element */ object? parent, string? name)
    {
        ArgumentNullException.ThrowIfNull(parent);
        ArgumentNullException.ThrowIfNull(name);
        var parentElement = GetParameter<Element>(parent, "GetExitByName", "object");
        return (from e in worldModel.Objects
            where e.Parent == parentElement && e.Fields[FieldDefinitions.Alias] == name
            select e.Name).FirstOrDefault();
    }

    public bool Contains( /* Element */ object? parent, /* Element */ object? name)
    {
        ArgumentNullException.ThrowIfNull(parent);
        ArgumentNullException.ThrowIfNull(name);
        var parentElement = GetParameter<Element>(parent, "Contains", "object");
        var nameElement = GetParameter<Element>(name, "Contains", "object");
        return WorldModel.ObjectContains(parentElement, nameElement);
    }

    public QuestList<Element> NewObjectList()
    {
        return [];
    }

    public QuestList<string> NewStringList()
    {
        return [];
    }

    public QuestList<object> NewList()
    {
        return [];
    }

    public QuestDictionary<string> NewStringDictionary()
    {
        return [];
    }

    public QuestDictionary<Element> NewObjectDictionary()
    {
        return [];
    }

    public QuestDictionary<IScript> NewScriptDictionary()
    {
        return [];
    }

    public QuestDictionary<object> NewDictionary()
    {
        return [];
    }

    public bool ListContains( /* IQuestList */ object? list, object? item)
    {
        ArgumentNullException.ThrowIfNull(list);
        var questList = GetParameter<IQuestList>(list, "ListContains", "list");
        return questList.Contains(item);
    }

    public QuestList<Element> AllObjects()
    {
        var result = new QuestList<Element>();

        foreach (var item in worldModel.GetAllObjects().Where(o => o.Type == ObjectType.Object))
        {
            result.Add(item);
        }

        return result;
    }

    public QuestList<Element> AllExits()
    {
        var result = new QuestList<Element>();

        foreach (var item in worldModel.GetAllObjects().Where(o => o.Type == ObjectType.Exit))
        {
            result.Add(item);
        }

        return result;
    }

    public QuestList<Element> AllTurnScripts()
    {
        var result = new QuestList<Element>();

        foreach (var item in worldModel.GetAllObjects().Where(o => o.Type == ObjectType.TurnScript))
        {
            result.Add(item);
        }

        return result;
    }

    public QuestList<Element> AllCommands()
    {
        var result = new QuestList<Element>();
        foreach (var item in worldModel.GetAllObjects())
        {
            if (item.Type == ObjectType.Command)
            {
                result.Add(item);
            }
        }

        return result;
    }

    public int ListCount( /* ICollection */ object? list)
    {
        ArgumentNullException.ThrowIfNull(list);
        var questList = GetParameter<ICollection>(list, "ListCount", "list");
        return questList.Count;
    }

    public object? ListItem( /* IQuestList */ object? list, int index)
    {
        ArgumentNullException.ThrowIfNull(list);

        var questList = GetParameter<IQuestList>(list, "ListItem", "list");

        try
        {
            return questList[index];
        }
        catch (ArgumentOutOfRangeException ex)
        {
            throw new Exception(
                $"ListItem: index {index} is out of range for this list ({questList.Count} items, last index is {questList.Count - 1})",
                ex);
        }
    }

    public string? StringListItem( /* IQuestList */ object? list, int index)
    {
        ArgumentNullException.ThrowIfNull(list);

        var questList = GetParameter<IQuestList>(list, "StringListItem", "list");

        try
        {
            return questList[index] as string;
        }
        catch (ArgumentOutOfRangeException ex)
        {
            throw new Exception(
                $"StringListItem: index {index} is out of range for this list ({questList.Count} items, last index is {questList.Count - 1})",
                ex);
        }
    }

    public Element? ObjectListItem( /* IQuestList */ object? list, int index)
    {
        ArgumentNullException.ThrowIfNull(list);

        var questList = GetParameter<IQuestList>(list, "ObjectListItem", "list");

        try
        {
            return questList[index] as Element;
        }
        catch (ArgumentOutOfRangeException ex)
        {
            throw new Exception(
                $"ObjectListItem: index {index} is out of range for this list ({questList.Count} items, last index is {questList.Count - 1})",
                ex);
        }
    }

    public Element? GetObject(string? name)
    {
        ArgumentNullException.ThrowIfNull(name);
        return TryGetElement(ElementType.Object, name);
    }

    public Element? GetTimer(string? name)
    {
        ArgumentNullException.ThrowIfNull(name);
        return TryGetElement(ElementType.Timer, name);
    }

    private Element? TryGetElement(ElementType type, string name)
    {
        worldModel.Elements.TryGetValue(type, name, out var result);
        return result;
    }

    public string TypeOf( /* Element */ object? obj, string attribute)
    {
        ArgumentNullException.ThrowIfNull(obj);
        var element = GetParameter<Element>(obj, "TypeOf", "object");
        var value = element.Fields.Get(attribute);
        return TypeOf(value);
    }

    public string TypeOf(object? value)
    {
        return value switch
        {
            null => "null",
            DelegateImplementation implementation => implementation.TypeName,
            _ => WorldModel.ConvertTypeToTypeName(value.GetType())
        };
    }

    public async Task<object?> RunDelegateFunction( /* Element */ object? obj, string? del, params object[] parameters)
    {
        ArgumentNullException.ThrowIfNull(obj);
        ArgumentNullException.ThrowIfNull(del);
        var element = GetParameter<Element>(obj, "RunDelegateFunction", "object");

        if (element.Fields.Get(del) is not DelegateImplementation impl)
        {
            throw new Exception($"Object '{element.Name}' has no delegate implementation '{del}'");
        }

        var paramNames = impl.Definition.Fields[FieldDefinitions.ParamNames];
        CheckArgumentCount($"{element.Name}.{del}", parameters.Length, paramNames?.Count ?? 0);

        var paramValues = new Parameters();

        var cnt = 0;
        foreach (var p in parameters)
        {
            paramValues.Add((string) paramNames![cnt]!, p);
            cnt++;
        }

        return await worldModel.RunDelegateScriptAsync(impl.Implementation.Fields[FieldDefinitions.Script]!, paramValues, element);
    }

    // Too many arguments to a function called from an expression used to fail with a bare "Index
    // was out of range". Too few is allowed, unlike in the "call" script (FunctionCallScript): the
    // missing parameters are undefined, and functions such as QuickParams check them with IsDefined
    // to take optional arguments.
    internal static void CheckArgumentCount(string function, int passed, int expected)
    {
        if (passed > expected)
        {
            throw new Exception(
                $"Too many parameters passed to {function} function - {passed} passed, but only {expected} expected");
        }
    }

    // A value as an error message shows it: its Quest type name, and the value itself.
    internal static string DescribeValue(object? value)
    {
        if (value == null)
        {
            return "null";
        }

        string typeName;
        try
        {
            typeName = WorldModel.ConvertTypeToTypeName(value.GetType());
        }
        catch (ArgumentOutOfRangeException)
        {
            typeName = value.GetType().Name;
        }

        var text = value switch
        {
            string s => $"\"{s}\"",
            Element e => e.Name,
            double d => d.ToString(CultureInfo.InvariantCulture),
            int i => i.ToString(CultureInfo.InvariantCulture),
            bool b => b ? "true" : "false",
            // A list, dictionary or script has no short form worth showing
            _ => null
        };
        return text == null ? $"a {typeName}" : $"{typeName} {text}";
    }

    // ReSharper disable once InconsistentNaming
    public string SafeXML(string? input)
    {
        ArgumentNullException.ThrowIfNull(input);
        return Utility.SafeXML(input);
    }

    public bool IsRegexMatch(string? regexPattern, string? input)
    {
        ArgumentNullException.ThrowIfNull(regexPattern);
        ArgumentNullException.ThrowIfNull(input);
        return Utility.IsRegexMatch(regexPattern, input);
    }

    public bool IsRegexMatch(string? regexPattern, string? input, string? cacheId)
    {
        ArgumentNullException.ThrowIfNull(regexPattern);
        ArgumentNullException.ThrowIfNull(input);
        ArgumentNullException.ThrowIfNull(cacheId);

        return Utility.IsRegexMatch(regexPattern, input, worldModel.RegexCache, cacheId);
    }

    public int GetMatchStrength(string? regexPattern, string? input)
    {
        ArgumentNullException.ThrowIfNull(regexPattern);
        ArgumentNullException.ThrowIfNull(input);

        return Utility.GetMatchStrength(regexPattern, input);
    }

    public int GetMatchStrength(string? regexPattern, string? input, string? cacheId)
    {
        ArgumentNullException.ThrowIfNull(regexPattern);
        ArgumentNullException.ThrowIfNull(input);
        ArgumentNullException.ThrowIfNull(cacheId);

        return Utility.GetMatchStrength(regexPattern, input, worldModel.RegexCache, cacheId);
    }

    public QuestDictionary<string> Populate(string? regexPattern, string? input)
    {
        ArgumentNullException.ThrowIfNull(regexPattern);
        ArgumentNullException.ThrowIfNull(input);

        return Utility.Populate(regexPattern, input);
    }

    public QuestDictionary<string> Populate(string? regexPattern, string? input, string? cacheId)
    {
        ArgumentNullException.ThrowIfNull(regexPattern);
        ArgumentNullException.ThrowIfNull(input);
        ArgumentNullException.ThrowIfNull(cacheId);

        return Utility.Populate(regexPattern, input, worldModel.RegexCache, cacheId);
    }

    public object? DictionaryItem( /* IDictionary */ object? obj, string? key)
    {
        ArgumentNullException.ThrowIfNull(obj);
        ArgumentNullException.ThrowIfNull(key);

        var dictionary = GetParameter<IDictionary>(obj, "DictionaryItem", "dictionary");
        return dictionary[key];
    }

    public string? StringDictionaryItem( /* IDictionary */ object? obj, string? key)
    {
        ArgumentNullException.ThrowIfNull(obj);
        ArgumentNullException.ThrowIfNull(key);

        var dictionary = GetParameter<IDictionary>(obj, "StringDictionaryItem", "dictionary");
        return dictionary[key] as string;
    }

    public Element? ObjectDictionaryItem( /* IDictionary */ object? obj, string? key)
    {
        ArgumentNullException.ThrowIfNull(obj);
        ArgumentNullException.ThrowIfNull(key);

        var dictionary = GetParameter<IDictionary>(obj, "ObjectDictionaryItem", "dictionary");
        return dictionary[key] as Element;
    }

    public IScript? ScriptDictionaryItem( /* IDictionary */ object? obj, string? key)
    {
        ArgumentNullException.ThrowIfNull(obj);
        ArgumentNullException.ThrowIfNull(key);

        var dictionary = GetParameter<IDictionary>(obj, "ScriptDictionaryItem", "dictionary");
        return dictionary[key] as IScript;
    }

    public async Task<string> ShowMenu(string? caption, QuestDictionary<string>? options, bool allowCancel)
    {
        ArgumentNullException.ThrowIfNull(caption);
        ArgumentNullException.ThrowIfNull(options);

        if (worldModel.Version >= WorldModelVersion.v540 && worldModel.Version < WorldModelVersion.v600)
        {
            throw new Exception(
                "The 'ShowMenu' function is not supported for games with WorldModel version 540–580. Use the 'show menu' script command instead, or set the game's WorldModel version to 600 or later.");
        }

        var inline = worldModel.Version >= WorldModelVersion.v600;
        if (inline && options.Count == 0)
        {
            // An inline menu with no options would leave nothing to click or type, and an
            // uncancellable one swallows everything else - i.e. a wedged game. The 'show menu'
            // script command has always rejected this; only the inline path is guarded here so
            // pre-v600 games keep whatever the dialog did with it.
            throw new Exception("No menu options specified");
        }

        var menuData = new MenuData(caption, options, allowCancel) {Inline = inline};
        var tcs = WorldModel.BeginPrompt(ref worldModel._menuTcs);
        if (inline)
        {
            await worldModel.ShowInlinePromptAsync(caption, [.. options.Keys], [.. options.Values],
                allowCancel, result => tcs.TrySetResult(result));
        }
        else
        {
            await worldModel.PrintAsync(caption);
        }

        worldModel.PlayerUi.ShowMenu(menuData);
        worldModel.BeginPendingCallback();
        worldModel.SignalTurnSuspended();
        string? result = null;
        try
        {
            result = await tcs.Task;
            if (result != null) await worldModel.PrintInlinePromptResponseAsync(options[result], echoBefore620: true);
            return result ?? string.Empty;
        }
        finally
        {
            await worldModel.EndInlinePromptAsync(answered: result != null);
            await worldModel.EndPendingCallbackAsync();
            worldModel.SignalTurnSuspended(resolveTurn: false);
        }
    }

    public async Task<string> ShowMenu(string? caption, QuestList<string>? options, bool allowCancel)
    {
        ArgumentNullException.ThrowIfNull(caption);
        ArgumentNullException.ThrowIfNull(options);
        // A list can have the same option twice (two objects with the same alias). Each is
        // both the key and the text, so one entry is enough.
        var optionsDict = options.Distinct().ToDictionary(o => o);
        return await ShowMenu(caption, [.. optionsDict], allowCancel);
    }

    public bool DictionaryContains( /* IDictionary */ object? obj, string? key)
    {
        ArgumentNullException.ThrowIfNull(obj);
        ArgumentNullException.ThrowIfNull(key);

        var dictionary = GetParameter<IDictionary>(obj, "DictionaryContains", "dictionary");
        return dictionary.Contains(key);
    }

    public int DictionaryCount(IDictionary? obj)
    {
        ArgumentNullException.ThrowIfNull(obj);
        var dictionary = GetParameter<IDictionary>(obj, "DictionaryCount", "dictionary");
        return dictionary.Count;
    }

    public int ToInt(string? number)
    {
        ArgumentNullException.ThrowIfNull(number);
        return int.Parse(number, CultureInfo.InvariantCulture);
    }

    // So that ToInt works on anything IsInt says it will.
    public int ToInt(int number) => number;

    // Truncates towards zero, like cast(x, "int"), so that Floor and friends (which return a
    // double) have an obvious way to an int. IsInt still says false for a double: it answers
    // whether a value already is a whole number, which 4.9 isn't. A value outside int's range is
    // an error rather than the garbage a plain (int) cast would give.
    public int ToInt(double number)
    {
        var truncated = Math.Truncate(number);
        if (double.IsNaN(truncated) || truncated < int.MinValue || truncated > int.MaxValue)
        {
            throw new ArgumentOutOfRangeException(nameof(number),
                $"ToInt can't convert {number.ToString(CultureInfo.InvariantCulture)} to an int, as it's out of range");
        }

        return (int) truncated;
    }

    public double ToDouble(string? number)
    {
        ArgumentNullException.ThrowIfNull(number);
        return double.Parse(number, CultureInfo.InvariantCulture);
    }

    // So that ToDouble works on anything IsDouble says it will. An int widens to this overload.
    public double ToDouble(double number) => number;

    public string ToString(int number)
    {
        return number.ToString(CultureInfo.InvariantCulture);
    }

    public string ToString(double number)
    {
        return number.ToString(CultureInfo.InvariantCulture);
    }

    public string? ToString(object? obj)
    {
        ArgumentNullException.ThrowIfNull(obj);
        return Convert.ToString(obj, CultureInfo.InvariantCulture);
    }

    // Whether ToInt will accept value: an int, or a string that converts to one. Takes any value
    // so that it can check a variable that might hold either.
    public bool IsInt(object? value) => value switch
    {
        int => true,
        string number => int.TryParse(number, NumberStyles.Integer, CultureInfo.InvariantCulture, out _),
        _ => false
    };

    // Whether ToDouble will accept value: an int, a double, or a string that converts to one.
    public bool IsDouble(object? value) => value switch
    {
        int or double => true,
        string number => double.TryParse(number,
            NumberStyles.AllowDecimalPoint |
            NumberStyles.AllowLeadingSign,
            CultureInfo.InvariantCulture, out _),
        _ => false
    };

    public async Task<string> GetInput()
    {
        if (worldModel.Version >= WorldModelVersion.v540 && worldModel.Version < WorldModelVersion.v600)
        {
            throw new Exception(
                "The 'GetInput' function is not supported for games with WorldModel version 540–580. Use the 'get input' script command instead, or set the game's WorldModel version to 600 or later.");
        }

        worldModel._commandOverride = true;
        var tcs = WorldModel.BeginPrompt(ref worldModel._commandInputTcs);
        worldModel.BeginPendingCallback();
        worldModel.SignalTurnSuspended();
        try
        {
            return await tcs.Task;
        }
        finally
        {
            worldModel._commandOverride = false;
            await worldModel.EndPendingCallbackAsync();
            worldModel.SignalTurnSuspended(resolveTurn: false);
        }
    }

    // ReSharper disable once InconsistentNaming
    public async Task<string> GetFileURL(string? filename)
    {
        ArgumentNullException.ThrowIfNull(filename);
        return await worldModel.GetExternalUrlAsync(filename);
    }

    public string? GetFileData(string? filename)
    {
        ArgumentNullException.ThrowIfNull(filename);
        return worldModel.GetResourceData(filename);
    }

    // This was added for Quest 5.8. Should be a responsibility of the front-end, not WorldModel.
    public string GetExternalFileData(string filename)
    {
        throw new Exception("GetExternalFileData is not supported");
    }

    // This was added for Quest 5.8. Should be a responsibility of the front-end, not WorldModel.
    public string SetExternalFileData(string filename, string content)
    {
        throw new Exception("SetExternalFileData is not supported");
    }

    public string GetUniqueElementName(string? name)
    {
        ArgumentNullException.ThrowIfNull(name);
        return worldModel.GetUniqueElementName(name);
    }

    public async Task<bool> Ask(string? caption)
    {
        ArgumentNullException.ThrowIfNull(caption);

        if (worldModel.Version >= WorldModelVersion.v540 && worldModel.Version < WorldModelVersion.v600)
        {
            throw new Exception(
                "The 'Ask' function is not supported for games with WorldModel version 540–580. Use the 'ask' script command instead, or set the game's WorldModel version to 600 or later.");
        }

        var inline = worldModel.Version >= WorldModelVersion.v600;
        var tcs = WorldModel.BeginPrompt(ref worldModel._questionTcs);
        if (inline)
        {
            await worldModel.ShowInlineQuestionAsync(caption, result => tcs.TrySetResult(result));
        }

        worldModel.PlayerUi.ShowQuestion(caption, inline);
        worldModel.BeginPendingCallback();
        worldModel.SignalTurnSuspended();
        var answered = false;
        try
        {
            var result = await tcs.Task;
            answered = true;
            await worldModel.PrintInlineQuestionResponseAsync(result);
            return result;
        }
        finally
        {
            await worldModel.EndInlinePromptAsync(answered);
            await worldModel.EndPendingCallbackAsync();
            worldModel.SignalTurnSuspended(resolveTurn: false);
        }
    }

    public int GetRandomInt(int min, int max)
    {
        // The .net implementation of Random.Next defines the minValue as the
        // inclusive lower bound, but maxValue as the Exclusive upper bound.
        // It makes a bit more sense for maxValue to be inclusive, so we add 1.
        return worldModel.Random.Next(min, max + 1);
    }

    public double GetRandomDouble()
    {
        return worldModel.Random.NextDouble();
    }

    public Task<object?> Eval(string? expression)
    {
        ArgumentNullException.ThrowIfNull(expression);
        return Eval(expression, null);
    }

    public Task<object?> Eval(string? expression, /* IDictionary */ object? obj)
    {
        ArgumentNullException.ThrowIfNull(expression);
        var parameters = obj == null ? null : GetParameter<IDictionary>(obj, "Eval", "dictionary");
        var expr = new ExpressionDynamic(expression, new ScriptContext(worldModel));
        var context = new Context();
        if (parameters != null)
        {
            context.Parameters = new Parameters(parameters);
        }

        return expr.ExecuteAsync(context);
    }

    public Element Clone( /* Element */ object? obj)
    {
        ArgumentNullException.ThrowIfNull(obj);
        var element = GetParameter<Element>(obj, "Clone", "object");
        var newElement = element.Clone();
        return newElement;
    }

    public Element ShallowClone( /* Element */ object? obj)
    {
        ArgumentNullException.ThrowIfNull(obj);
        var element = GetParameter<Element>(obj, "Clone", "object");
        var newElement = element.ShallowClone();
        return newElement;
    }

    public bool DoesInherit( /* Element */ object? obj, string? typeName)
    {
        ArgumentNullException.ThrowIfNull(obj);
        ArgumentNullException.ThrowIfNull(typeName);
        var element = GetParameter<Element>(obj, "DoesInherit", "object");
        var type = worldModel.Elements.Get(ElementType.ObjectType, typeName);
        return element.Fields.InheritsTypeRecursive(type);
    }

    public QuestList<string> ListCombine(QuestList<string>? list1, QuestList<string>? list2)
    {
        return ListCombine<string>(list1, list2);
    }

    public QuestList<Element> ListCombine(QuestList<Element>? list1, QuestList<Element>? list2)
    {
        return ListCombine<Element>(list1, list2);
    }

    public QuestList<object> ListCombine(QuestList<object>? list1, QuestList<object>? list2)
    {
        return ListCombine<object>(list1, list2);
    }

    private QuestList<T> ListCombine<T>(QuestList<T>? list1, QuestList<T>? list2)
    {
        if (list1 == null) return [.. list2 ?? []];
        if (list2 == null) return [.. list1];
        return list1.MergeLists(list2);
    }

    public QuestList<string> ListExclude(QuestList<string>? list, string? str)
    {
        ArgumentNullException.ThrowIfNull(list);
        ArgumentNullException.ThrowIfNull(str);
        return list.Exclude(str);
    }

    public QuestList<Element> ListExclude(QuestList<Element>? list, Element? element)
    {
        ArgumentNullException.ThrowIfNull(list);
        ArgumentNullException.ThrowIfNull(element);
        return list.Exclude(element);
    }

    public QuestList<object> ListExclude(QuestList<object>? list, Element? element)
    {
        ArgumentNullException.ThrowIfNull(list);
        ArgumentNullException.ThrowIfNull(element);
        return list.Exclude(element);
    }

    public QuestList<string> ListExclude(QuestList<string>? list, QuestList<string>? excludeList)
    {
        ArgumentNullException.ThrowIfNull(list);
        ArgumentNullException.ThrowIfNull(excludeList);
        return list.Exclude(excludeList);
    }

    public QuestList<Element> ListExclude(QuestList<Element>? list, QuestList<Element>? excludeList)
    {
        ArgumentNullException.ThrowIfNull(list);
        ArgumentNullException.ThrowIfNull(excludeList);
        return list.Exclude(excludeList);
    }

    public QuestList<object> ListExclude(QuestList<object>? list, QuestList<object>? excludeList)
    {
        ArgumentNullException.ThrowIfNull(list);
        ArgumentNullException.ThrowIfNull(excludeList);
        return list.Exclude(excludeList);
    }

    public QuestList<Element> GetAllChildObjects( /* Element */ object? obj)
    {
        ArgumentNullException.ThrowIfNull(obj);
        var element = GetParameter<Element>(obj, "GetAllChildObjects", "object");
        return GetAllChildren(element, ObjectType.Object);
    }

    private QuestList<Element> GetAllChildren( /* Element */ object? obj, ObjectType type)
    {
        ArgumentNullException.ThrowIfNull(obj);
        var element = GetParameter<Element>(obj, "GetAllChildren", "object");
        var result = new QuestList<Element>();
        var visited = new HashSet<Element>();
        CollectChildren(element, type, result, visited);
        return result;
    }

    private void CollectChildren(Element element, ObjectType type, QuestList<Element> result, HashSet<Element> visited)
    {
        foreach (var child in worldModel.Elements.GetDirectChildren(element)
                     .Where(e => e.ElemType == ElementType.Object && e.Type == type))
        {
            if (!visited.Add(child)) continue;
            result.Add(child);
            CollectChildren(child, type, result, visited);
        }
    }

    public QuestList<Element> GetDirectChildren( /* Element */ object? obj)
    {
        ArgumentNullException.ThrowIfNull(obj);
        var element = GetParameter<Element>(obj, "GetDirectChildren", "object");
        return [.. worldModel.Elements.GetDirectChildren(element)
                .Where(e => e.ElemType == ElementType.Object && e.Type == ObjectType.Object)];
    }

    public bool IsGameRunning()
    {
        return worldModel.State != GameState.Finished;
    }

    public QuestList<Element> ObjectListSort( /* QuestList<Element> */ object? obj, params string[] attribute)
    {
        ArgumentNullException.ThrowIfNull(obj);
        var list = GetParameter<QuestList<Element>>(obj, "ObjectListSort", "objectlist");
        var result = list.OrderBy(e => e.Fields.Get(attribute[0]));
        for (var i = 1; i < attribute.Length; i++)
        {
            var idx = i; // need a local copy of i for the lambda
            result = result.ThenBy(e => e.Fields.Get(attribute[idx]));
        }

        return [.. result];
    }

    public QuestList<Element> ObjectListSortDescending( /* QuestList<Element> */ object? obj, params string[] attribute)
    {
        ArgumentNullException.ThrowIfNull(obj);
        var list = GetParameter<QuestList<Element>>(obj, "ObjectListSortDescending", "objectlist");
        return [.. ObjectListSort(list, attribute).Reverse()];
    }

    public QuestList<string> StringListSort( /* QuestList<string> */ object? obj)
    {
        ArgumentNullException.ThrowIfNull(obj);
        var list = GetParameter<QuestList<string>>(obj, "StringListSort", "objectlist");
        return [.. list.OrderBy(item => item)];
    }

    public QuestList<string> StringListSortDescending( /* QuestList<string> */ object? obj)
    {
        ArgumentNullException.ThrowIfNull(obj);
        var list = GetParameter<QuestList<string>>(obj, "StringListSortDescending", "objectlist");
        return [.. StringListSort(list).Reverse()];
    }

    public string? GetUiOption(string? optionName)
    {
        ArgumentNullException.ThrowIfNull(optionName);
        return optionName is "UseGameFont" or "UseGameColours" ? "true" : null;
    }
}