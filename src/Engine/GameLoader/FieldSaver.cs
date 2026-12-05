using System.Globalization;
using System.Text.RegularExpressions;
using QuestViva.Engine.Scripts;
using QuestViva.Engine.Types;

// ReSharper disable UnusedType.Local

namespace QuestViva.Engine.GameLoader;

internal partial class FieldSaver
{
    private readonly GameSaver _saver;
    private readonly Dictionary<Type, IFieldSaver> _savers = [];

    public FieldSaver(GameSaver saver)
    {
        _saver = saver;

        IFieldSaver[] savers =
        [
            new BooleanSaver(),
            new DelegateImplementationSaver(),
            new DictionarySaver(),
            new DoubleSaver(),
            new IntSaver(),
            new LegacyDictionarySaver(),
            new LegacyObjectDictionarySaver(),
            new LegacyStringDictionarySaver(),
            new LegacyStringListSaver(),
            new ListSaver(),
            new ObjectDictionarySaver(),
            new ObjectListSaver(),
            new ObjectReferenceSaver(),
            new ScriptDictionarySaver(),
            new ScriptSaver(),
            new SimplePatternSaver(),
            new StringDictionarySaver(),
            new StringListSaver(),
            new StringSaver(),
        ];
        foreach (var s in savers) AddSaver(s);
    }

    private void AddSaver(IFieldSaver saver)
    {
        var ignore = (saver.MinVersion.HasValue && saver.MinVersion.Value > _saver.Version)
                     || (saver.MaxVersion.HasValue && saver.MaxVersion.Value < _saver.Version);

        if (ignore)
        {
            return;
        }

        _savers.Add(saver.AppliesTo, saver);
        saver.GameSaver = _saver;
        saver.FieldSaver = this;
    }

    public void Save(GameXmlWriter writer, Element element, string attribute, object? value)
    {
        if (value == null)
        {
            return;
        }

        if (TryGetSaver(value.GetType(), out var saver))
        {
            try
            {
                saver.Save(writer, element, attribute, value);
            }
            catch (Exception ex)
            {
                throw new Exception(
                    $"Failed to save field '{element.Name}.{attribute}' with value '{value}' - {ex.Message}", ex);
            }
        }
        else
        {
            throw new Exception($"ERROR: No FieldSaver for attribute {attribute}, type: {value.GetType()}");
        }
    }

    public void SaveListExtension(GameXmlWriter writer, string attribute, IExtendableField value)
    {
        // ListExtensionLoader is the only thing that creates an extendable field
        if (value is not QuestList<string> list)
        {
            throw new Exception($"ERROR: Can't save list extension {attribute}, type: {value.GetType()}");
        }

        // Write it the way Core libraries do ("[SwitchOn];[SwitchOff]"), unless an item contains
        // the separator - then one item per line, which ListExtensionLoader also reads
        var saveString = list.Any(item => item.Contains(';') || item.Contains('\n'))
            ? "\n" + string.Join("\n", list) + "\n"
            : string.Join(";", list);

        FieldSaverBase.WriteStartElementForAttribute(writer, attribute);
        writer.WriteAttributeString("type", "listextend");
        writer.WriteString(saveString);
        writer.WriteEndElement();
    }

    // Saves one item of a list or dictionary. A null item is written as <value type="null"/>
    // (read back by GameLoader's NullLoader) rather than skipped: skipping it moved every later
    // list item up one place, and left a dictionary <item> with no <value>, which won't load.
    private void SaveValue(GameXmlWriter writer, string xmlElementName, object? value)
    {
        if (value == null)
        {
            WriteNull(writer, xmlElementName);
            return;
        }

        if (TryGetSaver(value.GetType(), out var saver))
        {
            saver.Save(writer, xmlElementName, value);
        }
        else
        {
            throw new Exception($"ERROR: No ValueSaver for XML element {xmlElementName}, type: {value.GetType()}");
        }
    }

    private static void WriteNull(GameXmlWriter writer, string xmlElementName)
    {
        writer.WriteStartElement(xmlElementName);
        writer.WriteAttributeString("type", "null");
        writer.WriteEndElement();
    }

    private bool TryGetSaver(Type type, out IFieldSaver saver)
    {
        if (_savers.TryGetValue(type, out saver!))
        {
            return true;
        }

        foreach (var s in _savers.Where(s => s.Key.IsAssignableFrom(type)))
        {
            saver = s.Value;
            return true;
        }

        return false;
    }

    private interface IFieldSaver
    {
        Type AppliesTo { get; }
        GameSaver GameSaver { set; }
        FieldSaver FieldSaver { set; }
        WorldModelVersion? MinVersion { get; }
        WorldModelVersion? MaxVersion { get; }
        void Save(GameXmlWriter writer, Element element, string attribute, object value);
        void Save(GameXmlWriter writer, string xmlElementName, object value);
    }

    private abstract partial class FieldSaverBase : IFieldSaver
    {
        public abstract Type AppliesTo { get; }
        public abstract void Save(GameXmlWriter writer, Element? element, string attribute, object value);

        public void Save(GameXmlWriter writer, string xmlElementName, object value)
        {
            Save(writer, null, xmlElementName, value);
        }

        public GameSaver GameSaver { get; set; } = null!;
        public FieldSaver FieldSaver { get; set; } = null!;

        public virtual WorldModelVersion? MinVersion => null;
        public virtual WorldModelVersion? MaxVersion => null;

        [GeneratedRegex("^[A-Za-z0-9]*$")]
        private static partial Regex OnlyLettersAndNumbers();

        // Shared by every saver (including ones that don't derive from this base class, e.g.
        // ScriptDictionarySaver) that needs to write the start element for an attribute - list and
        // dictionary savers write their own nested XML rather than going through WriteAttribute below,
        // but still need the same <attr name="..."> fallback for names XML element names can't hold.
        // True when an attribute name can't safely be written as a bare XML element (spaces/accented
        // characters aren't valid element names; a name that collides with an element name the loader
        // treats specially - e.g. "object", "command", "exit" - see GameLoader.ReservedElementNames -
        // would be misread back as that element instead of an attribute value).
        protected static bool RequiresAttrWrapper(string attribute) =>
            !OnlyLettersAndNumbers().IsMatch(attribute) || GameLoader.ReservedElementNames.Contains(attribute);

        public static void WriteStartElementForAttribute(GameXmlWriter writer, string attribute)
        {
            if (RequiresAttrWrapper(attribute))
            {
                // For attribute names with spaces, accented characters, or that collide with a
                // reserved element name, we output
                //      <attr name="my attribute" ... />
                writer.WriteStartElement("attr");
                writer.WriteAttributeString("name", attribute);
            }
            else
            {
                // For attribute names without spaces, we output
                //      <myattribute ... />
                writer.WriteStartElement(attribute);
            }
        }

        protected void WriteAttribute(GameXmlWriter writer, Element? element, string attribute, string type,
            string value)
        {
            WriteStartElementForAttribute(writer, attribute);

            if (element == null || !GameSaver.IsImpliedType(element, attribute, type) || value.Length == 0)
            {
                writer.WriteAttributeString("type", type);
            }

            writer.WriteString(value);
            writer.WriteEndElement();
        }
    }

    private class StringSaver : FieldSaverBase
    {
        public override Type AppliesTo => typeof(string);

        public override void Save(GameXmlWriter writer, Element? element, string attribute, object value)
        {
            var strValue = (string) value;
            WriteAttribute(writer, element, attribute, "string", strValue);
        }
    }

    private class BooleanSaver : FieldSaverBase
    {
        public override Type AppliesTo => typeof(bool);

        public override void Save(GameXmlWriter writer, Element? element, string attribute, object value)
        {
            var boolVal = (bool) value;
            if (boolVal)
            {
                if (RequiresAttrWrapper(attribute))
                {
                    WriteAttribute(writer, element, attribute, "boolean", "true");
                }
                else
                {
                    writer.WriteElementString(attribute, null);
                }
            }
            else
            {
                WriteAttribute(writer, element, attribute, "boolean", "false");
            }
        }
    }

    private class LegacyStringListSaver : FieldSaverBase
    {
        public override Type AppliesTo => typeof(QuestList<string>);

        public override WorldModelVersion? MaxVersion => WorldModelVersion.v530;

        public override void Save(GameXmlWriter writer, Element? element, string attribute, object value)
        {
            var list = (QuestList<string>) value;
            var saveString = string.Join("; ", list.ToArray());
            WriteAttribute(writer, element, attribute, "list", saveString);
        }
    }

    private class StringListSaver : FieldSaverBase
    {
        public override Type AppliesTo => typeof(QuestList<string>);

        public override WorldModelVersion? MinVersion => WorldModelVersion.v540;

        public override void Save(GameXmlWriter writer, Element? element, string attribute, object value)
        {
            FieldSaverBase.WriteStartElementForAttribute(writer, attribute);
            if (element == null || !GameSaver.IsImpliedType(element, attribute, "stringlist"))
            {
                writer.WriteAttributeString("type", "stringlist");
            }

            var list = (QuestList<string>) value;

            foreach (var item in list)
            {
                // A null can't be written as an empty <value>, which is read back as ""
                if (item == null)
                {
                    WriteNull(writer, "value");
                    continue;
                }

                writer.WriteStartElement("value");
                writer.WriteString(item);
                writer.WriteEndElement();
            }

            writer.WriteEndElement();
        }
    }

    private class ListSaver : FieldSaverBase
    {
        public override Type AppliesTo => typeof(QuestList<object>);

        public override void Save(GameXmlWriter writer, Element? element, string attribute, object value)
        {
            FieldSaverBase.WriteStartElementForAttribute(writer, attribute);
            if (element == null || !GameSaver.IsImpliedType(element, attribute, "list"))
            {
                writer.WriteAttributeString("type", "list");
            }

            var list = (QuestList<object>) value;

            foreach (var item in list)
            {
                FieldSaver.SaveValue(writer, "value", item);
            }

            writer.WriteEndElement();
        }
    }

    private class LegacyStringDictionarySaver : FieldSaverBase
    {
        public override Type AppliesTo => typeof(QuestDictionary<string>);

        public override WorldModelVersion? MaxVersion => WorldModelVersion.v530;

        public override void Save(GameXmlWriter writer, Element? element, string attribute, object value)
        {
            var dictionary = (QuestDictionary<string>) value;
            WriteAttribute(writer, element, attribute, "stringdictionary", dictionary.SaveString());
        }
    }

    private class ObjectListSaver : FieldSaverBase
    {
        public override Type AppliesTo => typeof(QuestList<Element>);

        public override void Save(GameXmlWriter writer, Element? element, string attribute, object value)
        {
            var list = (QuestList<Element>) value;
            // The format has no way to write a null. In a 620 or later game an object list that
            // belongs to an attribute refuses one (QuestList.CheckNullAllowed), but in an older
            // game it takes one, and one nested in a list or dictionary can hold one in any game.
            if (list.Contains(null!))
            {
                throw new Exception(element != null
                    ? $"Cannot save '{element.Name}.{attribute}': an object list can't hold null"
                    : "Cannot save an object list that holds null");
            }

            var saveString = string.Join("; ", list.Select(e => e.Name));
            WriteAttribute(writer, element, attribute, "objectlist", saveString);
        }
    }

    private class LegacyObjectDictionarySaver : FieldSaverBase
    {
        public override Type AppliesTo => typeof(QuestDictionary<Element>);

        public override WorldModelVersion? MaxVersion => WorldModelVersion.v530;

        public override void Save(GameXmlWriter writer, Element? element, string attribute, object value)
        {
            var dictionary = (QuestDictionary<Element>) value;
            WriteAttribute(writer, element, attribute, "objectdictionary", dictionary.SaveString(o => o.Name));
        }
    }

    private abstract class DictionarySaverBase<T> : FieldSaverBase
    {
        public override WorldModelVersion? MinVersion => WorldModelVersion.v540;

        protected abstract string TypeName { get; }

        protected abstract string GetValueString(T value);

        public override void Save(GameXmlWriter writer, Element? element, string attribute, object value)
        {
            FieldSaverBase.WriteStartElementForAttribute(writer, attribute);
            if (element == null || !GameSaver.IsImpliedType(element, attribute, TypeName))
            {
                writer.WriteAttributeString("type", TypeName);
            }

            var dictionary = (QuestDictionary<T>) value;

            foreach (var item in dictionary)
            {
                writer.WriteStartElement("item");
                writer.WriteStartElement("key");
                writer.WriteString(item.Key);
                writer.WriteEndElement();
                WriteXml(writer, item.Value);
                writer.WriteEndElement();
            }

            writer.WriteEndElement();
        }

        protected virtual void WriteXml(GameXmlWriter writer, T? value)
        {
            // Not an empty <value>: a string dictionary would read that back as "", and an object
            // dictionary as an object with no name
            if (value == null)
            {
                WriteNull(writer, "value");
                return;
            }

            writer.WriteStartElement("value");
            writer.WriteString(GetValueString(value));
            writer.WriteEndElement();
        }
    }

    private class StringDictionarySaver : DictionarySaverBase<string>
    {
        public override Type AppliesTo => typeof(QuestDictionary<string>);

        protected override string TypeName => "stringdictionary";

        protected override string GetValueString(string value)
        {
            return value;
        }
    }

    private class ObjectDictionarySaver : DictionarySaverBase<Element>
    {
        public override Type AppliesTo => typeof(QuestDictionary<Element>);

        protected override string TypeName => "objectdictionary";

        protected override string GetValueString(Element value)
        {
            return value.Name;
        }
    }

    private class DictionarySaver : DictionarySaverBase<object>
    {
        public override Type AppliesTo => typeof(QuestDictionary<object>);

        protected override string TypeName => "dictionary";

        protected override string GetValueString(object value)
        {
            throw new NotImplementedException();
        }

        protected override void WriteXml(GameXmlWriter writer, object? value)
        {
            FieldSaver.SaveValue(writer, "value", value);
        }
    }

    private class LegacyDictionarySaver : FieldSaverBase
    {
        public override Type AppliesTo => typeof(QuestDictionary<object>);

        public override WorldModelVersion? MaxVersion => WorldModelVersion.v530;

        public override void Save(GameXmlWriter writer, Element? element, string attribute, object value)
        {
            // Do nothing - objectdictionaries are not saved for ASL 530 and earlier.
        }
    }

    private class ScriptSaver : FieldSaverBase
    {
        public override Type AppliesTo => typeof(IScript);

        public override void Save(GameXmlWriter writer, Element? element, string attribute, object value)
        {
            var script = (IScript) value;
            var savedScript = GameSaver.SaveScript(writer, script, 1);
            WriteAttribute(writer, element, attribute, "script", savedScript);
        }
    }

    private class IntSaver : FieldSaverBase
    {
        public override Type AppliesTo => typeof(int);

        public override void Save(GameXmlWriter writer, Element? element, string attribute, object value)
        {
            var number = (int) value;
            WriteAttribute(writer, element, attribute, "int", number.ToString(CultureInfo.InvariantCulture));
        }
    }

    private class DoubleSaver : FieldSaverBase
    {
        public override Type AppliesTo => typeof(double);

        public override void Save(GameXmlWriter writer, Element? element, string attribute, object value)
        {
            var number = (double) value;
            // "R" is the shortest form that reads back as the same double. For a very small or large
            // number it uses an exponent ("1E-07"), which DoubleLoader accepts.
            WriteAttribute(writer, element, attribute, "double", number.ToString("R", CultureInfo.InvariantCulture));
        }
    }

    private class DelegateImplementationSaver : FieldSaverBase
    {
        public override Type AppliesTo => typeof(DelegateImplementation);

        public override void Save(GameXmlWriter writer, Element? element, string attribute, object value)
        {
            var impl = (DelegateImplementation) value;
            WriteAttribute(writer, element, attribute, impl.Definition.Name,
                GameSaver.SaveScript(writer, impl.Implementation.Fields[FieldDefinitions.Script]!, 1));
        }
    }

    private class SimplePatternSaver : FieldSaverBase
    {
        public override Type AppliesTo => typeof(EditorCommandPattern);

        public override void Save(GameXmlWriter writer, Element? element, string attribute, object value)
        {
            var pattern = (EditorCommandPattern) value;
            WriteAttribute(writer, element, attribute, "simplepattern", pattern.Pattern);
        }
    }

    // TO DO: Would be good for ScriptDictionary to use the same <item><key>...</key><value>...</value></item>
    // format as the other dictionary types, then this can simply derive from DictionarySaverBase
    private class ScriptDictionarySaver : IFieldSaver
    {
        public Type AppliesTo => typeof(QuestDictionary<IScript>);

        public void Save(GameXmlWriter writer, Element? element, string attribute, object value)
        {
            FieldSaverBase.WriteStartElementForAttribute(writer, attribute);
            if (element == null || !GameSaver.IsImpliedType(element, attribute, "scriptdictionary"))
            {
                writer.WriteAttributeString("type", "scriptdictionary");
            }

            var dictionary = (QuestDictionary<IScript>) value;

            foreach (var item in dictionary)
            {
                writer.WriteStartElement("item");
                writer.WriteAttributeString("key", item.Key);
                // Not an empty <item>, which is read back as an empty script
                if (item.Value == null)
                {
                    writer.WriteAttributeString("type", "null");
                }
                else
                {
                    writer.WriteString(GameSaver.SaveScript(writer, item.Value, 0));
                }

                writer.WriteEndElement();
            }

            writer.WriteEndElement();
        }

        public void Save(GameXmlWriter writer, string xmlElementName, object value)
        {
            Save(writer, null, xmlElementName, value);
        }

        public GameSaver GameSaver { get; set; } = null!;
        public FieldSaver FieldSaver { get; set; } = null!;

        public WorldModelVersion? MinVersion => null;
        public WorldModelVersion? MaxVersion => null;
    }

    private class ObjectReferenceSaver : FieldSaverBase
    {
        public override Type AppliesTo => typeof(Element);

        public override void Save(GameXmlWriter writer, Element? element, string attribute, object value)
        {
            WriteAttribute(writer, element, attribute, "object", ((Element) value).Name);
        }
    }
}