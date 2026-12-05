using System.IO.Compression;
using QuestViva.Common;

namespace QuestViva.Engine.GameLoader;

internal static class PackageReader
{
    // Reads everything out of the package up front, then closes the archive, and gameData.Data
    // with it (see GameData.Reopen): game.aslx and every resource are copied into memory, so
    // nothing returned here keeps the archive open.
    public static Task<ReadResult> LoadPackage(GameData gameData)
    {
        using var zip = new ZipArchive(gameData.Data, ZipArchiveMode.Read);

        var gameFile = zip.GetEntry("game.aslx");

        if (gameFile == null)
        {
            throw new InvalidDataException("Invalid game file");
        }

        return Task.FromResult(new ReadResult(zip, gameFile));
    }

    public class ReadResult
    {
        private readonly Dictionary<string, byte[]> _files = new(StringComparer.OrdinalIgnoreCase);

        public readonly Stream GameFile;

        public ReadResult(ZipArchive zip, ZipArchiveEntry gameFile)
        {
            byte[]? gameFileBytes = null;

            foreach (var entry in zip.Entries)
            {
                var entryName = entry.FullName;
                // Bibliographic sidecar for Babel / IF Archive — not a game resource.
                if (string.Equals(entryName, "metadata.iFiction", StringComparison.OrdinalIgnoreCase))
                {
                    continue;
                }

                var bytes = ReadEntry(entry);
                if (entry == gameFile)
                {
                    gameFileBytes = bytes;
                }

                _files.TryAdd(entryName, bytes);
            }

            GameFile = new MemoryStream(gameFileBytes ?? ReadEntry(gameFile), writable: false);
        }

        private static byte[] ReadEntry(ZipArchiveEntry entry)
        {
            using var entryStream = entry.Open();
            using var memoryStream = new MemoryStream();
            entryStream.CopyTo(memoryStream);
            return memoryStream.ToArray();
        }

        public Stream? GetFile(string filename)
        {
            return _files.TryGetValue(filename, out var bytes) ? new MemoryStream(bytes) : null;
        }

        public IEnumerable<string> GetFileNames()
        {
            return _files.Keys;
        }
    }
}
