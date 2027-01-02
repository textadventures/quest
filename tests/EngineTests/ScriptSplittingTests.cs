using System.Text;
using QuestViva.Engine;
using Shouldly;

namespace QuestViva.EngineTests;

// ScriptFactory splits a script into its lines and blocks by obscuring the strings in the whole
// script once and walking it by position. It used to obscure whatever was left of the script on
// every step, which made loading long scripts quadratic. These tests check the new way splits and
// obscures exactly as the old one did, against a copy of the old code kept here as a reference.
[TestClass]
public class ScriptSplittingTests
{
    private const string Alphabet = "ab \"\\{}()\n/;";

    [TestMethod]
    public void ObscureStringsMatchesTheOldImplementation()
    {
        var random = new Random(2187);
        for (var i = 0; i < 20000; i++)
        {
            var input = RandomScript(random, random.Next(0, 30));
            Outcome(() => Utility.ObscureStrings(input))
                .ShouldBe(Outcome(() => OldObscureStrings(input)), $"input: {Escape(input)}");
        }
    }

    [TestMethod]
    public void SplittingAScriptMatchesTheOldImplementation()
    {
        var random = new Random(2817);
        for (var i = 0; i < 20000; i++)
        {
            var script = RandomScript(random, random.Next(0, 40));
            Outcome(() => string.Join("|", NewSplit(script)))
                .ShouldBe(Outcome(() => string.Join("|", OldSplit(script))), $"script: {Escape(script)}");
        }
    }

    [TestMethod]
    [DataRow("msg (\"a\")\nmsg (\"b\")", new[] { "msg (\"a\")", "msg (\"b\")" })]
    [DataRow("msg (\"a\nb\")\nx = 1", new[] { "msg (\"a\nb\")", "x = 1" })]
    // After a block, what's left starts with the newline that ended it, so the next line is empty
    // (ScriptFactory skips it).
    [DataRow("if (x) {\n  msg (\"}\")\n}\nx = 1", new[] { "if (x) {\n  msg (\"}\")\n}", "", "x = 1" })]
    [DataRow("if (x) {\n  //if (y) {\n  msg (\"a\")\n}\nx = 1", new[] { "if (x) {\n  //if (y) {\n  msg (\"a\")\n}", "", "x = 1" })]
    [DataRow("msg (\"say \\\"{\\\"\")\nx = 1", new[] { "msg (\"say \\\"{\\\"\")", "x = 1" })]
    [DataRow("if (x) { msg (\"a\") }\ny = 2", new[] { "if (x)  msg (\"a\") ", "", "y = 2" })]
    public void SplitsAScriptIntoItsLines(string script, string[] lines)
    {
        NewSplit(script).ShouldBe(lines);
        OldSplit(script).ShouldBe(lines);
    }

    [TestMethod]
    public void AnUnmatchedQuoteLaterInTheScriptStillFailsOnTheFirstLine()
    {
        var ex = Should.Throw<MismatchingQuotesException>(() => NewSplit("x = 1\nmsg (\"a)"));
        Should.Throw<MismatchingQuotesException>(() => OldSplit("x = 1\nmsg (\"a)")).Message.ShouldBe(ex.Message);
    }

    private static List<string> NewSplit(string script)
    {
        var lines = new List<string>();
        var obscured = Utility.ObscureStrings(script);
        var start = 0;
        while (true)
        {
            lines.Add(Utility.GetScript(script, obscured, start, out var after));
            if (after < 0 || after >= script.Length)
            {
                return lines;
            }

            start = after;
        }
    }

    private static List<string> OldSplit(string script)
    {
        var lines = new List<string>();
        while (true)
        {
            lines.Add(OldGetScript(script, out var after));
            if (string.IsNullOrEmpty(after))
            {
                return lines;
            }

            script = after;
        }
    }

    private static string Outcome(Func<string> run)
    {
        try
        {
            return "ok: " + run();
        }
        catch (Exception ex)
        {
            return $"{ex.GetType().Name}: {ex.Message}";
        }
    }

    private static string RandomScript(Random random, int length)
    {
        var result = new StringBuilder(length);
        for (var i = 0; i < length; i++)
        {
            result.Append(Alphabet[random.Next(Alphabet.Length)]);
        }

        return result.ToString();
    }

    private static string Escape(string text) => text.Replace("\\", "\\\\").Replace("\n", "\\n");

    // The old code, as it was before scripts were obscured once.

    private static string OldGetScript(string script, out string? afterScript)
    {
        afterScript = null;
        var obscuredScript = OldObscureStrings(script);
        var bracePos = obscuredScript.IndexOf('{');
        var crlfPos = obscuredScript.IndexOf('\n');
        var commentPos = obscuredScript.IndexOf("//", StringComparison.Ordinal);
        if (crlfPos == -1)
        {
            return script;
        }

        if (bracePos == -1 || crlfPos < bracePos || (commentPos != -1 && commentPos < bracePos && commentPos < crlfPos))
        {
            afterScript = script[(crlfPos + 1)..];
            return script[..crlfPos];
        }

        var beforeBrace = script[..bracePos];
        var insideBraces = OldGetParameterInt(script, '{', '}', out afterScript)!;
        return insideBraces.Contains('\n')
            ? beforeBrace + "{" + insideBraces + "}"
            : beforeBrace + insideBraces;
    }

    private static string? OldGetParameterInt(string text, char open, char close, out string? afterParameter)
    {
        afterParameter = null;
        var obscuredText = OldObscureStrings(text);
        var start = obscuredText.IndexOf(open);
        if (start == -1)
        {
            return null;
        }

        var finished = false;
        var braceCount = 1;
        var pos = start;
        var skipComments = open == '{';

        while (!finished)
        {
            pos++;
            var curChar = obscuredText[pos];
            if (skipComments && curChar == '/' && pos + 1 < obscuredText.Length && obscuredText[pos + 1] == '/')
            {
                var lineEnd = obscuredText.IndexOf('\n', pos);
                if (lineEnd == -1)
                {
                    pos = obscuredText.Length - 1;
                    break;
                }

                pos = lineEnd;
                curChar = obscuredText[pos];
            }

            if (curChar == open)
            {
                braceCount++;
            }

            if (curChar == close)
            {
                braceCount--;
            }

            if (braceCount == 0 || pos == obscuredText.Length - 1)
            {
                finished = true;
            }
        }

        if (braceCount != 0)
        {
            throw new ScriptParseException("missingBracket", ("bracket", close));
        }

        afterParameter = text[(pos + 1)..];
        return text.Substring(start + 1, pos - start - 1);
    }

    private static string OldObscureStrings(string input)
    {
        var sections = OldSplitQuotes(input);
        var result = new StringBuilder();
        var insideQuote = false;
        for (var i = 0; i < sections.Length; i++)
        {
            result.Append(insideQuote ? new string('-', sections[i].Length) : sections[i]);
            if (i < sections.Length - 1)
            {
                result.Append('"');
            }

            insideQuote = !insideQuote;
        }

        return result.ToString();
    }

    private static string[] OldSplitQuotes(string text)
    {
        var result = new List<string>();
        var processNextCharacter = true;
        var curParam = new StringBuilder();
        var gotCloseQuote = true;

        foreach (var curChar in text)
        {
            var processThisCharacter = processNextCharacter;
            processNextCharacter = true;

            if (processThisCharacter)
            {
                if (curChar == '\\')
                {
                    processNextCharacter = false;
                }
                else if (curChar == '\"')
                {
                    result.Add(curParam.ToString());
                    gotCloseQuote = !gotCloseQuote;
                    curParam.Clear();
                    continue;
                }
            }

            curParam.Append(curChar);
        }

        if (!gotCloseQuote)
        {
            throw new MismatchingQuotesException(text);
        }

        result.Add(curParam.ToString());
        return result.ToArray();
    }
}
