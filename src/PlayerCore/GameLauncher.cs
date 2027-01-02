using QuestViva.Common;
using QuestViva.Engine;
using QuestViva.Legacy;

namespace QuestViva.PlayerCore;

public class GameLauncher(WorldModelFactory worldModelFactory)
{
    // Quest 1–4 files go to V4Game, and everything else is taken to be ASLX: a game saved by a chat
    // app as "game.aslx.xml" still plays, and a file that isn't a game gets the loader's own error
    // rather than none (#3387). qv (GameFunctions, GameCheck, HeadlessSession) asks IsQuest4File
    // too, so the player and qv can't disagree on which engine plays a file.
    private static readonly string[] Quest4Extensions = [".asl", ".cas", ".qsg"];

    public static bool IsQuest4File(string filename) =>
        Quest4Extensions.Contains(Path.GetExtension(filename).ToLowerInvariant());

    public IGame GetGame(GameData gameData, Stream? saveData)
    {
        var extension = Path.GetExtension(gameData.Filename).ToLowerInvariant();
        if (extension == ".zip")
        {
            throw new NotSupportedException(
                "Zipped games can't be played. Unzip the file and open the game file inside it.");
        }

        return IsQuest4File(gameData.Filename)
            ? new V4Game(gameData, saveData)
            : worldModelFactory.Create(gameData, saveData);
    }
}
