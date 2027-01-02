using System.Text.RegularExpressions;
using QuestViva.Engine.Scripts;

namespace QuestViva.Engine;

public interface IScriptFactory
{
    IScript CreateScript(string line, ScriptContext scriptContext, bool lazy, bool addExceptionsToLog = true);
    IScript CreateScript(string line, ScriptContext scriptContext);
    IScript CreateScript(string line);
}

public partial class ScriptFactory : IScriptFactory
{
    private readonly bool _lazyLoadingEnabled;
    private int _eagerDepth;
    private readonly FunctionCallScriptConstructor _procConstructor;

    private readonly Dictionary<string, IScriptConstructor> _scriptConstructors = [];
    private readonly SetScriptConstructor _setConstructor;

    // lazy is false only for GameChecker, which parses every script up front to find errors that
    // would otherwise only show when the script first runs. Code view parses eagerly too, but
    // only while it applies an edit (Eager).
    public ScriptFactory(WorldModel worldModel, bool lazy = true)
    {
        WorldModel = worldModel;
        _lazyLoadingEnabled = lazy;

        IScriptConstructor[] constructors =
        [
            new AskScriptConstructor(),
            new CommentScriptConstructor(),
            new CreateExitScriptConstructor(),
            new CreateScriptConstructor(),
            new CreateTimerScriptConstructor(),
            new CreateTurnScriptConstructor(),
            new DestroyScriptConstructor(),
            new DictionaryAddScriptConstructor(),
            new DictionaryRemoveScriptConstructor(),
            new DoScriptConstructor(),
            new ErrorScriptConstructor(),
            new FinishScriptConstructor(),
            new FirstTimeScriptConstructor(),
            new ForEachScriptConstructor(),
            new ForScriptConstructor(),
            new GetInputScriptConstructor(),
            new IfScriptConstructor(),
            new InsertScriptConstructor(),
            new InvokeScriptConstructor(),
            new JSScriptConstructor(),
            new ListAddScriptConstructor(),
            new ListRemoveScriptConstructor(),
            new MsgScriptConstructor(),
            new OnReadyScriptConstructor(),
            new PictureScriptConstructor(),
            new PlaySoundScriptConstructor(),
            new RequestSaveScriptConstructor(),
            new RequestScriptConstructor(),
            new RequestSpeakScriptConstructor(),
            new ReturnScriptConstructor(),
            new RunDelegateScriptConstructor(),
            new SetFieldScriptConstructor(),
            new SetScriptConstructor(),
            new ShowMenuScriptConstructor(),
            new StartTransactionConstructor(),
            new StopSoundScriptConstructor(),
            new SwitchScriptConstructor(),
            new UndoScriptConstructor(),
            new WaitScriptConstructor(),
            new WhileScriptConstructor(),
        ];
        foreach (var c in constructors) AddConstructor(c);

        _setConstructor = (SetScriptConstructor) InitScriptConstructor(new SetScriptConstructor());
        _procConstructor = (FunctionCallScriptConstructor) InitScriptConstructor(new FunctionCallScriptConstructor());
    }

    internal WorldModel WorldModel { get; }

    // Whether each command, and each block nested in one, is parsed only when it first runs.
    private bool Lazy => _lazyLoadingEnabled && _eagerDepth == 0;

    // Until disposed, parses every command now, nested blocks included, so a command whose
    // constructor throws (such as msg ("a", "b")) is reported through ErrorHandler. Lazily,
    // the editor would turn it into an "@failed" script later, with nothing listening (#3432).
    // Scripts built meanwhile keep this factory, and parse lazily again afterwards.
    public IDisposable Eager()
    {
        _eagerDepth++;
        return new EagerScope(this);
    }

    private sealed class EagerScope(ScriptFactory factory) : IDisposable
    {
        private bool _disposed;

        public void Dispose()
        {
            if (!_disposed)
            {
                _disposed = true;
                factory._eagerDepth--;
            }
        }
    }

    public IScript CreateScript(string line)
    {
        return CreateScript(line, new ScriptContext(WorldModel));
    }

    public IScript CreateScript(string line, ScriptContext scriptContext)
    {
        return CreateScript(line, scriptContext, Lazy);
    }

    public IScript CreateScript(string line, ScriptContext scriptContext, bool lazy, bool addExceptionsToLog = true)
    {
        var result = new MultiScript(WorldModel);
        var finished = false;
        IScript? lastIf = null;
        IScript? lastComment = null;
        IScript? lastFirstTime = null;
        IfScriptConstructor? ifConstructor = null;
        // The keyword of a block command on the line before that failed to parse, so its else or
        // otherwise isn't reported as unexpected too.
        string? failedBlock = null;

        if (lazy)
        {
            return new LazyLoadScript(this, line, scriptContext);
        }

        var script = Utility.RemoveComments(Utility.RemoveSurroundingBraces(line), WorldModel.EditMode);
        // Strings are obscured once for the whole script, not again for what's left of it on each
        // line (see Utility.GetScript). An unmatched quote anywhere still fails on the first line.
        string? obscuredScript = null;
        var start = 0;

        while (!finished)
        {
            int remainingStart;
            try
            {
                obscuredScript ??= Utility.ObscureStrings(script);
                line = Utility.GetScript(script, obscuredScript, start, out remainingStart);
            }
            catch (Exception ex)
            {
                if (addExceptionsToLog)
                {
                    AddError(ScriptError(script[start..], ex));
                    break;
                }

                throw;
            }

            line = line.Trim();

            if (!string.IsNullOrEmpty(line))
            {
                IScript? newScript = null;
                var dontAdd = false;
                var addedError = false;

                if (line.StartsWith("else"))
                {
                    if (lastIf == null)
                    {
                        if (failedBlock != "if")
                        {
                            AddError(ProblemText.Of("unexpectedElse", ("script", line)));
                        }
                    }
                    else
                    {
                        // ifConstructor is always set alongside lastIf
                        if (line.StartsWith("else if"))
                        {
                            ifConstructor!.AddElseIf(lastIf, line, scriptContext);
                        }
                        else
                        {
                            ifConstructor!.AddElse(lastIf, line, scriptContext);
                        }
                    }

                    dontAdd = true;
                }
                else if (line.StartsWith("otherwise"))
                {
                    if (lastFirstTime == null)
                    {
                        if (failedBlock != "firsttime")
                        {
                            AddError(ProblemText.Of("unexpectedOtherwise", ("script", line)));
                        }
                    }
                    else
                    {
                        FirstTimeScriptConstructor.AddOtherwiseScript(lastFirstTime, line, this);
                    }

                    dontAdd = true;
                }
                else
                {
                    var constructor = GetScriptConstructor(line);

                    if (constructor is CommentScriptConstructor)
                    {
                        if (lastComment != null)
                        {
                            ((CommentScript) lastComment).AddLine(line);
                            dontAdd = true;
                        }
                        else
                        {
                            newScript = constructor.Create(line, scriptContext);
                            lastComment = newScript;
                        }
                    }
                    else
                    {
                        lastIf = null;
                        lastComment = null;
                        lastFirstTime = null;
                        failedBlock = null;

                        if (constructor != null)
                        {
                            try
                            {
                                if (Lazy)
                                {
                                    newScript = new LazyLoadScript(this, constructor, line, scriptContext);
                                }
                                else
                                {
                                    newScript = constructor.Create(line, scriptContext);
                                }

                                if (constructor.Keyword == "if")
                                {
                                    ifConstructor = (IfScriptConstructor) constructor;
                                    lastIf = newScript;
                                }

                                if (constructor.Keyword == "firsttime")
                                {
                                    lastFirstTime = newScript;
                                }
                            }
                            catch (Exception ex)
                            {
                                AddError(ScriptError(line, ex));
                                addedError = true;
                                failedBlock = constructor.Keyword;
                            }
                        }

                        if (!addedError)
                        {
                            if (newScript == null)
                            {
                                // See if the script is like "myvar = 2". newScript will be null otherwise.
                                newScript = _setConstructor.Create(line, scriptContext);
                            }

                            if (newScript == null)
                            {
                                // See if the script calls a procedure defined by the game
                                newScript = _procConstructor.Create(line, scriptContext);
                            }
                        }
                    }
                }

                if (!dontAdd && !addedError)
                {
                    if (newScript == null)
                    {
                        AddError(ProblemText.Of("unrecognisedCommand", ("script", line)));
                    }
                    else
                    {
                        // A LazyLoadScript keeps its own line, to parse later. A function call or
                        // an assignment is made at once even when loading lazily, and needs it
                        // set, for a runtime error to quote it.
                        if (newScript is not LazyLoadScript)
                        {
                            newScript.Line = line;
                        }

                        result.Add(newScript);
                    }
                }
            }

            if (remainingStart < 0 || remainingStart >= script.Length)
            {
                finished = true;
            }
            else
            {
                start = remainingStart;
            }
        }

        return result;
    }

    public event EventHandler<AddErrorEventArgs>? ErrorHandler;

    private void AddConstructor(IScriptConstructor constructor)
    {
        if (constructor.Keyword != null)
        {
            _scriptConstructors.Add(constructor.Keyword, InitScriptConstructor(constructor));
        }
    }

    private IScriptConstructor InitScriptConstructor(IScriptConstructor constructor)
    {
        constructor.WorldModel = WorldModel;
        constructor.ScriptFactory = this;
        return constructor;
    }

    /// <summary>
    ///     For single-line scripts only - used by the editor to create new script lines
    /// </summary>
    /// <param name="line"></param>
    /// <returns></returns>
    public IScript CreateSimpleScript(string line)
    {
        var result = (IMultiScript) CreateScript(line);
        return result.Scripts.First();
    }

    /// <summary>
    ///     For creating a new function call script, used by the editor
    /// </summary>
    /// <returns></returns>
    public IScript CreateBlankFunctionCallScript()
    {
        return new FunctionCallScript(WorldModel, "");
    }

    [GeneratedRegex(@"^\W")]
    private static partial Regex NonWordCharacterRegex();

    private IScriptConstructor? GetScriptConstructor(string line)
    {
        IScriptConstructor? constructor = null;
        var strength = 0;
        foreach (var (keyword, c) in _scriptConstructors)
        {
            if (line.StartsWith(keyword))
            {
                // The line must start with the script keyword, and then the following
                // character must be a non-word character. For example "msgfunction" is not
                // a match for "msg".

                if (line.Length == keyword.Length ||
                    NonWordCharacterRegex().IsMatch(line.Substring(keyword.Length)) ||
                    c is CommentScriptConstructor || c is JSScriptConstructor)
                {
                    if (keyword.Length > strength)
                    {
                        constructor = c;
                        strength = keyword.Length;
                    }
                }
            }
        }

        return constructor;
    }

    private void AddError(ProblemText text)
    {
        ErrorHandler?.Invoke(this, new AddErrorEventArgs { Error = text.ToEnglish(), Text = text });
    }

    // "Error adding script ...", with the error inside it as the Reason when it's one the Editor
    // can translate.
    private static ProblemText ScriptError(string line, Exception ex) =>
        ProblemText.Of("scriptError", ("script", line), ("reason", ex.Message)) with
        {
            Reason = (ex as ScriptParseException)?.Text
        };

    public class AddErrorEventArgs : EventArgs
    {
        public required string Error { get; set; }

        // Error, in a form the Editor can translate.
        public required ProblemText Text { get; set; }
    }
}