using QuestViva.Common;

namespace QuestViva.PlayerCore;

// How a walkthrough step answers a menu or question, shared by the player's WalkthroughRunner and
// HeadlessWalkthrough so the two read the same walkthrough the same way.
internal static class WalkthroughPrompts
{
    // The option a step picks from a v600+ menu, which the engine draws as numbered links in the
    // transcript (MenuData.Inline). Clicking one sends its number as a command, which is what
    // recording a walkthrough captures, so a step can be the option's number or its text as well
    // as menu:<key>. Null if the step is none of those.
    public static string? InlineMenuKey(MenuData menu, string step)
    {
        step = step.Trim();
        if (int.TryParse(step, out var number))
        {
            return number >= 1 && number <= menu.Options.Count ? menu.Options.Keys.ElementAt(number - 1) : null;
        }

        foreach (var option in menu.Options)
        {
            if (step.Length > 0 && string.Equals(option.Value.Trim(), step, StringComparison.OrdinalIgnoreCase))
            {
                return option.Key;
            }
        }

        return null;
    }

    // The answer a step gives to a v600+ question drawn as Yes/No links: 1 or yes, 2 or no, the
    // numbers being what clicking a link sends. Null if the step is none of those.
    public static bool? InlineQuestionAnswer(string step) => step.Trim().ToLowerInvariant() switch
    {
        "1" or "yes" => true,
        "2" or "no" => false,
        _ => null
    };

    // Whether one of Core's script-block menus - ShowMenu (...) { } or Ask (...) { } - is waiting.
    // Those print their own option links and never call IPlayer.ShowMenu, so the runner only knows
    // about them from the game's state. A menu:<key> step answers one with the ShowMenuResponse
    // event its links send.
    public static Task<bool> IsBlockMenuWaitingAsync(IGameDebug game) =>
        game.AssertAsync("HasScript(game, \"menucallback\")");

    // Whether key is one of the waiting script-block menu's options. A game carrying an older copy
    // of Core's ShowMenu that doesn't keep game.menuoptionskeys can't be checked, so any key goes.
    public static async Task<bool> IsBlockMenuOptionAsync(IGameDebug game, string key)
    {
        if (!await game.AssertAsync("HasAttribute(game, \"menuoptionskeys\")"))
        {
            return true;
        }

        var literal = "\"" + key.Replace("\\", "\\\\").Replace("\"", "\\\"") + "\"";
        return await game.AssertAsync($"ListContains(game.menuoptionskeys, {literal})");
    }
}
