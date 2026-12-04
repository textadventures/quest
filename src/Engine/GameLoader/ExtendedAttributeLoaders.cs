using System.Xml;
using System.Xml.Linq;
using QuestViva.Engine.Types;

// ReSharper disable UnusedType.Local

// AttributeLoaders load properties which are stored in the XML as simple values.
// ExtendedAttributeLoaders load properties which are stored with nested XML.

namespace QuestViva.Engine.GameLoader;

internal partial class GameLoader
{
    private void AddExtendedAttributeLoaders(LoadMode mode)
    {
        IExtendedAttributeLoader[] loaders =
        [
            new DictionaryLoader(),
            new ListLoader(),
            new ObjectDictionaryLoader(),
            new ScriptDictionaryLoader(),
            new StringDictionaryLoader(),
            new StringListLoader(),
        ];
        foreach (var loader in loaders) AddExtendedAttributeLoader(loader, mode);
    }

    private void AddExtendedAttributeLoader(IExtendedAttributeLoader loader, LoadMode mode)
    {
        if (!loader.SupportsMode(mode))
        {
            return;
        }

        ExtendedAttributeLoaders.Add(loader.AppliesTo, loader);
        loader.GameLoader = this;
    }

    private interface IExtendedAttributeLoader
    {
        string AppliesTo { get; }
        GameLoader GameLoader { set; }
        void Load(XmlReader reader, Element current, string attributeName);
        bool SupportsMode(LoadMode mode);
    }

    private abstract class ExtendedAttributeLoaderBase : IExtendedAttributeLoader
    {
        public abstract string AppliesTo { get; }

        public abstract void Load(XmlReader reader, Element current, string attributeName);

        public GameLoader GameLoader { get; set; } = null!;

        public virtual bool SupportsMode(LoadMode mode)
        {
            return true;
        }
    }

    // TO DO: Would be good for ScriptDictionary to use the same <item><key>...</key><value>...</value></item>
    // format as the other dictionary types, then this can simply derive from DictionaryLoaderBase
    private class ScriptDictionaryLoader : ExtendedAttributeLoaderBase, IValueLoader
    {
        public override string AppliesTo => "scriptdictionary";

        public object GetValue(XElement xml)
        {
            var xmlReader = xml.CreateReader();
            // move to first sub-element
            xmlReader.Read();
            return new LazyScriptDictionary(LoadScriptDictionary(xmlReader, null, "value"));
        }

        public override void Load(XmlReader reader, Element current, string attributeName)
        {
            var currentXmlElementName = reader.Name;
            var result = LoadScriptDictionary(reader, current, currentXmlElementName);
            current.Fields.LazyFields.AddScriptDictionary(attributeName, result);
        }

        private Dictionary<string, string?> LoadScriptDictionary(XmlReader reader, Element? current,
            string xmlElementName)
        {
            var newDictionary = new Dictionary<string, string?>();
            if (reader.IsEmptyElement)
            {
                return newDictionary;
            }

            var nestCount = 1;
            string? key = null;
            string? value = string.Empty;

            while (reader.Read())
            {
                // ReSharper disable once SwitchStatementMissingSomeEnumCasesNoDefault
                switch (reader.NodeType)
                {
                    case XmlNodeType.Element:
                        nestCount++;
                        if (reader.Name == "item")
                        {
                            key = reader.GetAttribute("key");
                            // A null script is saved as <item key="..." type="null"/> (FieldSaver)
                            value = reader.GetAttribute("type") == "null" ? null : string.Empty;
                            if (reader.IsEmptyElement)
                            {
                                // A self-closing item has no EndElement, so finish it here
                                newDictionary.Add(key!, value);
                                nestCount--;
                            }
                        }
                        else
                        {
                            throw new InvalidOperationException(
                                $"Invalid element '{reader.Name}' in scriptdictionary block for '{(current == null ? "(nested)" : current.Name)}.{xmlElementName}' - expected only 'item' elements");
                        }

                        break;
                    case XmlNodeType.EndElement:
                        if (reader.Name == "item")
                        {
                            newDictionary.Add(key!, value);
                        }

                        nestCount--;

                        if (nestCount == 0)
                        {
                            // Finished reading this XML block. Sanity check that we are
                            // closing the element that we opened with.
                            if (reader.Name == xmlElementName)
                            {
                                return newDictionary;
                            }

                            throw new InvalidOperationException($"Expected closing tag '{xmlElementName}'");
                        }

                        break;
                    case XmlNodeType.Text:
                    case XmlNodeType.CDATA:
                        value = reader.Value;
                        break;
                }
            }

            throw new Exception("Unexpected end of XML data");
        }
    }

    private class StringListLoader : ExtendedAttributeLoaderBase, IValueLoader
    {
        public override string AppliesTo => "stringlist";

        public object GetValue(XElement xml)
        {
            return new QuestList<string?>(LoadValues(xml));
        }

        public override void Load(XmlReader reader, Element current, string attributeName)
        {
            var xml = XElement.Load(reader.ReadSubtree());
            current.Fields.Set(attributeName, new QuestList<string?>(LoadValues(xml)));
        }

        // A null item is saved as <value type="null"/> (FieldSaver.WriteNull)
        private static IEnumerable<string?> LoadValues(XElement xml)
        {
            return xml.Elements("value").Select(e => IsNullValue(e) ? null : e.Value);
        }
    }

    private static bool IsNullValue(XElement xmlValue)
    {
        return xmlValue.Attribute("type")?.Value == "null";
    }

    private class ListLoader : ExtendedAttributeLoaderBase, IValueLoader
    {
        public override string AppliesTo => "list";

        public object GetValue(XElement xml)
        {
            return LoadQuestList(xml);
        }

        public override void Load(XmlReader reader, Element current, string attributeName)
        {
            var xml = XElement.Load(reader.ReadSubtree());
            var result = LoadQuestList(xml);
            current.Fields.Set(attributeName, result);
        }

        private QuestList<object> LoadQuestList(XElement xml)
        {
            var result = new QuestList<object>();

            foreach (var xmlValue in xml.Elements("value"))
            {
                var typeAttr = xmlValue.Attribute("type");
                var type = typeAttr?.Value;
                var value = GameLoader.ReadXmlValue(type, xmlValue);

                result.Add(value);
            }

            return result;
        }
    }

    private abstract class DictionaryLoaderBase<T> : ExtendedAttributeLoaderBase
    {
        protected IDictionary<string, T?> LoadDictionary(XmlReader reader, string xmlElementName)
        {
            var xml = XElement.Load(reader.ReadSubtree());

            return LoadDictionaryFromXElement(xml, $"{xmlElementName}.{reader.Name}");
        }

        protected IDictionary<string, T?> LoadDictionaryFromXElement(XElement xml, string errorSource)
        {
            var result = new Dictionary<string, T?>();

            var items = xml.Elements("item");
            foreach (var item in items)
            {
                var key = item.Element("key");
                var value = item.Element("value");

                if (key == null)
                {
                    GameLoader.AddError($"Missing key in dictionary for '{errorSource}'");
                }
                else if (value == null && !MissingValueIsNull)
                {
                    GameLoader.AddError($"Missing value in dictionary for '{errorSource}'");
                }
                else if (result.ContainsKey(key.Value))
                {
                    GameLoader.AddError(string.Format("Duplicate key '{1}' in dictionary for '{0}'", errorSource,
                        key.Value));
                }
                else if (value == null)
                {
                    result.Add(key.Value, default);
                }
                else
                {
                    try
                    {
                        AddResultToDictionary(result, key.Value, value);
                    }
                    catch (Exception ex)
                    {
                        GameLoader.AddError(string.Format("Error adding key '{1}' to dictionary for '{0}': {2}",
                            errorSource, key.Value, ex.Message));
                    }
                }
            }

            return result;
        }

        // True when an <item> with no <value> holds a null. Before #3213 was fixed, a null in a
        // dictionary was saved that way, so this lets those saved games load. Only saved games:
        // in a game file a missing <value> is still an error the author should see.
        protected virtual bool MissingValueIsNull => false;

        protected abstract void
            AddResultToDictionary(IDictionary<string, T?> dictionary, string key, XElement xmlValue);
    }

    private class StringDictionaryLoader : DictionaryLoaderBase<string>, IValueLoader
    {
        public override string AppliesTo => "stringdictionary";

        public object GetValue(XElement xml)
        {
            return new QuestDictionary<string?>(LoadDictionaryFromXElement(xml, "(nested stringdictionary)"));
        }

        public override void Load(XmlReader reader, Element current, string attributeName)
        {
            var result = LoadDictionary(reader, current.Name);
            current.Fields.Set(attributeName, new QuestDictionary<string?>(result));
        }

        protected override void AddResultToDictionary(IDictionary<string, string?> dictionary, string key,
            XElement xmlValue)
        {
            // A null value is saved as <value type="null"/> (FieldSaver.WriteNull)
            var value = IsNullValue(xmlValue) ? null : GameLoader.GetTemplate(xmlValue.Value);
            dictionary.Add(key, value);
        }
    }

    private class ObjectDictionaryLoader : DictionaryLoaderBase<string>, IValueLoader
    {
        public override string AppliesTo => "objectdictionary";

        public object GetValue(XElement xml)
        {
            return new LazyObjectDictionary(LoadDictionaryFromXElement(xml, "(nested objectdictionary)"));
        }

        public override void Load(XmlReader reader, Element current, string attributeName)
        {
            var result = LoadDictionary(reader, current.Name);
            current.Fields.LazyFields.AddObjectDictionary(attributeName, result);
        }

        protected override void AddResultToDictionary(IDictionary<string, string?> dictionary, string key,
            XElement xmlValue)
        {
            // A null object is saved as <value type="null"/> (FieldSaver.WriteNull)
            dictionary.Add(key, IsNullValue(xmlValue) ? null : xmlValue.Value);
        }
    }

    private class DictionaryLoader : DictionaryLoaderBase<object>, IValueLoader
    {
        public override string AppliesTo => "dictionary";

        protected override bool MissingValueIsNull => GameLoader.IsSavedGame;

        public object GetValue(XElement xml)
        {
            return new QuestDictionary<object?>(LoadDictionaryFromXElement(xml, "(nested dictionary)"));
        }

        public override void Load(XmlReader reader, Element current, string attributeName)
        {
            var result = LoadDictionary(reader, current.Name);
            current.Fields.Set(attributeName, new QuestDictionary<object?>(result));
        }

        protected override void AddResultToDictionary(IDictionary<string, object?> dictionary, string key,
            XElement xmlValue)
        {
            var typeAttr = xmlValue.Attribute("type");
            var type = typeAttr?.Value;
            var value = GameLoader.ReadXmlValue(type, xmlValue);
            dictionary.Add(key, value);
        }
    }
}