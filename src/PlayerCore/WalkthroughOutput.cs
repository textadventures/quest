using System.Text;
using System.Text.RegularExpressions;
using QuestViva.Common;

namespace QuestViva.PlayerCore;

// A walkthrough remembers the output of the run its author last accepted (#3320, part 2), so a run
// can say which step's output first changed, as the editor Preview's Replay to here does. It is
// kept with the walkthrough in the game file (IWalkthrough.Output) as one entry for each of the
// walkthrough's own steps - not its parent's, which the parent keeps - and each entry is the step's
// line, then the game's text on the lines after it. The step's line is what keeps an entry with its
// step when steps are edited: entries are matched with steps from the first, and stop matching at
// the first step whose line isn't the entry's, as everything the game does after an edited step can
// change. Steps after that have no recorded output until the author accepts a new run.
//
// The text is plain text, from the same HTML in the editor's Play (WasmPlayerBridge) and in
// `qv walkthrough` (HeadlessWalkthrough), and output is compared with its whitespace collapsed:
// the two can break lines differently, as a browser player and a terminal do.
public static partial class WalkthroughOutput
{
    public static string Entry(string step, string text) => text.Length == 0 ? step : step + "\n" + text;

    public static (string Step, string Text) ParseEntry(string entry)
    {
        var newline = entry.IndexOf('\n');
        return newline < 0 ? (entry, "") : (entry[..newline], entry[(newline + 1)..]);
    }

    // The text of HTML the game printed during a step.
    public static string FromHtml(IEnumerable<string> html)
    {
        var midLine = false;
        var text = new StringBuilder();
        foreach (var piece in html)
        {
            text.Append(HeadlessSession.HtmlToText(piece, ref midLine));
        }

        return Tidy(text.ToString());
    }

    // The text of a headless step's output, without its errors.
    public static string FromOutput(IEnumerable<HeadlessOutput> output) =>
        Tidy(string.Concat(output.Where(o => o.Kind == HeadlessOutputKind.Text).Select(o => o.Text)));

    private static string Tidy(string text) => HeadlessSession.Normalise(text).Trim('\n');

    public static bool Same(string a, string b) => Collapse(a) == Collapse(b);

    private static string Collapse(string text) => WhitespaceRegex().Replace(text, " ").Trim();

    [GeneratedRegex(@"\s+")]
    private static partial Regex WhitespaceRegex();

    // The text recorded for each of a walkthrough's own steps, or null for a step with none (see
    // above).
    public static string?[] Recorded(IReadOnlyList<string> steps, IReadOnlyList<string> entries)
    {
        var recorded = new string?[steps.Count];
        for (var i = 0; i < steps.Count && i < entries.Count; i++)
        {
            var (step, text) = ParseEntry(entries[i].Replace("\r\n", "\n"));
            if (step != steps[i])
            {
                break;
            }

            recorded[i] = text;
        }

        return recorded;
    }

    // wait: and pause: are where the player ended a wait or pause. `qv walkthrough` ends them as
    // soon as the game waits, so what the game prints after one belongs to the step that began the
    // wait, in both, and the step itself has none.
    public static bool BelongsToStepBefore(string step) => step is "wait:" or "pause:";
}

// Compares a run of a walkthrough's steps with its recorded output. The runner calls Step with each
// step's text as it finishes, with the index into the walkthrough's Steps, its parent's included.
public sealed class WalkthroughOutputCheck
{
    private readonly string[] _ownSteps;
    private readonly string?[] _recorded;
    private readonly string?[] _texts;
    private readonly int _parentSteps;
    private int _lastOwnStep = -1;

    public WalkthroughOutputCheck(IWalkthrough walkthrough)
    {
        _ownSteps = walkthrough.OwnSteps.Select(s => s.Trim()).ToArray();
        _parentSteps = walkthrough.Steps.Length - walkthrough.OwnSteps.Length;
        _recorded = WalkthroughOutput.Recorded(_ownSteps, walkthrough.Output);
        _texts = new string?[_ownSteps.Length];
        HasRecordedOutput = _recorded.Any(r => r != null);
    }

    // Whether any step has recorded output to compare with.
    public bool HasRecordedOutput { get; }

    // The first of the walkthrough's own steps (0-based) whose output differs from the recorded
    // output, or null.
    public int? ChangedStep
    {
        get
        {
            for (var i = 0; i <= _lastOwnStep; i++)
            {
                if (_recorded[i] is { } recorded && !WalkthroughOutput.Same(recorded, _texts[i] ?? ""))
                {
                    return i;
                }
            }

            return null;
        }
    }

    // ChangedStep as an index into the walkthrough's Steps, its parent's included.
    public int? ChangedIndex => ChangedStep + _parentSteps;

    // How many of the steps that ran had no recorded output to compare with.
    public int Unrecorded => Enumerable.Range(0, _lastOwnStep + 1)
        .Count(i => _recorded[i] == null && !WalkthroughOutput.BelongsToStepBefore(_ownSteps[i]));

    public int StepsRun => _lastOwnStep + 1;

    public string? RecordedText(int ownStep) => _recorded[ownStep];

    public string ActualText(int ownStep) => _texts[ownStep] ?? "";

    public string StepLine(int ownStep) => _ownSteps[ownStep];

    public string[] OwnStepLines => _ownSteps.ToArray();

    // The walkthrough's own steps that ran, with their output, as the walkthrough keeps them.
    public IReadOnlyList<string> Entries =>
        _ownSteps.Take(_lastOwnStep + 1).Select((step, i) => WalkthroughOutput.Entry(step, _texts[i] ?? "")).ToList();

    public bool AllStepsRan => _lastOwnStep == _ownSteps.Length - 1;

    // A step (an index into Steps) has finished, with this text.
    public void Step(int index, string text)
    {
        var own = index - _parentSteps;
        if (own < 0 || own >= _ownSteps.Length)
        {
            return;
        }

        _lastOwnStep = own;
        if (WalkthroughOutput.BelongsToStepBefore(_ownSteps[own]))
        {
            _texts[own] = "";
            // Into the step that began the wait, if it's the walkthrough's own: ticks while the wait
            // was on screen are steps of their own, which `qv walkthrough` runs after it.
            var before = own - 1;
            while (before >= 0 && (WalkthroughOutput.BelongsToStepBefore(_ownSteps[before]) ||
                                   _ownSteps[before].StartsWith("tick:", StringComparison.Ordinal)))
            {
                before--;
            }

            if (before >= 0 && text.Length > 0)
            {
                _texts[before] = Join(_texts[before], text);
            }

            return;
        }

        _texts[own] = text;
    }

    private static string Join(string? first, string then) =>
        string.IsNullOrEmpty(first) ? then : new StringBuilder(first).Append('\n').Append(then).ToString();
}
