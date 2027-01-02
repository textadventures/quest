using QuestViva.PlayerCore;

namespace QuestViva.Cli;

// `qv walkthrough`: runs a game's built-in walkthroughs, each from a fresh start, and exits non-zero
// if any fails, so authors can run them in CI. A walkthrough's output is compared with the output
// it recorded (WalkthroughOutput), and a step whose output changed fails it. With --accept, each
// walkthrough that ran every step keeps its output as its recorded output instead.
internal static class WalkthroughCommand
{
    public static async Task<int> RunAsync(FileInfo game, string? name, int? seed, bool quiet, bool accept = false)
    {
        if (!game.Exists)
        {
            await Console.Error.WriteLineAsync($"File not found: {game.FullName}");
            return 1;
        }

        if (accept && seed != null)
        {
            await Console.Error.WriteLineAsync("--accept can't be used with --seed: a walkthrough's recorded output is from its own seed.");
            return 1;
        }

        if (accept && !game.Extension.Equals(".aslx", StringComparison.OrdinalIgnoreCase))
        {
            await Console.Error.WriteLineAsync("--accept needs an .aslx file: a .quest file has no walkthroughs to keep output in.");
            return 1;
        }

        // A fixed seed by default, so a walkthrough that passes once passes every time, and in CI. A
        // walkthrough can choose its own, and --seed overrides both.
        HeadlessSession session;
        var sessionSeed = seed ?? HeadlessSession.DefaultSeed;
        try
        {
            session = await HeadlessSession.StartAsync(GameFiles.Load(game), sessionSeed);
        }
        catch (InvalidOperationException ex)
        {
            await Console.Error.WriteLineAsync(ex.Message);
            return 1;
        }

        var names = HeadlessWalkthrough.Names(session);
        if (name != null && !names.Contains(name))
        {
            await Console.Error.WriteLineAsync(names.Count == 0
                ? "The game has no walkthroughs."
                : $"The game has no walkthrough called '{name}'. Its walkthroughs: {string.Join(", ", names)}");
            return 1;
        }

        if (names.Count == 0)
        {
            await Console.Error.WriteLineAsync("The game has no walkthroughs.");
            return 1;
        }

        var failed = 0;
        var first = true;
        var accepted = new Dictionary<string, IReadOnlyList<string>>();
        ISet<string> inFile = new HashSet<string>();
        if (accept)
        {
            try
            {
                inFile = WalkthroughOutputFile.Names(game.FullName);
            }
            catch (System.Xml.XmlException ex)
            {
                await Console.Error.WriteLineAsync($"Couldn't read {game.Name}: {ex.Message}");
                return 1;
            }
        }
        foreach (var walkthrough in name != null ? [name] : names)
        {
            var walkthroughSeed = seed ?? session.Game.Walkthroughs.Walkthroughs[walkthrough].Seed ?? HeadlessSession.DefaultSeed;
            if (!first || walkthroughSeed != sessionSeed)
            {
                sessionSeed = walkthroughSeed;
                session = await HeadlessSession.StartAsync(GameFiles.Load(game), sessionSeed);
            }

            if (!quiet)
            {
                if (!first)
                {
                    Console.WriteLine();
                }

                Console.WriteLine($"=== {walkthrough} ===");
                Console.WriteLine();
                TerminalText.Write(StepText.Format(session.Opening, null));
            }

            first = false;
            // With --seed, the random numbers aren't the ones the output was recorded with.
            var result = await HeadlessWalkthrough.RunAsync(session, walkthrough, quiet ? null : WriteStep,
                checkOutput: seed == null);

            if (!quiet)
            {
                Console.WriteLine();
            }

            // Only a run of every step is kept: an output change is the only failure it can have.
            if (accept && result.Output is { AllStepsRan: true } check && result.StepsRun == result.StepCount &&
                (result.Passed || result.Failure == HeadlessWalkthrough.OutputChanged))
            {
                if (inFile.Contains(walkthrough))
                {
                    accepted[walkthrough] = check.Entries;
                    Console.WriteLine($"ACCEPTED {result.Name} ({result.StepCount} steps)");
                    continue;
                }

                // From an included library, which isn't this file to change
                Console.WriteLine($"FAIL {result.Name}: it isn't in {game.Name}, so its output can't be kept there.");
                failed++;
                continue;
            }

            Console.WriteLine(Summary(result));
            Console.Write(OutputDifference(result, AcceptHint) ?? UnrecordedNote(result, "--accept keeps it."));

            if (!result.Passed)
            {
                failed++;
            }
        }

        if (accepted.Count > 0)
        {
            try
            {
                WalkthroughOutputFile.Save(game.FullName, accepted);
            }
            catch (Exception ex) when (ex is InvalidOperationException or IOException or System.Xml.XmlException or UnauthorizedAccessException)
            {
                await Console.Error.WriteLineAsync($"Couldn't save the output: {ex.Message}");
                return 1;
            }
        }

        return failed == 0 ? 0 : 1;
    }

    public static string Summary(WalkthroughResult result) => result.Passed
        ? $"PASS {result.Name} ({result.StepCount} steps)"
        : result.FailedStep is { } step
            ? $"FAIL {result.Name} at step {step} of {result.StepCount}: {result.Failure}"
            : $"FAIL {result.Name}: {result.Failure}";

    // Steps added or edited since the walkthrough's output was last accepted have none to compare
    // with. A walkthrough with none at all doesn't say so: its author may not want any.
    public static string UnrecordedNote(WalkthroughResult result, string hint) =>
        result.Passed && result.Output is { HasRecordedOutput: true, Unrecorded: > 0 and var n }
            ? $"  {n} {(n == 1 ? "step has" : "steps have")} no recorded output to compare with. {hint}\n"
            : "";

    private const string AcceptHint = "If the new output is right, run again with --accept to keep it.";

    // The recorded and new output of the step whose output changed, when that's why the
    // walkthrough failed.
    // hint says how to keep the new output.
    public static string? OutputDifference(WalkthroughResult result, string hint)
    {
        if (result.Failure != HeadlessWalkthrough.OutputChanged || result.Output is not { ChangedStep: { } changed } check)
        {
            return null;
        }

        return $"  Step: {check.StepLine(changed)}\n" +
               $"  Recorded output:\n{Indent(check.RecordedText(changed) ?? "")}" +
               $"  Output now:\n{Indent(check.ActualText(changed))}" +
               $"  {hint}\n";
    }

    private static string Indent(string text) => text.Length == 0
        ? "    (none)\n"
        : string.Concat(text.Split('\n').Select(line => "    " + line + "\n"));

    private static void WriteStep(WalkthroughStep step)
    {
        TerminalText.WriteLine(StepLine(step));
        if (step.Response != null)
        {
            TerminalText.Write(StepText.Format(step.Response, step.Step));
        }
    }

    // How a step is shown in a transcript: a command as the player typed it, anything else as the
    // walkthrough wrote it, in brackets.
    public static string StepLine(WalkthroughStep step) => step.AssertPassed switch
    {
        true => $"[{step.Step}: passed]",
        false => $"[{step.Step}: FAILED]",
        _ when IsCommand(step.Step) => $"> {step.Step}",
        _ => $"[{step.Step}]"
    };

    private static bool IsCommand(string step) => WalkthroughRunner.FromWalkthrough(step).Command;
}
