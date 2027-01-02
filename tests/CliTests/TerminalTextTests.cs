using QuestViva.Cli;

namespace QuestViva.CliTests;

[TestClass]
public class TerminalTextTests
{
    [TestMethod]
    [DataRow("You are standing in a field.", "You are standing in\na field.", DisplayName = "Breaks between words")]
    [DataRow("exactly twenty chars", "exactly twenty chars", DisplayName = "A line that fits is kept")]
    [DataRow("One.\n\nTwo.\n", "One.\n\nTwo.\n", DisplayName = "The game's own line breaks are kept")]
    [DataRow("  - an indented line that wraps", "  - an indented\nline that wraps", DisplayName = "Indentation is kept")]
    [DataRow("a  b  and more words  here", "a  b  and more\nwords  here", DisplayName = "Spaces inside a line are kept")]
    [DataRow("Two words here now,   then more", "Two words here now,\nthen more", DisplayName = "Spaces at a break are dropped")]
    [DataRow("See https://questviva.com/howto/ for more words", "See\nhttps://questviva.com/howto/ for more\nwords",
        DisplayName = "A word longer than a line is whole, and what follows it fits")]
    [DataRow("one two three four\u00a0five", "one two three\nfour\u00a0five", DisplayName = "A non-breaking space doesn't break")]
    [DataRow("日本語 日本語 日本語 日本語", "日本語 日本語\n日本語 日本語", DisplayName = "Wide characters take two columns")]
    [DataRow("cafe\u0301 cafe\u0301 cafe\u0301 cafe\u0301", "cafe\u0301 cafe\u0301 cafe\u0301 cafe\u0301",
        DisplayName = "Combining accents take none")]
    public void WrapsToTwentyColumns(string text, string expected) =>
        Assert.AreEqual(expected, TerminalText.Wrap(text, 20));

    // As a menu's caption can be, when a game's script gives it one that isn't set.
    [TestMethod]
    public void NullTextIsKept() => Assert.IsNull(TerminalText.Wrap(null, 20));

    [TestMethod]
    public void DoesNotWrapWithoutAWidth()
    {
        const string text = "You are standing in an open field west of a white house.";
        Assert.AreEqual(text, TerminalText.Wrap(text, 0));
    }
}
