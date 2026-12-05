using System.Diagnostics.CodeAnalysis;
using System.Text.RegularExpressions;
using QuestViva.Engine.Functions;
using QuestViva.Engine.Scripts;

namespace QuestViva.Engine;

public partial class Template
{
    private readonly Dictionary<string, Element> _templateLookup = [];
    private readonly WorldModel _worldModel;

    public Template(WorldModel worldModel)
    {
        _worldModel = worldModel;
    }

    internal Element? AddTemplate(string templateName, string text, bool isCommandTemplate, bool isBaseTemplate = false)
    {
        // if a template is marked as IsBaseTemplate, it's from the base .aslx file so shouldn't be overwritten
        // by an equivalent library definition. But a later base-template definition (e.g. a second
        // <template> for the same name further down the same base file, as produced by old Quest 5.8
        // exports that inline a full library per language one after another) must still win over an
        // earlier one from the same scan - only non-base (library) definitions are blocked here.
        if (_templateLookup.TryGetValue(templateName, out var existingTemplate))
        {
            if (existingTemplate.Fields[FieldDefinitions.IsBaseTemplate] && !isBaseTemplate)
            {
                return null;
            }
        }

        var elementName = _worldModel.GetUniqueId("template");

        var template = _worldModel.GetElementFactory(ElementType.Template).Create(elementName);
        template.Fields[FieldDefinitions.TemplateName] = templateName;
        template.Fields[FieldDefinitions.Text] = text;
        template.Fields[FieldDefinitions.Anonymous] = true;
        template.Fields[FieldDefinitions.IsBaseTemplate] = isBaseTemplate;

        if (isCommandTemplate)
        {
            template.Fields[FieldDefinitions.IsVerb] = true;
        }

        _templateLookup[templateName] = template;

        return template;
    }

    // Only returns null when throwException is false
    public string? GetText(string t, bool throwException = true)
    {
        if (_templateLookup.TryGetValue(t, out var value))
        {
            return value.Text;
        }

        if (_worldModel.EditMode && throwException)
        {
            return $"{{UNKNOWN TEMPLATE: {t}}}";
        }

        if (throwException)
        {
            throw new Exception($"No template named '{t}'");
        }

        return null;
    }

    public Task<string> GetDynamicTextAsync(string t, params Element[] obj)
    {
        Parameters parameters;
        if (obj.Length == 1)
        {
            parameters = new Parameters("object", obj[0]);
        }
        else
        {
            parameters = [];
            for (var i = 0; i < obj.Length; i++)
            {
                parameters.Add("object" + (i + 1), obj[i]);
            }
        }
        return GetDynamicTextInternalAsync(t, parameters);
    }

    public Task<string> GetDynamicTextAsync(string t, string text)
    {
        return GetDynamicTextInternalAsync(t, new Parameters("text", text));
    }

    private async Task<string> GetDynamicTextInternalAsync(string t, Parameters parameters)
    {
        if (!_worldModel.Elements.ContainsKey(ElementType.DynamicTemplate, t))
        {
            return GetText(t)!;
        }

        var c = new Context();
        c.Parameters = parameters;
        var template = _worldModel.Elements.Get(ElementType.DynamicTemplate, t);
        return await template.Fields[FieldDefinitions.Function]!.ExecuteAsync(c);
    }

    internal Element AddVerbTemplate(string c, string text, string filename)
    {
        Element template;

        if (!_templateLookup.ContainsKey(c))
        {
            // Can't be blocked by an existing base template, as there's no existing template
            template = AddTemplate(c, "", true)!;
        }
        else
        {
            template = _templateLookup[c];

            if (_worldModel.Version >= WorldModelVersion.v530 &&
                template.MetaFields[MetaFieldDefinitions.Filename] != filename)
            {
                // As of Quest 5.3, if the existing verbtemplate was defined in a different file, clear it out.
                // This means that language libraries can "reset" the verbtemplates defined in English.aslx.

                template.Fields[FieldDefinitions.Text] = "";
            }
            else
            {
                template.Fields[FieldDefinitions.Text] += "; ";
            }
        }

        template.Fields[FieldDefinitions.Text] += text;
        return template;
    }

    internal Element AddDynamicTemplate(string t, string expression)
    {
        Element template;
        if (_worldModel.Elements.ContainsKey(ElementType.DynamicTemplate, t))
        {
            template = _worldModel.Elements.Get(ElementType.DynamicTemplate, t);
        }
        else
        {
            template = _worldModel.GetElementFactory(ElementType.DynamicTemplate).Create(t);
        }

        if (!_worldModel.EditMode)
        {
            // Deferred as Quest 5.0 and 5.1 didn't check a template's quotes at load, so some games published
            // with them ship a malformed template
            template.Fields[FieldDefinitions.Function] =
                new DeferredExpression<string>(expression, new ScriptContext(_worldModel));
        }
        else
        {
            template.Fields[FieldDefinitions.Text] = expression;
        }

        return template;
    }

    public bool TemplateExists(string name)
    {
        return _templateLookup.ContainsKey(name);
    }

    public bool DynamicTemplateExists(string name)
    {
        return _worldModel.Elements.ContainsKey(ElementType.DynamicTemplate, name);
    }

    internal Element GetTemplateElement(string name)
    {
        return _templateLookup[name];
    }

    [GeneratedRegex(@"\[(?<name>.*?)\]")]
    private partial Regex TemplateRegex();

    [return: NotNullIfNotNull(nameof(text))]
    public string? ReplaceTemplateText(string? text)
    {
        if (text == null)
        {
            return null;
        }

        var regex = TemplateRegex();
        var start = 0;

        while (true)
        {
            var match = regex.Match(text, start);
            if (!match.Success)
            {
                break;
            }

            var templateName = match.Groups["name"].Value;
            var templateValue = GetText(templateName, false) ?? "[" + templateName + "]";
            // Spliced in rather than passed to Regex.Replace, which would read a "$" in the
            // template's text as part of a replacement pattern ("$0", "$$").
            text = string.Concat(text.AsSpan(0, match.Index), templateValue, text.AsSpan(match.Index + match.Length));
            start = match.Index + templateValue.Length;
            if (start >= text.Length)
            {
                break;
            }
        }

        return text;
    }
}