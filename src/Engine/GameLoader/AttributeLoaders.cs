using System.Globalization;
using System.Text;
using System.Text.RegularExpressions;
using System.Xml.Linq;
using QuestViva.Engine.Types;

// ReSharper disable UnusedType.Local

namespace QuestViva.Engine.GameLoader;

internal partial class GameLoader
{
    private readonly Dictionary<string, IValueLoader> _valueLoaders = [];

    private void AddLoaders(LoadMode mode)
    {
        IAttributeLoader[] attributeLoaders =
        [
            new BooleanLoader(),
            new DoubleLoader(),
            new EditorSimplePatternLoader(), // Edit mode only (SupportsMode returns false for Play)
            new IntLoader(),
            new ListExtensionLoader(),
            new ObjectListLoader(),
            new ObjectReferenceLoader(),
            new ScriptLoader(),
            new SimpleObjectDictionaryLoader(),
            new SimplePatternLoader(),       // Play mode only (SupportsMode returns false for Edit)
            new SimpleStringDictionaryLoader(),
            new SimpleStringListLoader(),
            new StringLoader(),
        ];
        foreach (var loader in attributeLoaders) AddLoader(loader, mode);

        IValueLoader[] valueLoaders =
        [
            // from AttributeLoaders
            new BooleanLoader(),
            new DoubleLoader(),
            new IntLoader(),
            new NullLoader(),
            new ObjectListLoader(),
            new ObjectReferenceLoader(),
            new ScriptLoader(),
            new StringLoader(),
            // from ExtendedAttributeLoaders
            new DictionaryLoader(),
            new ListLoader(),
            new ObjectDictionaryLoader(),
            new ScriptDictionaryLoader(),
            new StringDictionaryLoader(),
            new StringListLoader(),
        ];
        foreach (var loader in valueLoaders) AddValueLoader(loader);
    }

    private void AddLoader(IAttributeLoader loader, LoadMode mode)
    {
        if (!loader.SupportsMode(mode))
        {
            return;
        }

        AttributeLoaders.Add(loader.AppliesTo, loader);
        loader.GameLoader = this;
    }

    private void AddValueLoader(IValueLoader loader)
    {
        _valueLoaders.Add(loader.AppliesTo, loader);
        loader.GameLoader = this;
    }

    private object? ReadXmlValue(string? type, XElement xml)
    {
        type ??= xml.IsEmpty ? "boolean" : "string";

        if (_valueLoaders.TryGetValue(type, out var loader))
        {
            return loader.GetValue(xml);
        }

        AddError($"Unrecognised nested attribute type '{type}'");

        return null;
    }

    private delegate void AddErrorHandler(string error);

    private interface IAttributeLoader
    {
        string AppliesTo { get; }
        GameLoader GameLoader { set; }
        void Load(Element element, string attribute, string value);
        bool SupportsMode(LoadMode mode);
    }

    private interface IValueLoader
    {
        string AppliesTo { get; }
        GameLoader GameLoader { set; }
        object? GetValue(XElement xml);
    }

    // A null item in a list or dictionary, saved as <value type="null"/> by FieldSaver.SaveValue.
    // Only a value loader: a null attribute is not saved at all.
    private class NullLoader : IValueLoader
    {
        public string AppliesTo => "null";
        public GameLoader GameLoader { private get; set; } = null!;

        public object? GetValue(XElement xml)
        {
            return null;
        }
    }

    private abstract class AttributeLoaderBase : IAttributeLoader
    {
        public abstract string AppliesTo { get; }
        public abstract void Load(Element element, string attribute, string value);

        public GameLoader GameLoader { protected get; set; } = null!;

        public virtual bool SupportsMode(LoadMode mode)
        {
            return true;
        }
    }

    private abstract class BasicAttributeLoaderBase : AttributeLoaderBase, IValueLoader
    {
        public object? GetValue(XElement xml)
        {
            var value = GetValueFromString(xml.Value, "(nested)");
            if (value is ValidAttributeLoadResult validResult)
            {
                return validResult.Value;
            }

            return null;
        }

        public override void Load(Element element, string attribute, string value)
        {
            var result = GetValueFromString(value, $"{element.Name}.{attribute}");
            if (result is ValidAttributeLoadResult validResult)
            {
                element.Fields.Set(attribute, validResult.Value);
            }
        }

        protected abstract AttributeLoadResult GetValueFromString(string s, string errorSource);

        protected abstract record AttributeLoadResult;

        protected record InvalidAttributeLoadResult : AttributeLoadResult;

        protected record ValidAttributeLoadResult(object Value) : AttributeLoadResult;
    }

    private class SimpleStringListLoader : AttributeLoaderBase
    {
        public override string AppliesTo => "simplestringlist";

        public override void Load(Element element, string attribute, string value)
        {
            var values = GetValues(value);
            element.Fields.Set(attribute, new QuestList<string>(values));
        }

        protected static string[] GetValues(string value)
        {
            var values = value.Contains('\n')
                ? Utility.SplitIntoLines(value).ToArray()
                : Utility.ListSplit(value);
            return values;
        }
    }

    private class ListExtensionLoader : SimpleStringListLoader
    {
        public override string AppliesTo => "listextend";

        public override void Load(Element element, string attribute, string value)
        {
            var values = GetValues(value);
            element.Fields.AddFieldExtension(attribute, new QuestList<string>(values, true));
        }
    }

    private class ObjectListLoader : AttributeLoaderBase, IValueLoader
    {
        public override string AppliesTo => "objectlist";

        public object GetValue(XElement xml)
        {
            return new LazyObjectList(GetValues(xml.Value));
        }

        public override void Load(Element element, string attribute, string value)
        {
            var values = GetValues(value);
            element.Fields.LazyFields.AddObjectList(attribute, values);
        }

        private static IEnumerable<string> GetValues(string value)
        {
            var values = value.Contains('\n')
                ? Utility.SplitIntoLines(value).ToArray()
                : Utility.ListSplit(value);
            return values.Where(v => v.Length > 0);
        }
    }

    private class ScriptLoader : AttributeLoaderBase, IValueLoader
    {
        public override string AppliesTo => "script";

        public object GetValue(XElement xml)
        {
            return new LazyScript(xml.Value);
        }

        public override void Load(Element element, string attribute, string value)
        {
            element.Fields.LazyFields.AddScript(attribute, value);
        }
    }

    private class StringLoader : AttributeLoaderBase, IValueLoader
    {
        public override string AppliesTo => "string";

        public object GetValue(XElement xml)
        {
            return xml.Value;
        }

        public override void Load(Element element, string attribute, string value)
        {
            element.Fields.Set(attribute, value);
        }
    }

    // Numbers are saved in the invariant culture, but an int used to be saved in the author's
    // culture. Some write a minus sign as U+2212 (sv-SE, nb-NO, fi-FI), and some put a bidi mark
    // before it (ar, fa: U+200E, U+200F or U+061C). Read those as "-" so the files still load.
    private static string InvariantMinus(string s)
    {
        if (s.All(char.IsAscii))
        {
            return s;
        }

        var result = new StringBuilder(s.Length);
        foreach (var c in s)
        {
            if (c == '\u2212')
            {
                result.Append('-');
            }
            else if (char.GetUnicodeCategory(c) != UnicodeCategory.Format)
            {
                result.Append(c);
            }
        }

        return result.ToString();
    }

    private class DoubleLoader : BasicAttributeLoaderBase
    {
        public override string AppliesTo => "double";

        protected override AttributeLoadResult GetValueFromString(string s, string errorSource)
        {
            // NumberStyles.Float takes the exponent form DoubleSaver writes for a very small or
            // large number ("1E-07", "1E+20").
            if (double.TryParse(InvariantMinus(s), NumberStyles.Float, CultureInfo.InvariantCulture, out var num))
            {
                return new ValidAttributeLoadResult(num);
            }

            GameLoader.AddError($"Invalid number specified '{errorSource} = {s}'");
            return new InvalidAttributeLoadResult();
        }
    }

    private class IntLoader : BasicAttributeLoaderBase
    {
        public override string AppliesTo => "int";

        protected override AttributeLoadResult GetValueFromString(string s, string errorSource)
        {
            if (int.TryParse(InvariantMinus(s), NumberStyles.Integer, CultureInfo.InvariantCulture, out var num))
            {
                return new ValidAttributeLoadResult(num);
            }

            GameLoader.AddError($"Invalid number specified '{errorSource} = {s}'");
            return new InvalidAttributeLoadResult();
        }
    }

    private class BooleanLoader : BasicAttributeLoaderBase
    {
        public override string AppliesTo => "boolean";

        protected override AttributeLoadResult GetValueFromString(string s, string errorSource)
        {
            switch (s)
            {
                case "":
                case "true":
                    return new ValidAttributeLoadResult(true);
                case "false":
                    return new ValidAttributeLoadResult(false);
                default:
                    GameLoader.AddError($"Invalid boolean specified '{errorSource} = {s}'");
                    return new InvalidAttributeLoadResult();
            }
        }
    }

    private partial class SimplePatternLoader : AttributeLoaderBase
    {
        public override string AppliesTo => "simplepattern";
        // TO DO: It would be nice if we could also specify optional text in square brackets
        // e.g. ask man about[ the] #subject#

        [GeneratedRegex("#([A-Za-z]\\w+)#")]
        private partial Regex PatternVariableRegex();

        [GeneratedRegex(@",\s+")]
        private partial Regex CommaWhitespaceRegex();

        public override void Load(Element element, string attribute, string value)
        {
            if (element.Fields.GetAsType<bool>("isverb"))
            {
                element.Fields.LazyFields.AddAction(() =>
                {
                    // use LazyField as we need the separator attribute to exist to create
                    // the correct regex
                    LoadVerb(element, attribute, value);
                });
            }
            else
            {
                LoadCommand(element, attribute, value);
            }
        }

        public void LoadEditorExpression(Element element, string attribute, string value)
        {
            // Parameters absorb the whitespace around them (see MatchReplaceBalanced), so drop
            // any after a comma here - otherwise "GetBoolean(#object#, #flag#)" would only match
            // expressions with exactly one space after the comma.
            value = CommaWhitespaceRegex().Replace(value, ",");
            LoadCommand(element, attribute, value, MatchReplaceBalanced);
        }

        private void LoadCommand(Element element, string attribute, string value)
        {
            LoadCommand(element, attribute, value, MatchReplace);
        }

        private void LoadCommand(Element element, string attribute, string value, MatchEvaluator matchReplace)
        {
            value = value.Replace("(", @"\(").Replace(")", @"\)").Replace(".", @"\.").Replace("?", @"\?");
            value = PatternVariableRegex().Replace(value, matchReplace);

            if (value.Contains('#'))
            {
                GameLoader.AddError($"Invalid command pattern '{element.Name}.{attribute} = {value}'");
            }

            // Now split semicolon separated command patterns
            var patterns = Utility.ListSplit(value);
            var result = string.Empty;
            foreach (var pattern in patterns)
            {
                if (result.Length > 0)
                {
                    result += "|";
                }

                result += "^" + pattern + "$";
            }

            element.Fields.Set(attribute, result);
        }

        private static string MatchReplace(Match m)
        {
            // "#blah#" needs to be converted to "(?<blah>.*)"
            return "(?<" + m.Groups[1].Value + ">.*)";
        }

        // Matches only text whose brackets are balanced, treating "..." string literals as opaque,
        // so the parameters of an expression template like "ShowMenu(#caption#, #options#, #allowcancel#)"
        // split on top-level commas only - not on the comma inside a nested Split("a;b", ";").
        // Bracket depth is tracked as a stack of captures on a .NET balancing group.
        //
        // The group is numbered rather than named because Utility.Populate and GetMatchStrength
        // treat every non-numeric group name as a template parameter. The number is large because
        // .NET also numbers named groups 1, 2, 3...; reusing one of those numbers would merge
        // the depth stack into that parameter's group.
        private const string BracketDepthGroup = "1000";

        private const string BalancedExpression =
            $$"""(?>"(?:[^"\\]|\\.)*"|[^"()\[\]{}]|[(\[{](?<{{BracketDepthGroup}}>)|[)\]}](?<-{{BracketDepthGroup}}>))*(?({{BracketDepthGroup}})(?!))""";

        // The parameter's value is trimmed: surrounding whitespace is matched outside the group,
        // and the value itself is either empty or starts and ends with a non-space character. So
        // "ShowMenu(caption, options, false)" gives allowcancel "false", not " false", which the
        // editor's yes/no dropdown wouldn't recognise.
        private static string MatchReplaceBalanced(Match m)
        {
            return @"\s*(?<" + m.Groups[1].Value + @">(?:(?!\s)" + BalancedExpression + @"(?<!\s))?)\s*";
        }

        private static void LoadVerb(Element element, string attribute, string value)
        {
            element.Fields.Set(attribute,
                Utility.ConvertVerbSimplePattern(value, element.Fields[FieldDefinitions.Separator]));

            var verbs = value.Split(';');
            element.Fields[FieldDefinitions.DisplayVerb] = verbs[0].Replace("#object#", string.Empty).Trim();
        }

        public override bool SupportsMode(LoadMode mode)
        {
            return mode == LoadMode.Play;
        }
    }

    private class EditorSimplePatternLoader : AttributeLoaderBase
    {
        private readonly SimplePatternLoader _patternLoader = new();

        public override string AppliesTo => "simplepattern";

        public override void Load(Element element, string attribute, string value)
        {
            if (element.ElemType == ElementType.Editor)
            {
                // For Editor elements, use the normal pattern loader to convert this
                // simple pattern to a regex. These patterns match expressions rather than player
                // input, so their parameters must be bracket-balanced.
                _patternLoader.LoadEditorExpression(element, attribute, value);

                if (attribute == FieldDefinitions.Pattern.Property)
                {
                    // Save the original pattern for convenience so we can generate expression easily
                    element.Fields[FieldDefinitions.OriginalPattern] = value;
                }
            }
            else
            {
                // For all other element types, create an EditorCommandPattern so the pattern
                // can be edited as a simple string
                element.Fields.Set(attribute, new EditorCommandPattern(value));
            }
        }

        public override bool SupportsMode(LoadMode mode)
        {
            return mode == LoadMode.Edit;
        }
    }

    private class SimpleStringDictionaryLoader : AttributeLoaderBase
    {
        public override string AppliesTo => "simplestringdictionary";

        public override void Load(Element element, string attribute, string value)
        {
            var result = new QuestDictionary<string>();

            var values = Utility.ListSplit(value);
            foreach (var pair in values)
            {
                if (pair.Length <= 0)
                {
                    continue;
                }

                var trimmedPair = pair.Trim();
                var splitPos = trimmedPair.IndexOf('=');
                if (splitPos == -1)
                {
                    GameLoader.AddError(
                        $"Missing '=' in dictionary element '{trimmedPair}' in '{element.Name}.{attribute}'");
                    return;
                }

                var key = trimmedPair[..splitPos].Trim();
                var dictValue = trimmedPair[(splitPos + 1)..].Trim();
                if (result.ContainsKey(key))
                {
                    // QuestDictionary.Add throws ArgumentException ("Argument_AddingDuplicateWithKey")
                    // on a duplicate key, which would otherwise escape uncaught all the way past
                    // WorldModel.InitialiseEdit() as a raw, untranslated exception (AOT trimming
                    // strips its message resources - see WasmEditorBridge.Initialise) instead of a
                    // friendly, actionable error like the one immediately below for a missing '='.
                    GameLoader.AddError(
                        $"Duplicate key '{key}' in dictionary element '{trimmedPair}' in '{element.Name}.{attribute}'");
                    return;
                }

                result.Add(key, dictValue);
            }

            element.Fields.Set(attribute, result);
        }
    }

    private class SimpleObjectDictionaryLoader : AttributeLoaderBase
    {
        public override string AppliesTo => "simpleobjectdictionary";

        public override void Load(Element element, string attribute, string value)
        {
            var result = new Dictionary<string, string?>();

            var values = Utility.ListSplit(value);
            foreach (var pair in values)
            {
                if (pair.Length <= 0)
                {
                    continue;
                }

                var trimmedPair = pair.Trim();
                var splitPos = trimmedPair.IndexOf('=');
                if (splitPos == -1)
                {
                    GameLoader.AddError(
                        $"Missing '=' in dictionary element '{trimmedPair}' in '{element.Name}.{attribute}'");
                    return;
                }

                var key = trimmedPair[..splitPos].Trim();
                var dictValue = trimmedPair[(splitPos + 1)..].Trim();
                if (result.ContainsKey(key))
                {
                    // Same duplicate-key crash risk as SimpleStringDictionaryLoader above -
                    // Dictionary.Add throws uncaught on a repeated key instead of a friendly error.
                    GameLoader.AddError(
                        $"Duplicate key '{key}' in dictionary element '{trimmedPair}' in '{element.Name}.{attribute}'");
                    return;
                }

                result.Add(key, dictValue);
            }

            element.Fields.LazyFields.AddObjectDictionary(attribute, result);
        }
    }

    private class ObjectReferenceLoader : AttributeLoaderBase, IValueLoader
    {
        public override string AppliesTo => "object";

        public object GetValue(XElement xml)
        {
            return new LazyObjectReference(xml.Value);
        }

        public override void Load(Element element, string attribute, string value)
        {
            element.Fields.LazyFields.AddObjectField(attribute, value);
        }
    }
}