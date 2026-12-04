using System.Collections;
using System.Diagnostics;
using System.Text.RegularExpressions;
using QuestViva.Engine;
using QuestViva.Engine.Scripts;

namespace QuestViva.EditorCore;

public class EditableScript : EditableScriptBase, IEditableScript
{
    private static readonly Regex AttributeRegex = new("#(?<attribute>[0-9]{1,9})");
    private readonly List<EditableScripts> _watchedNestedScripts = [];
    private string _editorName;

    internal EditableScript(EditorController controller, IScript script, UndoLogger undoLogger)
        : base(controller, script, undoLogger)
    {
        // An editable script always wraps a single script command, which has a keyword
        _editorName = Script.Keyword!;
    }

    internal string? DisplayTemplate { get; set; }

    public override string DisplayString(int index, object? newValue)
    {
        // This version of DisplayString is used while we are editing an attribute value
        // as we don't want to save updates for every keypress

        if (string.IsNullOrEmpty(DisplayTemplate))
        {
            return Script.Save();
        }

        // One pass over the template: the text put in for a placeholder is never searched again,
        // so a value containing "#0" is not taken as a placeholder, and "$1" in a value is not
        // read as a substitution.
        return AttributeRegex.Replace(DisplayTemplate,
            m => FormatParameter(int.Parse(m.Groups["attribute"].Value), index, newValue));
    }

    private string FormatParameter(int attributeNum, int index, object? newValue)
    {
        var value = attributeNum == index ? newValue : GetParameter(attributeNum.ToString());

        if (value is IDataWrapper dataWrapper)
        {
            value = dataWrapper.GetUnderlyingValue();
        }

        switch (value)
        {
            case string stringValue:
                return stringValue.Length == 0 ? "?" : stringValue;
            case IScript scriptValue:
                var editableScripts = EditableScripts.GetInstance(Controller, scriptValue);
                RegisterNestedScriptForUpdates(editableScripts);
                return editableScripts.Count == 0 ? "(nothing)" : editableScripts.DisplayString();
            case ICollection collectionValue:
                return collectionValue.Count.ToString();
            case null:
                return "(nothing)";
            default:
                Debug.Assert(false, "Unknown attribute type for DisplayString");
                return "<unknown>";
        }
    }

    public override string EditorName
    {
        get => _editorName;
        set => _editorName = value;
    }

    public override object? GetParameter(string index)
    {
        if (EditorName.StartsWith("(function)"))
        {
            if (index == "script")
            {
                return FunctionCallScript!.GetFunctionCallParameterScript();
            }

            return FunctionCallScript!.GetFunctionCallParameter(int.Parse(index));
        }

        return Script.GetParameter(int.Parse(index));
    }

    public override void SetParameter(string index, object? value)
    {
        var valueToSet = value;
        if (value is IDataWrapper wrappedValue)
        {
            valueToSet = wrappedValue.GetUnderlyingValue();
        }

        if (EditorName.StartsWith("(function)"))
        {
            if (index == "script")
            {
                FunctionCallScript!.SetFunctionCallParameterScript(valueToSet as IScript);
                RaiseUpdated(new EditableScriptUpdatedEventArgs {IsNestedScriptUpdate = true});
                return;
            }

            FunctionCallScript!.SetFunctionCallParameter(int.Parse(index), valueToSet);
            return;
        }

        Script.SetParameter(int.Parse(index), valueToSet);
    }

    public override ScriptType Type => ScriptType.Normal;

    private void RegisterNestedScriptForUpdates(EditableScripts script)
    {
        if (!_watchedNestedScripts.Contains(script))
        {
            script.Updated += nestedScript_Updated;
            _watchedNestedScripts.Add(script);
        }
    }

    private void nestedScript_Updated(object? sender, EditableScriptsUpdatedEventArgs e)
    {
        RaiseUpdateForNestedScriptChange(e);
    }
}