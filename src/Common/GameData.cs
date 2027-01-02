namespace QuestViva.Common;

// A game file's contents, plus whatever it needs from alongside it. The contents are either bytes
// already in hand (WasmPlayer, WasmEditor) or a way to open them, for a game that's on disk and
// too big to want in memory (textadventures.co.uk, through GameQuery). filename needn't exist on
// disk, and is never opened: its extension picks the loader, and it names the game.
//
// adjacentFiles supplies files the game refers to by name but which aren't inside the game
// file itself - the custom libraries an <include ref="..."/> pulls in (see
// WorldModel.GetLibraryStream), or a Quest 4 game's library and resource files. The host keeps
// those as separate assets in its own storage, so it has to hand them over explicitly.
public class GameData
{
    private readonly Func<Stream> _open;
    private readonly IReadOnlyDictionary<string, byte[]>? _adjacentFiles;
    private Stream? _data;

    public GameData(byte[] data, string filename, IReadOnlyDictionary<string, byte[]>? adjacentFiles = null)
        : this(() => new MemoryStream(data), filename, adjacentFiles)
    {
    }

    // open must return a new, seekable stream at the start of the same contents each time. It's
    // called again after loading, whenever a resource is wanted from a .quest package, so it has
    // to keep working for as long as the game is in use. Whoever opens a stream closes it.
    public GameData(Func<Stream> open, string filename, IReadOnlyDictionary<string, byte[]>? adjacentFiles = null)
    {
        _open = open;
        Filename = filename;
        _adjacentFiles = adjacentFiles;
    }

    // Opened when first asked for, so a GameData that's only kept to Reopen holds no file open.
    public Stream Data => _data ??= Open();
    public string GameId => Path.GetFileName(Filename);
    public string Filename { get; }

    // A new stream over the contents, separate from Data, for the caller to close.
    public Stream Open() => _open();

    // Loading a game reads Data to the end and closes it, so loading the same game again, as a
    // restart does, needs a fresh copy.
    public GameData Reopen() => new(_open, Filename, _adjacentFiles);

    public Stream? GetAdjacentFile(string file)
    {
        // A game is never its own adjacent file. Without this, deutsch.aslx including
        // Deutsch.aslx finds itself on a case-insensitive disk instead of the built-in library.
        if (string.Equals(file, GameId, StringComparison.OrdinalIgnoreCase))
        {
            return null;
        }

        return _adjacentFiles != null && _adjacentFiles.TryGetValue(file, out var bytes)
            ? new MemoryStream(bytes)
            : null;
    }
}
