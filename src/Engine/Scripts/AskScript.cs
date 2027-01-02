using QuestViva.Engine.Functions;

namespace QuestViva.Engine.Scripts;

public class AskScriptConstructor : IScriptConstructor
{
    public string Keyword => "ask";

    public IScript Create(string script, ScriptContext scriptContext)
    {
        var param = Utility.GetRequiredParameter(script, out var afterExpr);
        var callback = Utility.GetScript(afterExpr!);

        var parameters = Utility.SplitParameter(param).ToArray();
        if (parameters.Count() != 1)
        {
            throw new ScriptParseException("askParameterCount", ("parameters", param));
        }

        var callbackScript = ScriptFactory.CreateScript(callback);

        return new AskScript(scriptContext, ScriptFactory, new Expression<string>(parameters[0], scriptContext),
            callbackScript);
    }

    public IScriptFactory ScriptFactory { get; set; } = null!;

    public WorldModel WorldModel { get; set; } = null!;
}

public class AskScript(
    ScriptContext scriptContext,
    IScriptFactory scriptFactory,
    IFunction<string> caption,
    IScript callbackScript)
    : ScriptBase
{
    private readonly WorldModel _worldModel = scriptContext.WorldModel;
    private IFunction<string> _caption = caption;

    public override string Keyword => "ask";

    protected override ScriptBase CloneScript()
    {
        return new AskScript(scriptContext, scriptFactory, _caption.Clone(), (IScript) callbackScript.Clone());
    }

    public override async Task ExecuteAsync(Context c)
    {
        var caption = await _caption.ExecuteAsync(c);
        var inline = _worldModel.Version >= WorldModelVersion.v600;
        var tcs = WorldModel.BeginPrompt(ref _worldModel._questionTcs);
        if (inline)
        {
            await _worldModel.ShowInlineQuestionAsync(caption, result => tcs.TrySetResult(result));
        }

        _worldModel.PlayerUi.ShowQuestion(caption, inline);
        _worldModel.BeginDormantSuspension();
        _worldModel.SignalTurnSuspended(resolveTurn: false);
        _ = AwaitResponseAndRunCallbackAsync(c);
    }

    private async Task AwaitResponseAndRunCallbackAsync(Context c)
    {
        var resolved = false;
        try
        {
            var response = await _worldModel._questionTcs!.Task;
            resolved = true;
            _worldModel.SignalCallbackResolving();
            await _worldModel.PrintInlineQuestionResponseAsync(response);
            c.Parameters!["result"] = response;
            await _worldModel.RunScriptAsync(callbackScript, c);
        }
        catch (OperationCanceledException) { }
        catch (Exception ex) { _worldModel.LogException(ex); }
        finally
        {
            if (!resolved) _worldModel.SignalCallbackResolving();
            await _worldModel.EndInlinePromptAsync(answered: resolved);
            await _worldModel.EndPendingCallbackAsync();
            _worldModel.SignalTurnSuspended();
        }
    }

    public override string Save()
    {
        return SaveScript("ask", callbackScript, _caption.Save());
    }

    public override object? GetParameter(int index)
    {
        switch (index)
        {
            case 0:
                return _caption.Save();
            case 1:
                return callbackScript;
            default:
                throw new ArgumentOutOfRangeException();
        }
    }

    protected override void SetParameterInternal(int index, object? value)
    {
        _caption = index switch
        {
            0 => new Expression<string>((string) value!, scriptContext),
            1 =>
                // any updates to the script should change the script itself - nothing should cause SetParameter to be triggered.
                throw new InvalidOperationException(
                    "Attempt to use SetParameter to change the script of an 'ask' command"),
            _ => throw new ArgumentOutOfRangeException()
        };
    }
}