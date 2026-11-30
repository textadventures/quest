namespace QuestViva.Common;

// A game file's contents, plus whatever it needs from alongside it. Everything that loads a
// game (WasmPlayer, WasmEditor, GameQuery) already has the bytes in hand, so nothing here
// touches the filesystem. filename needn't exist on disk: its extension picks the loader, and
// it names the game.
//
// adjacentFiles supplies files the game refers to by name but which aren't inside the game
// file itself - the custom libraries an <include ref="..."/> pulls in (see
// WorldModel.GetLibraryStream), or a Quest 4 game's library and resource files. The host keeps
// those as separate assets in its own storage, so it has to hand them over explicitly.
public class GameData(byte[] data, string filename, IReadOnlyDictionary<string, byte[]>? adjacentFiles = null)
{
    public Stream Data { get; } = new MemoryStream(data);
    public string GameId => Path.GetFileName(filename);
    public string Filename => filename;

    // Loading a game reads Data to the end and closes it, so loading the same game again, as a
    // restart does, needs a fresh copy.
    public GameData Reopen() => new(data, filename, adjacentFiles);

    public Stream? GetAdjacentFile(string file)
    {
        // A game is never its own adjacent file. Without this, deutsch.aslx including
        // Deutsch.aslx finds itself on a case-insensitive disk instead of the built-in library.
        if (string.Equals(file, GameId, StringComparison.OrdinalIgnoreCase))
        {
            return null;
        }

        return adjacentFiles != null && adjacentFiles.TryGetValue(file, out var bytes)
            ? new MemoryStream(bytes)
            : null;
    }
}
