using System.Text.RegularExpressions;
using QuestViva.Common;
using QuestViva.Engine;
using QuestViva.Engine.Types;

namespace QuestViva.PlayerCore;

// The word a player types for one of a game's built-in commands ("look", "inventory", "wait"), in
// the game's own language, for a player that sends commands without the player typing them (a game
// controller's buttons). A command's pattern is a regular expression such as ^look$|^l$, or
// ^schau$|^schaue$ in a German game; the first alternative that's a plain word is the one to send.
public static partial class CommandWords
{
    [GeneratedRegex(@"^\^([\p{L}\p{N}' -]+)\$$")]
    private static partial Regex LiteralAlternative();

    /// <summary>
    /// The first plain word or phrase the named command's pattern matches, or null when the game
    /// has no such command or its pattern has no plain alternative (a Quest 4 game, or one that
    /// replaced the command with a pattern that needs more than a word).
    /// </summary>
    public static string? Get(IGame? game, string commandName)
    {
        if (game is not WorldModel world
            || !world.Elements.TryGetValue(ElementType.Object, commandName, out var command)
            || command.Type != ObjectType.Command)
        {
            return null;
        }

        var pattern = command.Fields.Get("pattern") switch
        {
            EditorCommandPattern p => p.Pattern,
            string p => p,
            _ => null
        };
        if (string.IsNullOrEmpty(pattern)) return null;

        foreach (var alternative in pattern.Split('|'))
        {
            var match = LiteralAlternative().Match(alternative.Trim());
            if (match.Success) return match.Groups[1].Value;
        }
        return null;
    }
}
