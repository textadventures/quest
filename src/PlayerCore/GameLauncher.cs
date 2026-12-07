using QuestViva.Common;
using QuestViva.Engine;
using QuestViva.Legacy;

namespace QuestViva.PlayerCore;

public class GameLauncher(WorldModelFactory worldModelFactory)
{
    // Quest 1–4 files go to V4Game, and everything else is taken to be ASLX, as qv does
    // (GameFunctions, GameCheck): a game saved by a chat app as "game.aslx.xml" still plays, and
    // a file that isn't a game gets the loader's own error rather than none (#3387).
    private static readonly string[] Quest4Extensions = [".asl", ".cas", ".qsg"];

    public IGame GetGame(GameData gameData, Stream? saveData)
    {
        var extension = Path.GetExtension(gameData.Filename).ToLowerInvariant();
        if (extension == ".zip")
        {
            throw new NotSupportedException(
                "Zipped games can't be played. Unzip the file and open the game file inside it.");
        }

        return Quest4Extensions.Contains(extension)
            ? new V4Game(gameData, saveData)
            : worldModelFactory.Create(gameData, saveData);
    }
}
