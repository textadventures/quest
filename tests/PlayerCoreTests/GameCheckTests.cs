using QuestViva.Common;
using QuestViva.Engine;
using QuestViva.PlayerCore;

namespace QuestViva.PlayerCoreTests;

[TestClass]
public class GameCheckTests
{
    private static Task<GameCheckResult> CheckAsync(string filename) =>
        GameCheck.CheckAsync(new GameData(File.ReadAllBytes(filename), filename,
            new Dictionary<string, byte[]> { ["checklib.aslx"] = File.ReadAllBytes("checklib.aslx") }));

    private static async Task<IReadOnlyList<CheckProblem>> ProblemsAsync()
    {
        var result = await CheckAsync("check.aslx");
        Assert.IsTrue(result.Loaded);
        return result.Problems;
    }

    private static CheckProblem Single(IReadOnlyList<CheckProblem> problems, string messagePart) =>
        problems.Single(p => p.Message.Contains(messagePart));

    [TestMethod]
    public async Task AWorkingGameHasNoProblems()
    {
        var result = await CheckAsync("headless.aslx");
        Assert.IsTrue(result.Loaded);
        Assert.IsEmpty(result.Problems);
    }

    [TestMethod]
    public async Task UnknownCommandsAreFoundInEveryBlock()
    {
        var problems = await ProblemsAsync();
        var prnt = Single(problems, "'Prnt'");
        Assert.AreEqual("game", prnt.Kind);
        Assert.AreEqual("start", prnt.Attribute);
        Assert.IsNull(prnt.Filename);
        Single(problems, "'msgg'");
    }

    [TestMethod]
    public async Task UnknownFunctionInAnExpression()
    {
        var problem = Single(await ProblemsAsync(), "Unknown function 'NoSuchFunction'");
        Assert.AreEqual("object", problem.Kind);
        Assert.AreEqual("room", problem.Element);
        Assert.AreEqual("description", problem.Attribute);
    }

    // The parser turns each of these into a call to one of the evaluator's own functions.
    [TestMethod]
    [DataRow("~5")]
    [DataRow("AllObjects()[0]")]
    [DataRow("AllObjects().Count")]
    [DataRow("\"abc\".StartsWith(\"a\")")]
    public async Task OperatorsTheEvaluatorHandlesAreNotUnknownFunctions(string expression)
    {
        var game = $"""
            <asl version="600">
              <include ref="English.aslx" />
              <include ref="Core.aslx" />
              <game name="operators">
                <start type="script">msg ({expression})</start>
              </game>
              <object name="room">
                <object name="player">
                  <inherit name="defaultplayer" />
                </object>
              </object>
            </asl>
            """;
        var result = await GameCheck.CheckAsync(new GameData(System.Text.Encoding.UTF8.GetBytes(game),
            "operators.aslx", new Dictionary<string, byte[]>()));
        Assert.IsTrue(result.Loaded);
        Assert.IsEmpty(result.Problems);
    }

    [TestMethod]
    public async Task TooManyArguments()
    {
        var problems = (await ProblemsAsync()).Where(p => p.Message.Contains("'TwoParams' takes 2 parameters")).ToList();
        // Once as a statement in start, once in an expression in description; too few in an
        // expression is fine.
        Assert.HasCount(2, problems);
        Assert.IsTrue(problems.All(p => p.Message.Contains("given 3")));
    }

    [TestMethod]
    public async Task UnparseableAndEmptyExpressions()
    {
        var problems = await ProblemsAsync();
        Single(problems, "Can't parse the expression '(1 +'");
        Single(problems, "An expression is empty");
    }

    [TestMethod]
    public async Task TextInSingleQuotesAndNamesWithSpaces()
    {
        const string game = """
            <asl version="620">
              <include ref="English.aslx" />
              <include ref="Core.aslx" />
              <game name="Test">
                <start type="script">
                  msg ('bowler hat')
                  msg (1 + '/' + 2)
                  msg (NoSuchFunction (big box))
                </start>
              </game>
              <object name="room">
                <object name="player">
                  <inherit name="defaultplayer" />
                </object>
              </object>
            </asl>
            """;
        var result = await GameCheck.CheckAsync(new GameData(System.Text.Encoding.UTF8.GetBytes(game), "quotes.aslx"));
        Assert.IsTrue(result.Loaded);
        Assert.HasCount(2, result.Problems);
        Single(result.Problems, "Can't parse the expression ''bowler hat'': Text must be in double quotes, not single quotes: 'bowler hat'");
        // Names and text with spaces are shown as the author wrote them
        Single(result.Problems, "Unknown function 'NoSuchFunction' in 'NoSuchFunction (big box)'");
    }

    [TestMethod]
    public async Task SeveralCaseValuesAndUnknownObjectsAreNotReported()
    {
        var problems = await ProblemsAsync();
        Assert.IsFalse(problems.Any(p => p.Message.Contains("7, 8, 9")));
        Assert.IsFalse(problems.Any(p => p.Message.Contains("nosuchobject")));
    }

    [TestMethod]
    public async Task DuplicateElementNames()
    {
        var problem = Single(await ProblemsAsync(), "more than one element called 'lamp'");
        Assert.AreEqual("lamp", problem.Element);
    }

    [TestMethod]
    public async Task AnIncludedLibraryIsCheckedAndNamed()
    {
        var problem = Single(await ProblemsAsync(), "'AlsoNoSuchFunction'");
        Assert.AreEqual("checklib.aslx", problem.Filename);
        Assert.AreEqual("function", problem.Kind);
        Assert.AreEqual("LibraryFunction", problem.Element);
    }

    [TestMethod]
    public async Task AVerbRepeatingABuiltInOneIsFound()
    {
        var problem = Single(await ProblemsAsync(), "runs the attribute 'buy'");
        Assert.AreEqual("command", problem.Kind);
        Assert.AreEqual("property", problem.Attribute);
        StringAssert.Contains(problem.Message, "This verb (buy) runs");
        Assert.AreEqual("verbSharesBuiltInAttributeWithPattern", problem.Text!.Code);
        Assert.AreEqual("buy", problem.Text.Args["pattern"]);
        StringAssert.Contains(problem.Message, "built-in verb 'buy' in CoreCommands.aslx");
    }

    [TestMethod]
    public async Task TwoGameVerbsWithOneAttributeAreReportedOnce()
    {
        var problem = Single(await ProblemsAsync(), "runs the attribute 'shine'");
        Assert.AreEqual("buff", problem.Element);
        StringAssert.Contains(problem.Message, "the verb 'polish'");
    }

    [TestMethod]
    public async Task AFunctionReturningAValueNamedAfterAnEngineFunction()
    {
        // The engine's names match whatever the case, as the expression evaluator's do.
        var problem = Single(await ProblemsAsync(), "'capfirst' is also the name of a function built into the engine");
        Assert.AreEqual("function", problem.Kind);
        Assert.AreEqual("capfirst", problem.Element);
        Assert.IsNull(problem.Filename);
    }

    [TestMethod]
    public async Task AFunctionWithNoReturnTypeNamedAfterAnEngineFunctionIsFine()
    {
        // A statement calls the game's function, so one that returns nothing still runs.
        Assert.IsFalse((await ProblemsAsync()).Any(p => p.Element == "ToString"));
    }

    [TestMethod]
    public async Task AFunctionNamedAfterAMathMethodQuest5DidntHaveIsCalled()
    {
        // An expression calls the game's Clamp rather than Math.Clamp (#3220), so it isn't hidden,
        // and its parameters are checked. CopySign, which the game doesn't define, is still Math's.
        var problems = await ProblemsAsync();
        Assert.IsFalse(problems.Any(p => p.Element == "Clamp"));
        Single(problems, "'Clamp' takes 1 parameter");
        Assert.IsFalse(problems.Any(p => p.Message.Contains("CopySign")));
    }

    [TestMethod]
    public async Task NoCoreFunctionIsHiddenByAnEngineFunction()
    {
        // A published game has Core inlined, where it's checked like the game's own functions, so a
        // Core function that returned a value under an engine function's name would be reported in
        // every published game.
        var world = new WorldModel(new GameData(File.ReadAllBytes("headless.aslx"), "headless.aslx"), null);
        Assert.IsTrue(await world.InitialiseEdit());
        var hidden = world.Elements.GetElements(ElementType.Function)
            .Where(GameChecker.IsHiddenByEngineFunction)
            .Select(f => f.Name);
        Assert.IsEmpty(hidden);
    }

    [TestMethod]
    public async Task BuiltInLibrariesAreNotChecked()
    {
        Assert.IsTrue((await ProblemsAsync()).All(p => p.Filename is null or "checklib.aslx"));
    }

    [TestMethod]
    public async Task ExactlyTheExpectedProblems()
    {
        Assert.HasCount(14, await ProblemsAsync());
    }

    [TestMethod]
    public async Task EveryProblemCanBeTranslated()
    {
        // The Editor translates each problem from its Text, so every one needs it, saying what
        // Message says in English.
        foreach (var problem in await ProblemsAsync())
        {
            Assert.IsNotNull(problem.Text, problem.Message);
            Assert.AreEqual(problem.Message, problem.Text.ToEnglish());
        }
    }

    [TestMethod]
    public async Task AScriptThatCantBeCreatedSaysWhy()
    {
        var problem = Single(await ProblemsAsync(), "'for' script should have 3 or 4 parameters");
        StringAssert.StartsWith(problem.Message, "Error adding script 'for (i, 1)");
        Assert.AreEqual("scriptError", problem.Text!.Code);
        Assert.AreEqual("forParameterCount", problem.Text.Reason!.Code);
        Assert.AreEqual("i, 1", problem.Text.Reason.Args["parameters"]);
    }

    [TestMethod]
    public async Task ArgumentCountsArePlural()
    {
        var problem = (await ProblemsAsync()).First(p => p.Text?.Code == "callArgumentCount");
        Assert.AreEqual("2", problem.Text!.Args["count"]);
        Assert.AreEqual("'TwoParams' takes 2 parameters, but is given 3", problem.Message);
    }

    [TestMethod]
    public async Task DuplicateNamesSayEachKind()
    {
        var problem = Single(await ProblemsAsync(), "more than one element called 'lamp'");
        Assert.AreEqual("object", problem.Text!.Args["kind"]);
        Assert.AreEqual("object", problem.Text.Args["replacementKind"]);
        StringAssert.EndsWith(problem.Message, "this object is replaced by the object defined after it.");
    }

    [TestMethod]
    public async Task LoaderErrorsMeanScriptsArentChecked()
    {
        var result = await CheckAsync("checkbadtype.aslx");
        Assert.IsFalse(result.Loaded);
        StringAssert.Contains(result.Problems.Single().Message, "nosuchtype");
    }

    [TestMethod]
    public async Task Quest4GamesAreNotSupported()
    {
        await Assert.ThrowsAsync<NotSupportedException>(() => CheckAsync("quest4.asl"));
    }
}
