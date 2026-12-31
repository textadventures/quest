namespace QuestViva.PlayerCore;

// One walkthrough step as it ran. Response is what the game printed, and is null for a step that
// doesn't run a turn (assert:, label:, delay:, runtime:). AssertPassed is set for assert: steps.
public sealed record WalkthroughStep(int Number, string Step, HeadlessStep? Response, bool? AssertPassed);

// How a walkthrough went. When it failed, FailedStep is the 1-based number of the step it failed
// at (null if it failed before any step, or because the game ended early), and Failure says why.
//
// Output is the check of the run's output against the walkthrough's recorded output
// (WalkthroughOutput), or null when it wasn't checked. A step whose output differs fails the
// walkthrough, but the rest of its steps still run, so that Output has all of their text. Another
// failure, at any step, is reported instead.
public sealed record WalkthroughResult(string Name, int StepCount, int StepsRun, int? FailedStep, string? Failure)
{
    public bool Passed => Failure == null;

    public WalkthroughOutputCheck? Output { get; init; }
}

// Runs one of a game's built-in walkthroughs in a HeadlessSession, with the step syntax the
// player's WalkthroughRunner uses: a command, menu:<key> or answer:yes/no while a menu or question
// is pending (or, for a v600+ menu or question drawn as numbered links, the number recording
// captures when one is clicked), assert:<expression>, event:<name>;<param>, delay:<ms>, tick:<seconds>,
// cancel: (a menu), and label:/runtime:/wait:/pause:, which are ignored: waits and pauses end by
// themselves here.
//
// Unlike the player's runner, which stops quietly at a failed assert and only shows script errors
// in the transcript, this is meant for CI and agents, so anything that means the walkthrough no
// longer does what its author wrote fails it: a failed or broken assert, a script error, a menu
// answer that isn't an option, a step that doesn't match what the game is waiting for, or the
// game ending before the last step.
//
// delay: is real time in the player, during which the game's timers keep running. Here it
// advances the game clock instead, after every step from then on as the player's delay applies,
// a whole second at a time as the player's timer does.
public static class HeadlessWalkthrough
{
    // The Failure of a walkthrough whose output changed.
    public const string OutputChanged = "The output is different from the walkthrough's recorded output.";

    public static IReadOnlyList<string> Names(HeadlessSession session) =>
        session.Game.Walkthroughs.Walkthroughs.Keys.ToList();

    // checkOutput: compare each step's output with the walkthrough's recorded output. A run with a
    // seed other than the walkthrough's own leaves it out, as its random numbers differ.
    public static async Task<WalkthroughResult> RunAsync(HeadlessSession session, string name,
        Action<WalkthroughStep>? onStep = null, bool checkOutput = true)
    {
        var indexes = new List<int>();
        var result = await RunStepsAsync(session, name, onStep, checkOutput, indexes);
        // Any other failure is the one to report, even after a changed output: the run didn't get
        // to the end, so its output can't be accepted, and the failure says why.
        if (result.Failure != null || result.Output is not { ChangedIndex: { } changed })
        {
            return result;
        }

        var number = indexes.IndexOf(changed) + 1;

        return result with
        {
            FailedStep = number,
            Failure = OutputChanged
        };
    }

    private static async Task<WalkthroughResult> RunStepsAsync(HeadlessSession session, string name,
        Action<WalkthroughStep>? onStep, bool checkOutput, List<int> indexes)
    {
        if (!session.Game.Walkthroughs.Walkthroughs.TryGetValue(name, out var walkthrough))
        {
            throw new ArgumentException($"The game has no walkthrough called '{name}'.", nameof(name));
        }

        List<string> steps;
        try
        {
            var all = walkthrough.Steps.Select((s, i) => (Step: s.Trim(), Index: i)).Where(s => s.Step.Length > 0).ToList();
            steps = all.Select(s => s.Step).ToList();
            // Each step's index in walkthrough.Steps, which keeps blank lines.
            indexes.AddRange(all.Select(s => s.Index));
        }
        catch (InvalidOperationException ex)
        {
            // Its steps aren't a list, which isn't something to report as zero steps passing.
            return new WalkthroughResult(name, 0, 0, null, ex.Message);
        }

        var delay = 0;
        var elapsed = 0;
        var check = checkOutput ? new WalkthroughOutputCheck(walkthrough) : null;

        for (var i = 0; i < steps.Count; i++)
        {
            var number = i + 1;
            var step = steps[i];
            WalkthroughResult Fail(string reason) => new(name, steps.Count, i, number, reason) { Output = check };

            if (session.Finished)
            {
                return new WalkthroughResult(name, steps.Count, i, null,
                    $"The game ended after step {i}, with {steps.Count - i} {(steps.Count - i == 1 ? "step" : "steps")} left.")
                {
                    Output = check
                };
            }

            HeadlessStep? response = null;
            bool? assertPassed = null;
            IReadOnlyList<HeadlessOutput> assertOutput = [];

            if (step.StartsWith("tick:", StringComparison.Ordinal))
            {
                // N seconds of game time, as a Preview saved as a walkthrough records them.
                if (!int.TryParse(step[5..].Trim(), out var seconds) || seconds < 0)
                {
                    return Fail("A tick must be a whole number of seconds.");
                }

                response = await session.TickAsync(seconds);
            }
            else if (step is "wait:" or "pause:")
            {
                // The player ended a wait or pause. Here waits and pauses end by themselves as soon
                // as the game is waiting at one, so there's nothing left to do.
            }
            else if (step == "cancel:")
            {
                if (session.PendingMenu is not { } cancelled)
                {
                    return Fail("No menu is waiting to be cancelled.");
                }

                if (!cancelled.AllowCancel)
                {
                    return Fail($"The menu (\"{cancelled.Caption}\") can't be cancelled.");
                }

                response = await session.CancelMenuAsync();
            }
            else if (session.PendingMenu is { } menu)
            {
                if (step.StartsWith("menu:", StringComparison.Ordinal))
                {
                    var key = step[5..];
                    if (!menu.Options.ContainsKey(key))
                    {
                        return Fail($"'{key}' isn't one of the menu's options ({string.Join(", ", menu.Options.Keys)}).");
                    }

                    response = await session.AnswerMenuAsync(key);
                }
                else if (menu.Inline && WalkthroughPrompts.InlineMenuKey(menu, step) is { } key)
                {
                    // The option's number, as recording a walkthrough captures a click on its link.
                    response = await session.AnswerMenuAsync(key);
                }
                else if (menu.Inline && menu.AllowCancel)
                {
                    // A command typed at a menu that can be cancelled dismisses it, then runs.
                    response = await session.AnswerMenuAsync(step);
                    response = Combine(response, await session.SendCommandAsync(step));
                }
                else
                {
                    return Fail($"A menu (\"{menu.Caption}\") is waiting for an answer, but the step isn't menu:<key>" +
                                (menu.Inline ? " or the number of one of its options." : "."));
                }
            }
            else if (session.PendingQuestion is { } question)
            {
                var answer = step.StartsWith("answer:", StringComparison.Ordinal)
                    ? step[7..] switch { "yes" => true, "no" => false, _ => (bool?) null }
                    : session.PendingQuestionInline ? WalkthroughPrompts.InlineQuestionAnswer(step) : null;
                if (answer == null)
                {
                    return Fail($"A question (\"{question}\") is waiting for an answer, but the step isn't answer:yes or answer:no.");
                }

                response = await session.AnswerQuestionAsync(answer.Value);
            }
            else if (step.StartsWith("menu:", StringComparison.Ordinal))
            {
                // A ShowMenu (...) { } or Ask (...) { } menu, which prints its own links rather than
                // going through IPlayer.ShowMenu.
                var key = step[5..];
                if (!await WalkthroughPrompts.IsBlockMenuWaitingAsync(session.Game))
                {
                    return Fail("No menu or question is waiting for an answer.");
                }

                if (!await WalkthroughPrompts.IsBlockMenuOptionAsync(session.Game, key))
                {
                    return Fail($"'{key}' isn't one of the menu's options.");
                }

                response = await session.SendEventAsync("ShowMenuResponse", key);
            }
            else if (step.StartsWith("answer:", StringComparison.Ordinal))
            {
                return Fail("No question is waiting for an answer. For Ask (...) { }, use event:ShowMenuResponse;<key>.");
            }
            else if (step.StartsWith("assert:", StringComparison.Ordinal))
            {
                try
                {
                    (assertPassed, assertOutput) = await session.AssertWithOutputAsync(step[7..]);
                }
                catch (Exception ex)
                {
                    onStep?.Invoke(new WalkthroughStep(number, step, null, false));
                    return Fail($"The assert couldn't be evaluated: {ex.Message}");
                }
            }
            else if (step.StartsWith("label:", StringComparison.Ordinal) || step.StartsWith("runtime:", StringComparison.Ordinal))
            {
                // Labels are notes for the reader, and runtime: prints the elapsed real time.
            }
            else if (step.StartsWith("delay:", StringComparison.Ordinal))
            {
                if (!int.TryParse(step[6..].Trim(), out delay) || delay < 0)
                {
                    return Fail("A delay must be a whole number of milliseconds.");
                }
            }
            else if (step.StartsWith("event:", StringComparison.Ordinal))
            {
                var parts = step[6..].Split(';', 2);
                response = await session.SendEventAsync(parts[0], parts.Length > 1 ? parts[1] : "");
            }
            else
            {
                response = await session.SendCommandAsync(step);
            }

            if (delay > 0 && !session.Finished)
            {
                elapsed += delay;
                if (elapsed >= 1000)
                {
                    var tick = await session.TickAsync(elapsed / 1000);
                    elapsed %= 1000;
                    response = response == null ? tick : Combine(response, tick);
                }
            }

            check?.Step(indexes[i], response == null ? "" : WalkthroughOutput.FromOutput(response.Output));
            onStep?.Invoke(new WalkthroughStep(number, step, response, assertPassed));

            if (assertPassed == false)
            {
                var assertError = assertOutput.FirstOrDefault(o => o.Kind == HeadlessOutputKind.Error);
                return Fail(assertError == null
                    ? $"Assert failed: {step[7..]}"
                    : $"Assert failed: {step[7..]} (script error while evaluating it: {assertError.Text})");
            }

            if (response?.Errors.FirstOrDefault() is { } error)
            {
                return Fail($"Script error: {error}");
            }
        }

        return new WalkthroughResult(name, steps.Count, steps.Count, null, null) { Output = check };
    }

    // A step's response followed by the timer output its delay produced, with what the game is
    // waiting for taken from the later one.
    private static HeadlessStep Combine(HeadlessStep first, HeadlessStep then) => new()
    {
        Output = [..first.Output, ..then.Output],
        PendingMenu = then.PendingMenu,
        PendingQuestion = then.PendingQuestion,
        PendingQuestionInline = then.PendingQuestionInline,
        Finished = then.Finished,
        Exits = then.Exits,
        Objects = then.Objects,
        Inventory = then.Inventory,
        Status = then.Status,
        PinnedStatus = then.PinnedStatus,
        StatusPaneVisible = then.StatusPaneVisible,
        PanesVisible = then.PanesVisible,
        CompassVisible = then.CompassVisible
    };
}
