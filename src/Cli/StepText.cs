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

    // Errors in a game's scripts are already printed in its text as "Error running script: ...".
    public static IEnumerable<string> UnprintedErrors(HeadlessStep step, string text) =>
        UnprintedErrors(step.Errors, text);

    public static IEnumerable<string> UnprintedErrors(IEnumerable<string> errors, string text) =>
        errors.Where(e => !text.Contains("Error running script: " + e));
}
