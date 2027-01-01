using System.Xml;
using QuestViva.Engine;
using QuestViva.Legacy;
using QuestViva.PlayerCore;

namespace QuestViva.Cli;

// `qv play`: an interactive terminal player. Unlike serve and mcp, it saves games and keeps
// transcripts, as files in the current folder, and clears the screen when the game does.
internal sealed class PlayCommand
{
    // Loads a save without quitting. The slash is there because a game can have a "restore" command
    // of its own, and is unlikely to have one called this.
    private const string RestoreCommand = "/restore";

    private const string KeyPrompt = "[Press any key to continue]";

    // Waits for a key press are only waited for when there's a player at a terminal to see the text and
    // press one. Otherwise, as when a script pipes commands in, they're skipped.
    private static readonly HeadlessOptions Options = new()
    {
        Saving = true,
        Transcripts = true,
        KeyWaits = !Console.IsInputRedirected && !Console.IsOutputRedirected
    };

    private readonly FileInfo _game;
    private readonly int? _seed;
    private HeadlessSession _session;

    // The last file the game was saved to or loaded from, which the next save offers first.
    private string? _savePath;

    // The game file that the save this was started from names, if any, which needn't be this one's
    // name: --load takes the player's word for it.
    private string? _savedAs;

    // The status pane's lines when they were last shown.
    private IReadOnlyList<string> _shownStatus = [];

    // Whether the game left a blank line before the wait for a key press that's just ended.
    private bool _blankBeforeWait;

    private StreamWriter? _transcript;
    private string? _transcriptPath;

    private PlayCommand(FileInfo game, int? seed, HeadlessSession session, string? savePath)
    {
        _game = game;
        _seed = seed;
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
                options: Options,
                saveData: load == null ? null : await File.ReadAllBytesAsync(load.FullName));
        }
        catch (InvalidOperationException ex)
        {
            await Console.Error.WriteLineAsync(ex.Message);
            return 1;
        }

        var play = new PlayCommand(game, seed, session, load?.FullName);
        if (load != null)
        {
            play._savedAs = OriginalGame(load.FullName);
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

                if (input.Trim().Equals(RestoreCommand, StringComparison.OrdinalIgnoreCase))
                {
                    await RestoreAsync();
                    continue;
                }

                _transcript?.WriteLine("> " + input);
                var step = await _session.SendAsync(input);
                if (step.PendingMenu != null && !step.PendingWait && step.Output.Count == 0)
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
        WriteText(step, input);

        // The rest of the turn comes a step at a time, each after a key press.
        while (step.PendingWait)
        {
            if (!_session.TranscriptOn)
            {
                CloseTranscript();
            }

            WaitForKey();
            step = await _session.FinishWaitAsync();
            WriteText(step, null, afterWait: true);
        }

        WriteStatus(step);

        if (!_session.TranscriptOn)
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

    // The prompt goes once a key is pressed, as the browser player's Continue button does.
    // Anything typed before it appears is dropped, so that it doesn't end a wait the player hasn't seen.
    private static void WaitForKey()
    {
        while (Console.KeyAvailable)
        {
            Console.ReadKey(intercept: true);
        }

        Console.Write(KeyPrompt);
        Console.ReadKey(intercept: true);
        Console.Write($"\r{new string(' ', KeyPrompt.Length)}\r");
    }

    private void WriteText(HeadlessStep step, string? input, bool afterWait = false)
    {
        // A transcript the game turned on in this step starts with this step's output, so it has
        // the game's own "transcript on" message. One it turned off ends before it.
        if (_session.TranscriptOn && TranscriptPath() != _transcriptPath)
        {
            CloseTranscript();
            OpenTranscript();
        }

        Write(step, input, afterWait);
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

    private void Write(HeadlessStep step, string? input, bool afterWait)
    {
        var text = StepText.Format(step, input);
        if (step.Restarted)
        {
            _shownStatus = [];
        }

        // Text either side of a wait is only separated by a blank line if the game printed one.
        var (startsBlank, endsBlank) = StepText.BlankLines(step);
        var blankFirst = afterWait && text.Length > 0 && (_blankBeforeWait || startsBlank);
        _blankBeforeWait = step.PendingWait && (endsBlank || (text.Length == 0 && (_blankBeforeWait || startsBlank)));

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
            if (blankFirst)
            {
                Console.WriteLine();
            }

            TerminalText.Write(text);
        }

        if (blankFirst)
        {
            _transcript?.WriteLine();
        }

        _transcript?.Write(text);
        if (!step.PendingWait)
        {
            Console.WriteLine();
            _transcript?.WriteLine();
        }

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
        var before = _shownStatus;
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
        var suggested = _savePath ?? DefaultSavePath();
        Console.Write($"Save as ({Display(suggested)}): ");
        var answer = Console.ReadLine()?.Trim();
        if (answer == null)
        {
            return;
        }

        var path = answer.Length > 0 ? SavePath(answer) : suggested;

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
            Console.WriteLine($"[To go back to it while you're playing, type {RestoreCommand}.]");
        }
        catch (Exception ex) when (ex is IOException or UnauthorizedAccessException)
        {
            Console.WriteLine($"[Couldn't save the game: {ex.Message}]");
        }

        Console.WriteLine();
    }

    // Starts a new session from a save, and swaps it in only once it has loaded, so that if it can't
    // be, the player carries on where they were.
    private async Task RestoreAsync()
    {
        // The last save, or one with the name that the first save would be offered.
        var suggested = _savePath ?? DefaultSavePath();
        if (!File.Exists(suggested))
        {
            suggested = null;
        }

        Console.Write(suggested == null ? "Restore from: " : $"Restore from ({Display(suggested)}): ");
        var answer = Console.ReadLine()?.Trim();
        if (answer == null)
        {
            return;
        }

        var path = answer.Length == 0 ? suggested : SavePath(answer);
        if (path == null)
        {
            Console.WriteLine("[Not restored.]");
            Console.WriteLine();
            return;
        }

        HeadlessSession session;
        try
        {
            session = await LoadSaveAsync(path);
        }
        // Whatever loading a damaged save throws, the game being played is untouched.
        catch (Exception ex)
        {
            Console.WriteLine($"[Couldn't restore {Display(path)}: {ex.Message}]");
            Console.WriteLine();
            return;
        }

        // The save has its own idea of whether a transcript is being kept, from when it was made.
        if (_transcript != null)
        {
            session.ContinueTranscript(_session.TranscriptName ?? Path.GetFileNameWithoutExtension(_transcriptPath!));
        }

        _session = session;
        _savePath = path;
        _shownStatus = [];
        _transcript?.WriteLine("> " + RestoreCommand);
        WriteLine("Save restored.");
        await AfterStepAsync(session.Opening, null);
    }

    private async Task<HeadlessSession> LoadSaveAsync(string path)
    {
        if (!File.Exists(path))
        {
            throw new FileNotFoundException("there's no such file.");
        }

        // A .quest-save is a whole game, so one of another game would load as that game. A Quest 1–4
        // save doesn't say which game it's from, but another game's is likely to be in a room that
        // this one doesn't have.
        var quest4 = _session.Game is not WorldModel;
        var original = quest4 ? null : OriginalGame(path);
        if (!quest4 && string.IsNullOrEmpty(original))
        {
            throw new InvalidDataException("it isn't a saved game.");
        }

        var session = await HeadlessSession.StartAsync(GameFiles.Load(_game), _seed ?? Random.Shared.Next(),
            options: Options with { ShowLoadedOutput = false },
            saveData: await File.ReadAllBytesAsync(path));
        if (!quest4 && !IsSameGame(session, original!))
        {
            throw new InvalidDataException($"it's a saved game of {FileName(original!)}.");
        }

        if (session.Game is V4Game { IsInRoom: false })
        {
            throw new InvalidDataException("it isn't a saved game of this one.");
        }

        // An error as the game starts ends it, rather than being thrown.
        if (session.Finished)
        {
            throw new InvalidDataException(session.Opening.Errors.FirstOrDefault() ?? "the game in it has ended.");
        }

        return session;
    }

    // Goes by the games' IDs, as a game's file can be renamed, or by its file name if either has none.
    private bool IsSameGame(HeadlessSession saved, string original)
    {
        var id = ((WorldModel) _session.Game).GameID;
        var savedId = ((WorldModel) saved.Game).GameID;
        return string.IsNullOrWhiteSpace(id) || string.IsNullOrWhiteSpace(savedId)
            ? FileName(original).Equals(_game.Name, StringComparison.OrdinalIgnoreCase)
              || (_savedAs != null && FileName(original).Equals(FileName(_savedAs), StringComparison.OrdinalIgnoreCase))
            : id.Trim().Equals(savedId.Trim(), StringComparison.OrdinalIgnoreCase);
    }

    private string DefaultSavePath() =>
        Path.GetFullPath(Path.GetFileNameWithoutExtension(_game.Name) + _session.SaveExtension);

    private string SavePath(string answer) =>
        Path.GetFullPath(Path.GetExtension(answer).Length == 0 ? answer + _session.SaveExtension : answer);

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
        var original = OriginalGame(save.FullName);
        error = $"{save.Name} doesn't say which game it's a save of. Give the game too: qv play <game> --load {save.Name}";
        if (string.IsNullOrEmpty(original))
        {
            return null;
        }

        var name = FileName(original);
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

    // The game file that a .quest-save says it was saved from, or null if it isn't a save.
    private static string? OriginalGame(string savePath)
    {
        try
        {
            // Not by its path, which XmlReader would take as a URI, decoding any % in it.
            using var file = File.OpenRead(savePath);
            using var reader = XmlReader.Create(file);
            reader.MoveToContent();
            return reader.GetAttribute("original");
        }
        catch (XmlException)
        {
            return null;
        }
    }

    // Path.GetFileName only knows this system's separators, and a save can come from another.
    private static string FileName(string path) => path.Split('/', '\\').Last();

    private static string Display(string path)
    {
        var relative = Path.GetRelativePath(Environment.CurrentDirectory, path);
        return relative.StartsWith("..", StringComparison.Ordinal) ? path : relative;
    }

    private static string Quote(string path) => path.Contains(' ') ? $"\"{path}\"" : path;
}
