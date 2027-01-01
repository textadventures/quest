using QuestViva.PlayerCore;

namespace QuestViva.Cli;

internal static class StepText
{
    // A step's text as one normalised string, without the game's echo of the command: whoever sent
    // the command already has it.
    public static string Format(HeadlessStep step, string? input) => Format(step.Output, input);

    public static string Format(IEnumerable<HeadlessOutput> output, string? input)
    {
        var lines = HeadlessSession.JoinText(output.Where(o => o.Kind == HeadlessOutputKind.Text).Select(o => o.Text))
            .Split('\n').ToList();

        var first = lines.FindIndex(l => l.Trim().Length > 0);
        if (input != null && first >= 0 && lines[first].Trim() == "> " + input.Trim())
        {
            lines.RemoveRange(0, first + 1);
        }

        var normalised = HeadlessSession.Normalise(string.Join('\n', lines));
        return normalised.Trim().Length == 0 ? "" : normalised;
    }

    // Whether a step's text starts and ends with a blank line, which Format leaves out.
    public static (bool Start, bool End) BlankLines(HeadlessStep step)
    {
        var lines = string.Concat(step.Output.Where(o => o.Kind == HeadlessOutputKind.Text).Select(o => o.Text))
            .Split('\n');
        // A line break at the end leaves an empty last item, which isn't a line.
        return (lines.Length > 1 && lines[0].Trim().Length == 0,
            lines.Length > 2 && lines[^1].Trim().Length == 0 && lines[^2].Trim().Length == 0);
    }

    // Errors in a game's scripts are already printed in its text as "Error running script: ...".
    public static IEnumerable<string> UnprintedErrors(HeadlessStep step, string text) =>
        UnprintedErrors(step.Errors, text);

    public static IEnumerable<string> UnprintedErrors(IEnumerable<string> errors, string text) =>
        errors.Where(e => !text.Contains("Error running script: " + e));
}
