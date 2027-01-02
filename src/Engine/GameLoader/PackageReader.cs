using System.IO.Compression;
using QuestViva.Common;

namespace QuestViva.Engine.GameLoader;

internal static class PackageReader
{
    // Copies game.aslx into memory and lists the other files, then closes the archive, and
    // gameData.Data with it (see GameData.Reopen). GetFile opens the package again for each file
    // it reads, so nothing returned here keeps the archive open or the resources in memory.
    //
    // Every resource is still read through once here, without keeping it, so that a damaged
    // package fails to load rather than failing later, when the resource is used.
    public static Task<ReadResult> LoadPackage(GameData gameData)
    {
        // ZipArchive doesn't close the stream if it turns out not to be a zip.
        using var data = gameData.Data;
        using var zip = new ZipArchive(data, ZipArchiveMode.Read);

        var gameFile = zip.GetEntry("game.aslx");

        if (gameFile == null)
        {
            throw new InvalidDataException("Invalid game file");
        }

        return Task.FromResult(new ReadResult(gameData, zip, gameFile));
    }

    public class ReadResult
    {
        // Where each file is in the archive, as two entries can have the same name, and its real
        // size: ZipArchiveEntry.Length is only what the package claims.
        private readonly Dictionary<string, (int Index, string EntryName, int Length)> _files =
            new(StringComparer.OrdinalIgnoreCase);

        private readonly GameData _gameData;

        public readonly Stream GameFile;

        public ReadResult(GameData gameData, ZipArchive zip, ZipArchiveEntry gameFile)
        {
            _gameData = gameData;

            var gameFileStream = new MemoryStream();
            using (var entryStream = gameFile.Open())
            {
                entryStream.CopyTo(gameFileStream);
            }

            gameFileStream.Position = 0;
            GameFile = gameFileStream;

            var buffer = new byte[81920];
            for (var index = 0; index < zip.Entries.Count; index++)
            {
                var entry = zip.Entries[index];
                // Bibliographic sidecar for Babel / IF Archive — not a game resource.
                if (string.Equals(entry.FullName, "metadata.iFiction", StringComparison.OrdinalIgnoreCase))
                {
                    continue;
                }

                var length = entry == gameFile ? (int) gameFileStream.Length : MeasureEntry(entry, buffer);
                _files.TryAdd(entry.FullName, (index, entry.FullName, length));
            }
        }

        private static int MeasureEntry(ZipArchiveEntry entry, byte[] buffer)
        {
            using var entryStream = entry.Open();
            long length = 0;
            int read;
            while ((read = entryStream.Read(buffer)) > 0)
            {
                length += read;
                if (length > Array.MaxLength)
                {
                    throw new InvalidDataException($"'{entry.FullName}' is too big");
                }
            }

            return (int) length;
        }

        // Returns a copy in memory, as callers may seek in it or ask for its length, which an
        // entry's own stream doesn't support.
        public Stream? GetFile(string filename)
        {
            if (!_files.TryGetValue(filename, out var file))
            {
                return null;
            }

            using var data = _gameData.Open();
            using var zip = new ZipArchive(data, ZipArchiveMode.Read);

            if (file.Index >= zip.Entries.Count || zip.Entries[file.Index].FullName != file.EntryName)
            {
                throw new InvalidDataException("The game file has changed since it was loaded");
            }

            var bytes = new byte[file.Length];
            using var entryStream = zip.Entries[file.Index].Open();
            entryStream.ReadExactly(bytes);
            return new MemoryStream(bytes);
        }

        public IEnumerable<string> GetFileNames()
        {
            return _files.Keys;
        }
    }
}
