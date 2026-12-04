using System.Text;
using QuestViva.Common;
using QuestViva.Engine.Scripts;
using Shouldly;

namespace QuestViva.EngineTests;

// A recursive call in an expression reuses that expression's evaluator. The outer call must
// still read its own local variables after the inner call returns (#3218).
[TestClass]
public class RecursiveFunctionTests
{
    private static async Task<GameDriver> LoadAsync()
    {
        const string aslx = """
            <asl version="610">
              <include ref="English.aslx"/>
              <include ref="Core.aslx"/>
              <game name="RecursiveFunctionTest"/>
              <object name="room">
                <inherit name="editor_room" />
                <object name="player">
                  <inherit name="defaultplayer" />
                </object>
              </object>
              <function name="Fact" parameters="n" type="int">
                if (n &lt;= 1) {
                  return (1)
                }
                return (Fact(n - 1) * n)
              </function>
              <function name="Fib" parameters="n" type="int">
                if (n &lt; 2) {
                  return (n)
                }
                return (Fib(n - 1) + Fib(n - 2))
              </function>
              <function name="Path" parameters="s, n" type="string">
                if (n = 0) {
                  return (s)
                }
                return (Path(s + "x", n - 1) + "/" + s)
              </function>
              <!-- Slow(1) suspends on a blocking wait part-way through Add's expression, and the
                   event handler evaluates the same expression before the wait is answered -->
              <function name="Slow" parameters="n" type="int">
                if (n = 1) {
                  request (Wait, "")
                }
                if (n = 100) {
                  x = Ask("Sure?")
                }
                return (n)
              </function>
              <function name="Add" parameters="n" type="int">
                return (Slow(n) + n)
              </function>
              <command name="first">
                <pattern>first</pattern>
                <script>
                  msg ("first: " + Add(1))
                </script>
              </command>
              <function name="SecondEvent" parameters="param">
                msg ("second: " + Add(10))
              </function>
              <function name="AskingEvent" parameters="param">
                msg ("asking: " + Add(100))
              </function>
            </asl>
            """;
        return await GameDriver.LoadAsync(new GameData(Encoding.UTF8.GetBytes(aslx), "recursivefunctiontest.aslx"));
    }

    [TestMethod]
    public async Task Factorial_ReadsLocalAfterRecursiveCall()
    {
        var driver = await LoadAsync();
        var result = await driver.Model.RunProcedureAsync("Fact", new Parameters("n", 4), true);
        result.ShouldBe(24);
    }

    [TestMethod]
    public async Task Fibonacci_TwoRecursiveCallsInOneExpression()
    {
        var driver = await LoadAsync();
        var result = await driver.Model.RunProcedureAsync("Fib", new Parameters("n", 10), true);
        result.ShouldBe(55);
    }

    [TestMethod]
    public async Task StringLocal_ReadAfterRecursiveCall()
    {
        var driver = await LoadAsync();
        var result = await driver.Model.RunProcedureAsync("Path",
            new Parameters(new Dictionary<string, object> { { "s", "a" }, { "n", 2 } }), true);
        result.ShouldBe("axx/ax/a");
    }

    // Evaluations of one expression need not finish in the order they started: the first is
    // still suspended in Slow when the second one runs from start to finish.
    [TestMethod]
    public async Task SuspendedEvaluation_KeepsItsOwnLocalsWhenAnotherRunsMeanwhile()
    {
        var driver = await LoadAsync();
        await driver.SendCommandAsync("first");

        var second = await driver.SendEventAsync("SecondEvent", "");
        second.ShouldContain(line => line == "second: 20");

        var first = await driver.FinishWaitAsync();
        first.ShouldContain(line => line == "first: 2");
    }

    // The case a save-and-restore around each evaluation gets wrong: the second evaluation is
    // still suspended (on an Ask) when the first one resumes and finishes.
    [TestMethod]
    public async Task SuspendedEvaluations_FinishInADifferentOrderFromTheOneTheyStarted()
    {
        var timeout = TimeSpan.FromSeconds(5);
        var driver = await LoadAsync();
        await driver.SendCommandAsync("first").WaitAsync(timeout);

        // A blocking prompt keeps SendEvent suspended until it is answered, so don't await it yet
        var askShown = driver.NextTurnSuspension();
        var asking = driver.Model.SendEvent("AskingEvent", "");
        await askShown.WaitAsync(timeout);

        var first = await driver.FinishWaitAsync().WaitAsync(timeout);
        first.ShouldContain(line => line == "first: 2");

        var answered = await driver.SetQuestionResponseAsync(true).WaitAsync(timeout);
        await asking.WaitAsync(timeout);
        answered.ShouldContain(line => line == "asking: 200");
    }
}
