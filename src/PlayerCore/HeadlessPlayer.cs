using System.Collections;
using System.Text.RegularExpressions;
using QuestViva.Common;

namespace QuestViva.PlayerCore;

// The IPlayer behind a HeadlessSession. Every IPlayer member is a UI hook; a headless run no-ops
// all but the text channels and the ones the session inspects (menu / question / wait / pause).
internal sealed class HeadlessPlayer(Action<string> emit, Action clearScreen, Action<string> loadHtml, HeadlessOptions options)
    : IPlayer
{
    public MenuData? PendingMenu;
    public string? PendingQuestion;
    public bool PendingQuestionInline;
    public bool IsWaiting;

    // Whether the wait is for a key press, rather than for a sound to end.
    public bool IsKeyWait;

    public bool IsPausing;

    // Set when the game asks the player to restart it, as Core's restart command does once the
    // player says yes. The game can't restart itself: a browser player reloads it.
    public bool RestartRequested;

    // The status pane's lines: score, health and the like. Games set it three ways, depending on
    // the Quest version and Core library they were published with.
    public IReadOnlyList<string> Status = [];

    // The status lines the game keeps in the location bar (game.pinnedstatusattributes).
    public IReadOnlyList<string> PinnedStatus = [];

    // Whether a Quest 1–4 game shows its panes. Later ones keep this in game.showpanes.
    public bool PanesVisible = true;

    // With HeadlessOptions.Saving: set when the game asks to be saved, for the host to save it.
    public bool SaveRequested;

    // With HeadlessOptions.Transcripts: whether the game wants a transcript kept, and its name.
    // TranscriptViewRequested is set when the player asks to see it.
    public bool TranscriptOn;
    public string? TranscriptName;
    public bool TranscriptViewRequested;

    private const string SavingUnavailable = "[Saving isn't available here, so the game hasn't been saved.]<br/>";
    private const string TranscriptNotKept = "[Transcripts aren't available here, so this one won't be saved.]<br/>";
    private const string TranscriptsUnavailable = "[Transcripts aren't available here.]<br/>";

    public void ShowMenu(MenuData menuData) => PendingMenu = menuData;
    public void ShowQuestion(string caption, bool inline)
    {
        PendingQuestion = caption;
        PendingQuestionInline = inline;
    }

    public void DoWait()
    {
        IsWaiting = true;
        IsKeyWait = true;
    }

    public void DoPause(int ms) => IsPausing = true;

    public void WriteHTML(string html) => emit(html);

    // v540+ games deliver their text as JS calls: JS.addText(html) arrives here as
    // RunScriptAsync("addText", [html]), or "QuestUI.addText" with the current Core library.
    // That is the real output channel.
    public Task RunScriptAsync(string function, object?[]? parameters)
    {
        if (function is "addText" or "QuestUI.addText" && parameters is { Length: > 0 })
        {
            emit(parameters[0]?.ToString() ?? "");
        }
        else if (function == "updateStatus" && parameters is { Length: > 0 })
        {
            // Core libraries before setStatusAttributes
            SetStatusText(parameters[0]?.ToString() ?? "");
        }
        else if (function == "QuestUI.setStatusAttributes" && parameters is [IEnumerable items, ..])
        {
            // A list of dictionaries; "text" is what the pane shows for each.
            var lines = items.OfType<IDictionary>()
                .Select(item => (Text: HeadlessSession.HtmlToText(item["text"]?.ToString() ?? "").Trim(),
                    Pinned: item.Contains("pinned") && item["pinned"] is true))
                .Where(line => line.Text.Length > 0)
                .ToList();
            Status = lines.Select(line => line.Text).ToList();
            PinnedStatus = lines.Where(line => line.Pinned).Select(line => line.Text).ToList();
        }
        else if (function == "QuestUI.restart"
                 // The restart command in Quest 5's Core, and Quest Viva's before QuestUI, which
                 // games published with it keep.
                 || (function == "eval" && parameters is [string script, ..] && script.Contains("RestartGame")))
        {
            RestartRequested = true;
        }
        else if (function is "QuestUI.clearScreen" or "clearScreen")
        {
            clearScreen();
        }
        // A saved game's output, which the game replays when it's loaded.
        else if (function == "loadHtml" && parameters is [string html, ..])
        {
            loadHtml(html);
        }
        // enableTranscript, disableTranscript, killTranscript and showTranscript are what games
        // published before Quest Viva 6.1 call.
        else if (function.StartsWith("QuestUI.transcript.", StringComparison.Ordinal)
                 || function is "enableTranscript" or "disableTranscript" or "killTranscript" or "showTranscript")
        {
            Transcript(function.Replace("QuestUI.transcript.", "").Replace("Transcript", ""),
                parameters is [string name, ..] ? name : null);
        }

        return Task.CompletedTask;
    }

    private void Transcript(string action, string? name)
    {
        if (!options.Transcripts)
        {
            // There's nowhere to keep a transcript. Core still prints its "Start of a transcript"
            // header (and, later, "End of transcript."), so say so rather than seem to record one.
            if (action == "enable")
            {
                emit(TranscriptNotKept);
            }
            else if (action == "show")
            {
                emit(TranscriptsUnavailable);
            }

            return;
        }

        switch (action)
        {
            case "enable":
                TranscriptOn = true;
                if (!string.IsNullOrWhiteSpace(name))
                {
                    TranscriptName = name.Trim();
                }

                break;
            case "setName" when !string.IsNullOrWhiteSpace(name):
                TranscriptName = name.Trim();
                break;
            case "disable":
            case "kill":
                TranscriptOn = false;
                break;
            case "show":
                TranscriptViewRequested = true;
                break;
        }
    }

    public void SetWindowMenu(MenuData menuData) { }

    // A synchronous `play sound` is a suspend, not just a UI hook: PlaySoundScript parks the
    // script on the same TCS `wait` uses, and only resumes on FinishWait(), which a browser player
    // calls when the audio ends. Headless there is no audio, so without this the rest of the script
    // (often the ending's msg + finish) never runs, while the game still accepts commands - a
    // silent half-dead session. Flagging IsWaiting hands the resume to the session's wait loop.
    public Task PlaySoundAsync(string filename, bool synchronous, bool looped)
    {
        if (synchronous)
        {
            IsWaiting = true;
            IsKeyWait = false;
        }

        return Task.CompletedTask;
    }

    public void StopSound() { }
    public Task<string> GetUrlAsync(string filename) => Task.FromResult(filename);
    public void LocationUpdated(string location) { }
    public void UpdateGameName(string name) { }
    public void ClearScreen() => clearScreen();
    // Quest 1–4, and ASL before v540: HtmlToText turns the picture into a marker on its own line,
    // as a browser player shows it.
    public Task ShowPictureAsync(string filename)
    {
        emit($"<img src=\"{System.Net.WebUtility.HtmlEncode(filename)}\" /><br/>");
        return Task.CompletedTask;
    }
    public void SetPanesVisible(string data) => PanesVisible = data != "off";
    // Quest 4, and request (SetStatus, ...) in older Core libraries: lines separated by newlines
    // or <br>.
    public void SetStatusText(string text) =>
        Status = Regex.Split(text, @"\r?\n|<br\s*/?>")
            .Select(line => HeadlessSession.HtmlToText(line).Trim())
            .Where(line => line.Length > 0)
            .ToList();
    public void SetBackground(string colour) { }
    public void SetForeground(string colour) { }
    public void SetLinkForeground(string colour) { }
    public void Quit() { }
    public void SetFont(string fontName) { }
    public void SetFontSize(string fontSize) { }
    public void Speak(string text) { }
    // Every save command (Core's, requestsave, Quest 1–4's) ends here. Without a host that saves,
    // nothing else would tell the player that nothing was saved.
    public void RequestSave(string? html)
    {
        if (options.Saving)
        {
            SaveRequested = true;
        }
        else
        {
            emit(SavingUnavailable);
        }
    }
    public void Show(string element) { }
    public void Hide(string element) { }
    public void SetCompassDirections(IEnumerable<string> dirs) { }
    public void SetInterfaceString(string name, string text) { }
    public void SetPanelContents(string html) { }
    public void Log(string text) { }
    public void SetTurnPending(bool pending) { }
}
