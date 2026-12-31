using System.Xml;
using QuestViva.PlayerCore;

namespace QuestViva.Cli;

// `qv play`: an interactive terminal player. Unlike serve and mcp, it saves games and keeps
// transcripts, as files in the current folder, and clears the screen when the game does.
internal sealed class PlayCommand
{
    private readonly FileInfo _game;
    private readonly HeadlessSession _session;

    // The last file the game was saved to or loaded from, which the next save offers first.
    private string? _savePath;

    // The status pane's lines when they were last shown.
    private IReadOnlyList<string> _shownStatus = [];

    private StreamWriter? _transcript;
    private string? _transcriptPath;

    private PlayCommand(FileInfo game, HeadlessSession session, string? savePath)
    {
        _game = game;
        _session = session;
        _savePath = savePath;
    }

    public static async Task<int> RunAsync(FileInfo game, int? seed, FileInfo? load)
    {
        if (!game.Exists)
        {
            await Console.Error.WriteLineAsync($"File not found: {game.FullName}");
            return 1;
        }

        // A .quest-save says which game it's a save of.
        if (load == null && game.Extension.Equals(".quest-save", StringComparison.OrdinalIgnoreCase))
        {
            load = game;
            var original = FindOriginalGame(load, out var error);
            if (original == null)
            {
                await Console.Error.WriteLineAsync(error);
                return 1;
            }

            game = original;
        }
        else if (load == null && game.Extension.Equals(".qsg", StringComparison.OrdinalIgnoreCase))
        {
            await Console.Error.WriteLineAsync(
                $"{game.Name} is a saved game, which doesn't say which game it's from. Give the game too: qv play <game> --load {game.Name}");
            return 1;
        }

        if (load is { Exists: false })
        {
            await Console.Error.WriteLineAsync($"File not found: {load.FullName}");
            return 1;
        }

        HeadlessSession session;
        try
        {
            session = await HeadlessSession.StartAsync(GameFiles.Load(game), seed ?? Random.Shared.Next(),
                options: new HeadlessOptions { Saving = true, Transcripts = true },
                saveData: load == null ? null : await File.ReadAllBytesAsync(load.FullName));
        }
        catch (InvalidOperationException ex)
        {
            await Console.Error.WriteLineAsync(ex.Message);
            return 1;
        }

        var play = new PlayCommand(game, session, load?.FullName);
        if (load != null)
        {
            Console.WriteLine($"[Carrying on from {Display(load.FullName)}.]");
            Console.WriteLine();
        }

        await play.RunAsync();
        return 0;
    }

    private async Task RunAsync()
    {
        try
        {
            await AfterStepAsync(_session.Opening, null);

            while (!_session.Finished)
            {
                WritePrompt();
                Console.Write("> ");
                var input = Console.ReadLine();
                if (input == null)
                {
                    break;
                }

                if (input.Trim().Length == 0)
                {
                    continue;
                }

                _transcript?.WriteLine("> " + input);
                var step = await _session.SendAsync(input);
                if (step.PendingMenu != null && step.Output.Count == 0)
                {
                    WriteLine("Choose an option by its number.");
                    WriteLine("");
                    continue;
                }

                await AfterStepAsync(step, input);
            }

            if (_session.Finished)
            {
                WriteLine("The game has ended.");
            }
        }
        finally
        {
            CloseTranscript();
        }
    }

    private async Task AfterStepAsync(HeadlessStep step, string? input)
    {
        // A transcript the game turned on in this step starts with this step's output, so it has
        // the game's own "transcript on" message. One it turned off ends before it.
        if (_session.TranscriptOn && TranscriptPath() != _transcriptPath)
        {
            CloseTranscript();
            OpenTranscript();
        }

        Write(step, input);
        WriteStatus(step);

        if (!_session.TranscriptOn && _transcript != null)
        {
            CloseTranscript();
        }

        if (step.TranscriptViewRequested)
        {
            Console.WriteLine(_transcriptPath == null
                ? "[No transcript is being kept.]"
                : $"[The transcript is being written to {Display(_transcriptPath)}.]");
            Console.WriteLine();
        }

        if (step.SaveRequested)
        {
            await SaveAsync();
        }
    }

    // v600+ games draw menus and questions in their own text. Older ones expect a dialog, so
    // stand in for it.
    private void WritePrompt()
    {
        if (_session.PendingMenu is { Inline: false } menu)
        {
            WriteLine(menu.Caption);
            var n = 1;
            foreach (var option in menu.Options.Values)
            {
                WriteLine($"{n++}: {option}");
            }
        }
        else if (_session.PendingQuestion is { } question && !_session.PendingQuestionInline)
        {
            WriteLine($"{question} (yes/no)");
        }
    }

    private void Write(HeadlessStep step, string? input)
    {
        var text = StepText.Format(step, input);

        // The screen only shows what came after the game last cleared it. The transcript keeps
        // everything.
        var clear = step.Output.ToList().FindLastIndex(o => o.Kind == HeadlessOutputKind.ClearScreen);
        if (clear >= 0 && ClearConsole())
        {
            // The status went with it.
            _shownStatus = [];
            TerminalText.Write(StepText.Format(step.Output.Skip(clear + 1), null));
        }
        else
        {
            TerminalText.Write(text);
        }

        Console.WriteLine();
        _transcript?.Write(text);
        _transcript?.WriteLine();

        foreach (var error in StepText.UnprintedErrors(step, text))
        {
            Console.Error.WriteLine($"[error] {error}");
            _transcript?.WriteLine($"[error] {error}");
        }
    }

    // The status attributes, such as "Score: 5", which a browser player always sees. Only the ones
    // that have changed are shown, unless some have come or gone, and not in the transcript, which
    // is the game's own text.
    private void WriteStatus(HeadlessStep step)
    {
        var before = step.Restarted ? [] : _shownStatus;
        var now = step.VisibleStatus;
        _shownStatus = now;
        if (now.SequenceEqual(before))
        {
            return;
        }

        var lines = now.Count == before.Count ? now.Where((line, i) => line != before[i]) : now;
        if (now.Count > 0)
        {
            TerminalText.WriteLine($"[{string.Join(" | ", lines)}]");
        }
        // Otherwise the last value shown would still look current. A game that hides the pane
        // hasn't changed anything in it.
        else if (step.StatusPaneVisible)
        {
            Console.WriteLine("[Status: none]");
        }
        else
        {
            return;
        }

        Console.WriteLine();
    }

    private void WriteLine(string line)
    {
        TerminalText.WriteLine(line);
        _transcript?.WriteLine(line);
    }

    // Only a terminal is cleared: output going to a file or another program keeps everything. So
    // does a terminal that can't be cleared: outside Windows, .NET clears with the terminal's
    // terminfo entry, and without one Console.Clear quietly does nothing.
    private static bool ClearConsole()
    {
        var term = Environment.GetEnvironmentVariable("TERM");
        if (Console.IsOutputRedirected
            || (!OperatingSystem.IsWindows() && (string.IsNullOrEmpty(term) || term == "dumb")))
        {
            return false;
        }

        try
        {
            Console.Clear();
            return true;
        }
        catch (IOException)
        {
            return false;
        }
    }

    private async Task SaveAsync()
    {
        var suggested = _savePath ?? Path.GetFullPath(Path.GetFileNameWithoutExtension(_game.Name) + _session.SaveExtension);
        Console.Write($"Save as ({Display(suggested)}): ");
        var answer = Console.ReadLine()?.Trim();
        if (answer == null)
        {
            return;
        }

        var path = suggested;
        if (answer.Length > 0)
        {
            path = Path.GetFullPath(Path.GetExtension(answer).Length == 0 ? answer + _session.SaveExtension : answer);
        }

        if (path != _savePath && File.Exists(path))
        {
            Console.Write($"{Display(path)} already exists. Replace it? (yes/no) ");
            if (Console.ReadLine()?.Trim().ToLowerInvariant() is not ("yes" or "y"))
            {
                Console.WriteLine("[Not saved.]");
                Console.WriteLine();
                return;
            }
        }

        try
        {
            await File.WriteAllBytesAsync(path, await _session.SaveAsync());
            _savePath = path;
            // Only a .quest-save says which game it's a save of.
            var command = path.EndsWith(".quest-save", StringComparison.OrdinalIgnoreCase)
                ? $"qv play {Quote(Display(path))}"
                : $"qv play {Quote(Display(_game.FullName))} --load {Quote(Display(path))}";
            Console.WriteLine($"[Saved to {Display(path)}. To carry on from it later: {command}]");
        }
        catch (Exception ex) when (ex is IOException or UnauthorizedAccessException)
        {
            Console.WriteLine($"[Couldn't save the game: {ex.Message}]");
        }

        Console.WriteLine();
    }

    // The transcript's file: the name the player gave it, or else the game's, as a .txt file in the
    // current folder. A name that's been used before adds to that file.
    private string TranscriptPath()
    {
        var name = _session.TranscriptName ?? Path.GetFileNameWithoutExtension(_game.Name);
        name = string.Concat(name.Select(c => Path.GetInvalidFileNameChars().Contains(c) ? '_' : c));
        if (!name.EndsWith(".txt", StringComparison.OrdinalIgnoreCase))
        {
            name += ".txt";
        }

        return Path.GetFullPath(name);
    }

    private void OpenTranscript()
    {
        var path = TranscriptPath();
        try
        {
            var adding = File.Exists(path) && new FileInfo(path).Length > 0;
            _transcript = new StreamWriter(path, append: true) { AutoFlush = true };
            _transcriptPath = path;
            if (adding)
            {
                _transcript.WriteLine();
            }

            _transcript.WriteLine($"{Path.GetFileNameWithoutExtension(_game.Name)}, {DateTime.Now:f}");
            _transcript.WriteLine();
            Console.WriteLine($"[Writing the transcript to {Display(path)}.]");
        }
        catch (Exception ex) when (ex is IOException or UnauthorizedAccessException)
        {
            Console.WriteLine($"[Couldn't write the transcript to {Display(path)}: {ex.Message}]");
        }
    }

    private void CloseTranscript()
    {
        if (_transcript == null)
        {
            return;
        }

        _transcript.Dispose();
        _transcript = null;
        Console.WriteLine($"[The transcript is in {Display(_transcriptPath!)}.]");
        Console.WriteLine();
        _transcriptPath = null;
    }

    // The game a .quest-save was saved from: where it was then, or else beside the save, as when
    // a browser player's save (which only has the game's name) is downloaded next to the game.
    private static FileInfo? FindOriginalGame(FileInfo save, out string error)
    {
        string? original = null;
        try
        {
            using var reader = XmlReader.Create(save.FullName);
            reader.MoveToContent();
            original = reader.GetAttribute("original");
        }
        catch (XmlException)
        {
        }

        error = $"{save.Name} doesn't say which game it's a save of. Give the game too: qv play <game> --load {save.Name}";
        if (string.IsNullOrEmpty(original))
        {
            return null;
        }

        // Saved on Windows and loaded elsewhere, or the other way round.
        var name = original.Split('/', '\\').Last();
        foreach (var candidate in new[] { original, Path.Combine(save.DirectoryName!, name) })
        {
            if (Path.IsPathFullyQualified(candidate) && File.Exists(candidate))
            {
                return new FileInfo(candidate);
            }
        }

        error = $"{save.Name} is a saved game of {name}, which isn't where it was saved or beside the save. " +
                $"Give the game too: qv play <game> --load {save.Name}";
        return null;
    }

    private static string Display(string path)
    {
        var relative = Path.GetRelativePath(Environment.CurrentDirectory, path);
        return relative.StartsWith("..", StringComparison.Ordinal) ? path : relative;
    }

    private static string Quote(string path) => path.Contains(' ') ? $"\"{path}\"" : path;
}
