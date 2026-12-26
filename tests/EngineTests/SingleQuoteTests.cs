using QuestViva.Engine;
using QuestViva.Engine.Functions;
using QuestViva.Engine.Scripts;
using Shouldly;

namespace QuestViva.EngineTests;

// Quest 5 read '/' as a single character, and gave an error for longer text in single quotes.
[TestClass]
public class SingleQuoteTests
{
    private static Task<object?> RunExpression(string expression)
    {
        var worldModel = Helpers.CreateWorldModel();
        return new ExpressionDynamic(expression, new ScriptContext(worldModel)).ExecuteAsync(new Context());
    }

    [TestMethod]
    [DataRow("'/'", "/")]
    [DataRow("5 + '/' + \"20\"", "5/20")]
    [DataRow("'x' = \"x\"", true)]
    [DataRow(@"'\''", "'")]
    public async Task ASingleCharacterIsAllowed(string expression, object expectedResult)
    {
        (await RunExpression(expression)).ShouldBe(expectedResult);
    }

    [TestMethod]
    [DataRow("'hat'", "'hat'")]
    [DataRow("''", "''")]
    [DataRow("\"a\" + 'bowler hat'", "'bowler hat'")]
    [DataRow("LCase('ABC')", "'ABC'")]
    [DataRow("1 = 1 or \"a\" = 'abc'", "'abc'")]
    public async Task LongerTextIsAnError(string expression, string quoted)
    {
        var ex = await Should.ThrowAsync<Exception>(() => RunExpression(expression));
        ex.Message.ShouldContain($"Text must be in double quotes, not single quotes: {quoted}");
    }

    // The text processor's {=...} and {either ...} call Eval too
    [TestMethod]
    [DataRow("Eval(\"LCase('ABC')\")", "Text must be in double quotes, not single quotes: 'ABC'")]
    [DataRow("Eval(\"(1 +\")", "Parenthesis not closed")]
    public async Task AParserErrorInANestedExpressionSaysWhatIsWrong(string expression, string message)
    {
        var ex = await Should.ThrowAsync<Exception>(() => RunExpression(expression));
        ex.Message.ShouldContain(message);
    }

    [TestMethod]
    [DataRow("\"it's\"", "it's")]
    [DataRow("\"<a href='x y'>\"", "<a href='x y'>")]
    public async Task SingleQuotesInsideDoubleQuotesAreJustText(string expression, string expectedResult)
    {
        (await RunExpression(expression)).ShouldBe(expectedResult);
    }
}
