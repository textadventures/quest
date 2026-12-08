// ReSharper disable UnusedType.Local

namespace QuestViva.Engine.GameLoader;

internal partial class GameSaver
{
    private class ObjectsSaver : IElementsSaver
    {
        public ElementType AppliesTo => ElementType.Object;

        public void Save(GameXmlWriter writer, WorldModel worldModel)
        {
            var elementSaver = new ObjectSaver
            {
                GameSaver = GameSaver
            };

            // A saved game is written in the order the game lists each parent's children, so that
            // loading it lists them the same way. SortIndex can disagree: undo restores it without
            // moving an object back in the list, and a moved command or turn script keeps its own.
            // The Editor's order is SortIndex, which reordering the tree changes.
            Element[] allObjects;
            if (writer.Mode == SaveMode.SavedGame)
            {
                var listed = ListedOrder(worldModel.Elements);
                allObjects = worldModel.Elements.GetElements(ElementType.Object)
                    .OrderBy(o => listed.GetValueOrDefault(o, int.MaxValue))
                    .ThenBy(o => o.MetaFields[MetaFieldDefinitions.SortIndex]).ToArray();
            }
            else
            {
                allObjects = worldModel.Elements.GetElements(ElementType.Object)
                    .OrderBy(o => o.MetaFields[MetaFieldDefinitions.SortIndex]).ToArray();
            }

            // An object is normally written nested inside its parent's XML element. If the parent
            // isn't written by this save (e.g. it comes from an included library in an Editor
            // save), the object is written at the top level instead, and ObjectSaver writes its
            // "parent" attribute explicitly so the relationship survives.
            var childrenByParent = allObjects.Where(o => o.Parent != null && GameSaver.CanSave(o)).ToLookup(o => o.Parent!);
            foreach (var e in allObjects.Where(e => GameSaver.CanSave(e) && !GameSaver.IsSavedNested(e)))
            {
                SaveObjectAndChildren(writer, childrenByParent, e, elementSaver);
            }
        }

        public GameSaver GameSaver { get; set; } = null!;

        // Each element's position in a walk of the parent -> children index from the root
        private static Dictionary<Element, int> ListedOrder(Elements elements)
        {
            var result = new Dictionary<Element, int>();
            var pending = new Stack<Element>(elements.GetDirectChildren(null).Reverse());
            while (pending.Count > 0)
            {
                var e = pending.Pop();
                if (!result.TryAdd(e, result.Count)) continue;
                foreach (var child in elements.GetDirectChildren(e).Reverse())
                {
                    pending.Push(child);
                }
            }

            return result;
        }

        private void SaveObjectAndChildren(GameXmlWriter writer, ILookup<Element, Element> childrenByParent, Element e, ObjectSaver saver)
        {
            saver.StartSave(writer, e);
            // allObjects is already in order, and ToLookup keeps that order.
            foreach (var child in childrenByParent[e])
            {
                SaveObjectAndChildren(writer, childrenByParent, child, saver);
            }

            saver.EndSave(writer, e);
        }
    }

    private class ObjectSaver : ElementSaverBase
    {
        private readonly Dictionary<ObjectType, IObjectSaver> _savers = [];

        public ObjectSaver()
        {
            AddIgnoreField("type");
            AddIgnoreField("parent");
        }

        public override ElementType AppliesTo => ElementType.Object;

        protected override void Initialise()
        {
            IObjectSaver[] savers =
            [
                new CommandSaver(),
                new ExitElementSaver(),
                new GameElementSaver(),
                new ObjectElementSaver(),
                new TurnScriptElementSaver(),
            ];
            foreach (var saver in savers) AddSaver(saver);
        }

        private void AddSaver(IObjectSaver saver)
        {
            saver.ObjectSaver = this;
            _savers.Add(saver.AppliesTo, saver);
        }

        public override void Save(GameXmlWriter writer, Element e)
        {
            if (!GetSaver(e, out var saver))
            {
                return;
            }

            saver.StartSave(writer, e);
            saver.EndSave(writer, e);
        }

        private bool GetSaver(Element e, out IObjectSaver saver)
        {
            if (!_savers.TryGetValue(e.Type, out saver!))
            {
                throw new Exception("ERROR: No ObjectSaver for type " + e.Type);
            }

            return true;
        }

        public void StartSave(GameXmlWriter writer, Element e)
        {
            if (GetSaver(e, out var saver))
            {
                saver.StartSave(writer, e);
            }
        }

        public void EndSave(GameXmlWriter writer, Element e)
        {
            if (GetSaver(e, out var saver))
            {
                saver.EndSave(writer, e);
            }
        }

        protected override bool CanSaveAttribute(string attribute, Element e)
        {
            if (attribute == "parent")
            {
                return e.Parent != null && !GameSaver.IsSavedNested(e);
            }

            return base.CanSaveAttribute(attribute, e) && _savers[e.Type].CanSaveAttribute(attribute);
        }

        protected override bool CanSaveTypeName(GameXmlWriter writer, string type, Element e)
        {
            if (!base.CanSaveTypeName(writer, type, e))
            {
                return false;
            }

            return e.Type != ObjectType.Command || !e.Fields[FieldDefinitions.IsVerb] || type != "defaultverb";
        }

        private interface IObjectSaver
        {
            ObjectType AppliesTo { get; }
            ObjectSaver ObjectSaver { set; }
            void StartSave(GameXmlWriter writer, Element e);
            void EndSave(GameXmlWriter writer, Element e);
            bool CanSaveAttribute(string attribute);
        }

        private abstract class ObjectSaverBase : IObjectSaver
        {
            private readonly List<string> _ignoreAttributes = [];

            public abstract ObjectType AppliesTo { get; }

            public abstract void StartSave(GameXmlWriter writer, Element e);
            public abstract void EndSave(GameXmlWriter writer, Element e);

            public ObjectSaver ObjectSaver { get; set; } = null!;

            public bool CanSaveAttribute(string attribute)
            {
                return !_ignoreAttributes.Contains(attribute);
            }

            protected void AddIgnoreField(string field)
            {
                _ignoreAttributes.Add(field);
            }
        }

        private class ObjectElementSaver : ObjectSaverBase
        {
            public override ObjectType AppliesTo => ObjectType.Object;

            public override void StartSave(GameXmlWriter writer, Element e)
            {
                writer.WriteStartElement("object");
                writer.WriteAttributeString("name", e.Name);
                ObjectSaver.SaveFields(writer, e);
            }

            public override void EndSave(GameXmlWriter writer, Element e)
            {
                writer.WriteEndElement();
            }
        }

        private class GameElementSaver : ObjectSaverBase
        {
            public GameElementSaver()
            {
                AddIgnoreField("gamename");
            }

            public override ObjectType AppliesTo => ObjectType.Game;

            public override void StartSave(GameXmlWriter writer, Element e)
            {
                writer.WriteStartElement("game");
                writer.WriteAttributeString("name", e.Fields.GetString("gamename"));
                ObjectSaver.SaveFields(writer, e);
            }

            public override void EndSave(GameXmlWriter writer, Element e)
            {
                writer.WriteEndElement();
            }
        }

        private class CommandSaver : ObjectSaverBase
        {
            public CommandSaver()
            {
                AddIgnoreField("isverb");
                AddIgnoreField("anonymous");
            }

            public override ObjectType AppliesTo => ObjectType.Command;

            public override void StartSave(GameXmlWriter writer, Element e)
            {
                writer.WriteStartElement(e.Fields[FieldDefinitions.IsVerb] ? "verb" : "command");
                if (writer.Mode == SaveMode.SavedGame || !e.Fields[FieldDefinitions.Anonymous])
                {
                    writer.WriteAttributeString("name", e.Name);
                }

                ObjectSaver.SaveFields(writer, e);
            }

            public override void EndSave(GameXmlWriter writer, Element e)
            {
                writer.WriteEndElement();
            }
        }

        private class ExitElementSaver : ObjectSaverBase
        {
            public ExitElementSaver()
            {
                AddIgnoreField("to");
                AddIgnoreField("alias");
                AddIgnoreField("anonymous");
            }

            public override ObjectType AppliesTo => ObjectType.Exit;

            public override void StartSave(GameXmlWriter writer, Element e)
            {
                writer.WriteStartElement("exit");
                if (writer.Mode == SaveMode.SavedGame || !e.Fields[FieldDefinitions.Anonymous])
                {
                    writer.WriteAttributeString("name", e.Name);
                }

                if (!string.IsNullOrEmpty(e.Fields[FieldDefinitions.Alias]))
                {
                    writer.WriteAttributeString("alias", e.Fields[FieldDefinitions.Alias]);
                }

                if (e.Fields[FieldDefinitions.To] is { } to)
                {
                    writer.WriteAttributeString("to", to.Name);
                }

                ObjectSaver.SaveFields(writer, e);
            }

            public override void EndSave(GameXmlWriter writer, Element e)
            {
                writer.WriteEndElement();
            }
        }

        private class TurnScriptElementSaver : ObjectSaverBase
        {
            public TurnScriptElementSaver()
            {
                AddIgnoreField("anonymous");
            }

            public override ObjectType AppliesTo => ObjectType.TurnScript;

            public override void StartSave(GameXmlWriter writer, Element e)
            {
                writer.WriteStartElement("turnscript");
                if (writer.Mode == SaveMode.SavedGame || !e.Fields[FieldDefinitions.Anonymous])
                {
                    writer.WriteAttributeString("name", e.Name);
                }

                ObjectSaver.SaveFields(writer, e);
            }

            public override void EndSave(GameXmlWriter writer, Element e)
            {
                writer.WriteEndElement();
            }
        }
    }
}