using System.Diagnostics;
using System.Globalization;
using System.Xml;
using QuestViva.Common;

namespace QuestViva.Engine.GameLoader;

internal partial class GameLoader
{
    public delegate void FilenameUpdatedHandler(string filename);

    public enum LoadMode
    {
        Play,
        Edit
    }

    private static readonly Dictionary<string, WorldModelVersion> Versions = new()
    {
        {"500", WorldModelVersion.v500},
        {"510", WorldModelVersion.v510},
        {"520", WorldModelVersion.v520},
        {"530", WorldModelVersion.v530},
        {"540", WorldModelVersion.v540},
        {"550", WorldModelVersion.v550},
        {"580", WorldModelVersion.v580},
        {"600", WorldModelVersion.v600},
        {"610", WorldModelVersion.v610},
        {"620", WorldModelVersion.v620}
    };

    private readonly Stack<FileData> _currentFile = new();

    private readonly ImplicitTypes _implicitTypes = new();

    private readonly LoadMode _mode;

    public GameLoader(WorldModel worldModel, LoadMode mode)
    {
        _mode = mode;
        WorldModel = worldModel;
        ScriptFactory = new ScriptFactory(worldModel);
        ScriptFactory.ErrorHandler += AddError;
        AddLoaders(mode);
        AddExtendedAttributeLoaders(mode);
        AddXmlLoaders(mode);
    }

    public List<string> Errors { get; } = [];

    public bool IsCompiledFile { get; private set; }
    public event FilenameUpdatedHandler? FilenameUpdated;

    public event EventHandler<LoadStatusEventArgs>? LoadStatus;

    public async Task<bool> Load(GameData gameData, Stream? saveData)
    {
        WorldModel.Elements.IsLoading = true;
        try
        {
            return await LoadInternal(gameData, saveData);
        }
        finally
        {
            WorldModel.Elements.IsLoading = false;
        }
    }

    private async Task<bool> LoadInternal(GameData gameData, Stream? saveData)
    {
        // Not every path below reads this to the end and closes it, and it may be an open file.
        await using var gameDataStream = gameData.Data;
        Stream dataStream;
        Stream gameDataScanStream;

        if (saveData != null)
        {
            dataStream = saveData;
            gameDataScanStream = gameData.Data;
        }
        else
        {
            if (string.Equals(Path.GetExtension(gameData.Filename), ".quest", StringComparison.OrdinalIgnoreCase))
            {
                try
                {
                    dataStream = await LoadCompiledFile(gameData);
                }
                catch (InvalidDataException e)
                {
                    // Not a zip, or a zip with no game.aslx: a load error, like a bad .aslx.
                    AddError($"Invalid game file: {e.Message}");
                    return false;
                }

                gameDataScanStream = gameData.Data;
            }
            else
            {
                dataStream = gameData.Data;
                // Because dataStream is gameData.Data, we'll need a _copy_ of this for ScanTemplates, otherwise we
                // mess up the stream positions for parsing the XML.
                gameDataScanStream = new MemoryStream();
                await gameData.Data.CopyToAsync(gameDataScanStream);
                dataStream.Seek(0, SeekOrigin.Begin);
                gameDataScanStream.Seek(0, SeekOrigin.Begin);
            }
        }

        var timer = Stopwatch.StartNew();

        try
        {
            using var reader = new XmlTextReader(dataStream);
            do
            {
                reader.Read();
            } while (reader.NodeType != XmlNodeType.Element);

            if (reader.Name == "asl")
            {
                var version = reader.GetAttribute("version");

                if (string.IsNullOrEmpty(version))
                {
                    AddError("No ASL version number found");
                }
                else if (!Versions.TryGetValue(version, out var value))
                {
                    AddError("Incorrect ASL version number");
                }
                else
                {
                    WorldModel.Version = value;
                    WorldModel.VersionString = version;
                }

                var originalFile = reader.GetAttribute("original");

                if (!string.IsNullOrEmpty(originalFile) && string.Equals(Path.GetExtension(originalFile), ".quest", StringComparison.OrdinalIgnoreCase))
                {
                    await LoadCompiledFile(gameData);
                }

                if (!string.IsNullOrEmpty(originalFile))
                {
                    IsSavedGame = true;
                    FilenameUpdated?.Invoke(originalFile);
                }

                // A saved game from before these were written keeps the seed the game started with.
                if (int.TryParse(reader.GetAttribute("randomseed"), NumberStyles.Integer, CultureInfo.InvariantCulture, out var randomSeed)
                    && long.TryParse(reader.GetAttribute("randomsamples"), NumberStyles.Integer, CultureInfo.InvariantCulture, out var randomSamples)
                    && randomSamples >= 0)
                {
                    WorldModel.Random.Restore(randomSeed, randomSamples);
                }
            }
            else
            {
                AddError("File must begin with an ASL element");
            }

            LoadXml(gameDataScanStream, reader);

            reader.Close();
        }
        catch (XmlException e)
        {
            AddError($"Invalid XML: {e.Message}");
        }
        catch (Exception e)
        {
            AddError($"Error: {e.Message}");
        }

        Debug.WriteLine($"XML load time: {timer.ElapsedMilliseconds}ms");
        timer.Restart();

        if (Errors.Count == 0)
        {
            try
            {
                // Scripts are still unparsed text at this point. Only when playing: the editor
                // must show authors what's actually in their file.
                if (_mode == LoadMode.Play)
                {
                    LibraryShims.Apply(WorldModel);
                }

                ResolveGame();
            }
            catch (Exception e)
            {
                AddError($"Error: {e.Message}");
            }
        }

        Debug.WriteLine($"ResolveGame: {timer.ElapsedMilliseconds}ms");

        return Errors.Count == 0;
    }

    // True when the file is a saved game (its <asl> element names the original game file)
    private bool IsSavedGame { get; set; }

    private async Task<Stream> LoadCompiledFile(GameData gameData)
    {
        var result = await PackageReader.LoadPackage(gameData);
        WorldModel.ResourceGetter = result.GetFile;
        WorldModel.GetResourceNames = result.GetFileNames;
        IsCompiledFile = true;
        return result.GameFile;
    }

    private void LoadXml(Stream scanStream, XmlReader reader)
    {
        Element? current = null;
        IXmlLoader? currentLoader = null;

        // Set the "IsEditorLibrary" flag for any library with type="editor", and its sub-libraries
        var isEditorLibrary = (_currentFile.Count > 0 && _currentFile.Peek().IsEditorLibrary) ||
                              reader.GetAttribute("type") == "editor";

        if (!IsCompiledFile && _currentFile.Count == 0 && WorldModel.Version >= WorldModelVersion.v530)
        {
            ScanForTemplates(scanStream);
        }

        var data = new FileData
        {
            Filename = reader.BaseURI,
            IsEditorLibrary = isEditorLibrary
        };

        _currentFile.Push(data);
        UpdateLoadStatus();

        while (reader.Read())
        {
            // ReSharper disable once SwitchStatementMissingSomeEnumCasesNoDefault
            switch (reader.NodeType)
            {
                case XmlNodeType.Element:
                    currentLoader = GetLoader(reader.Name, current);
                    currentLoader.StartElement(reader, ref current);
                    // A loader that reads the element's content itself leaves the reader on its end
                    // tag (or on the element, if it's empty), so there's no text to come for it
                    if (reader.NodeType == XmlNodeType.EndElement || reader.IsEmptyElement)
                    {
                        currentLoader = null;
                    }
                    break;
                case XmlNodeType.EndElement:
                    GetLoader(reader.Name, current).EndElement(reader, ref current);
                    currentLoader = null;
                    break;
                case XmlNodeType.Text:
                case XmlNodeType.CDATA:
                    if (currentLoader == null)
                    {
                        // Stray text between elements, e.g. a typo after a closing tag. Ignore it,
                        // rather than letting ReadContentAsString run on into the next element.
                        break;
                    }

                    currentLoader.SetText(reader.ReadContentAsString(), ref current);
                    // ReadContentAsString leaves the reader on this element's end tag, which the
                    // next Read() moves past, so we need to trigger the EndElement here
                    GetLoader(reader.Name, current).EndElement(reader, ref current);
                    currentLoader = null;
                    break;
            }
        }

        _currentFile.Pop();
        UpdateLoadStatus();
    }

    private void UpdateLoadStatus()
    {
        string status;
        if (_currentFile.Count > 0)
        {
            status = "Loading " + Path.GetFileName(_currentFile.Peek().Filename);
        }
        else
        {
            status = "Finished loading files";
        }

        UpdateStatus(status);
    }

    private void UpdateStatus(string status)
    {
        LoadStatus?.Invoke(this, new LoadStatusEventArgs(status));
    }

    private void AddedElement(Element newElement)
    {
        newElement.MetaFields[MetaFieldDefinitions.Filename] = _currentFile.Peek().Filename;
        newElement.MetaFields[MetaFieldDefinitions.Library] = _currentFile.Count > 1;
        newElement.MetaFields[MetaFieldDefinitions.EditorLibrary] = _currentFile.Peek().IsEditorLibrary;
    }

    private IXmlLoader GetLoader(string name, Element? current)
    {
        if (!_xmlLoaders.TryGetValue(name, out var loader) && current != null)
        {
            loader = _defaultXmlLoader;
        }

        if (loader == null)
        {
            throw new Exception($"Unrecognised tag '{name}' outside object definition");
        }

        return loader;
    }

    private string? GetTemplateAttribute(XmlReader reader, string attribute)
    {
        return GetTemplate(reader.GetAttribute(attribute));
    }

    private string GetTemplateContents(XmlReader reader)
    {
        return GetTemplate(reader.ReadElementContentLeavingEndTag());
    }

    [return: System.Diagnostics.CodeAnalysis.NotNullIfNotNull(nameof(text))]
    private string? GetTemplate(string? text)
    {
        return WorldModel.Template.ReplaceTemplateText(text);
    }

    // resolves "lazy" exit strings into actual objects,
    // and allows scripts to refer to procedures that aren't defined until later in the XML
    private void ResolveGame()
    {
        UpdateStatus("Initialising elements...");
        foreach (var e in WorldModel.Elements.GetElements())
        {
            e.Fields.LazyFields.Resolve(ScriptFactory);
        }
    }

    private void AddError(object? sender, ScriptFactory.AddErrorEventArgs e)
    {
        AddError(e.Error);
    }

    private void AddError(string error)
    {
        Errors.Add(error);
    }

    private Dictionary<string, string?> GetRequiredAttributes(XmlReader reader, RequiredAttributes attribs)
    {
        var result = new Dictionary<string, string?>();

        foreach (var attrib in attribs.Attributes)
        {
            var value = attrib.UseTemplate
                ? GetTemplateAttribute(reader, attrib.Name)
                : reader.GetAttribute(attrib.Name);

            if (attrib.Required && (value == null || (!attrib.AllowBlank && value.Length == 0)))
            {
                throw new Exception($"Missing required attribute '{attrib.Name}' in '{reader.LocalName}' tag");
            }

            result.Add(attrib.Name, value);
        }

        return result;
    }

    private void ScanForTemplates(Stream stream)
    {
        // We only do one pass of a file, but this means that it's difficult for a game
        // file to override any templates specified in libraries. To allow for this, we
        // do a preliminary pass of the base .aslx file to scan for any template definitions,
        // then we add those and mark them as non-overwritable.

        XmlReader reader = new XmlTextReader(stream);

        var templateLoader = new TemplateLoader
        {
            GameLoader = this,
            IsBaseTemplateLoader = true
        };
        Element? e = null;

        while (reader.Read())
        {
            if (reader is {NodeType: XmlNodeType.Element, Name: "template"})
            {
                templateLoader.Load(reader, ref e);
            }
        }
    }

    // Whether a file is already open further up the include chain.
    private bool IsLoadingFile(string filename) =>
        _currentFile.Any(f => string.Equals(f.Filename, filename, StringComparison.OrdinalIgnoreCase));

    private struct FileData
    {
        public string Filename;
        public bool IsEditorLibrary;
    }

    public class LoadStatusEventArgs(string status) : EventArgs
    {
        public string Status { get; private set; } = status;
    }

    private class RequiredAttribute(string name)
    {
        public RequiredAttribute(string name, bool useTemplate, bool allowBlank, bool required)
            : this(name, useTemplate, allowBlank)
        {
            Required = required;
        }

        public RequiredAttribute(string name, bool useTemplate, bool allowBlank)
            : this(name, useTemplate)
        {
            AllowBlank = allowBlank;
        }

        private RequiredAttribute(string name, bool useTemplate)
            : this(name)
        {
            UseTemplate = useTemplate;
        }

        public RequiredAttribute(bool required, string name)
            : this(name)
        {
            Required = required;
        }

        public string Name { get; } = name;
        public bool UseTemplate { get; }
        public bool AllowBlank { get; }
        public bool Required { get; } = true;
    }

    private class RequiredAttributes
    {
        public RequiredAttributes(params RequiredAttribute[] attribs)
        {
            Attributes = [.. attribs];
        }

        public RequiredAttributes(bool canUseTemplates, params string[] attribs)
        {
            Attributes = [];
            foreach (var attrib in attribs)
            {
                Attributes.Add(new RequiredAttribute(attrib, canUseTemplates, false));
            }
        }

        public List<RequiredAttribute> Attributes { get; }
    }

    private class ImplicitTypes
    {
        private readonly Dictionary<string, string> _implicitTypes = [];

        public void Add(string element, string property, string type)
        {
            _implicitTypes.Add(GetKey(element, property), type);
        }

        public string? Get(string element, string property)
        {
            return _implicitTypes.GetValueOrDefault(GetKey(element, property));
        }

        private static string GetKey(string element, string property)
        {
            return element + "~" + property;
        }
    }
}