using System.Text;
using QuestViva.Common;
using QuestViva.Engine;
using QuestViva.Engine.Scripts;
using Shouldly;

namespace QuestViva.EngineTests;

// Expressions look names up on System.Math. Quest 5 did that before the game's own names, so
// "e", "pi" and "Max" keep meaning Math's. The names Math has gained since .NET Framework (Tau,
// Clamp, Cbrt...) were free in Quest 5, so a game's own variable, object or function with one of
// those names wins (#3219, #3220).
[TestClass]
public class MathNameShadowingTests
{
    private static async Task<GameDriver> LoadAsync(string extra = "")
    {
        var aslx = $$"""
            <asl version="610">
              <include ref="English.aslx"/>
              <include ref="Core.aslx"/>
              <game name="MathNameShadowingTest"/>
              <object name="room">
                <inherit name="editor_room" />
                <object name="player">
                  <inherit name="defaultplayer" />
                </object>
              </object>
              {{extra}}
              <function name="LocalTau" type="double">
                tau = 5
                return (tau * 2)
              </function>
              <function name="LocalTauUpperCase" type="double">
                TAU = 5
                return (TAU)
              </function>
              <function name="ParameterTau" parameters="tau" type="double">
                return (tau)
              </function>
              <function name="MathTau" type="double">
                return (tau)
              </function>
              <function name="LocalE" type="double">
                e = 5
                return (e)
              </function>
              <function name="LocalPi" type="double">
                pi = 5
                return (pi)
              </function>
              <function name="Clamp" parameters="a, b, c" type="string">
                return ("game Clamp")
              </function>
              <function name="CallClamp" type="string">
                return (Clamp(5, 1, 3))
              </function>
              <function name="Log2" parameters="n" type="string">
                return ("game Log2 " + n)
              </function>
              <function name="CallLog2" type="string">
                return (Log2(8))
              </function>
              <function name="CallCopySign" type="double">
                return (CopySign(3.0, -1.0))
              </function>
              <function name="Max" parameters="a, b" type="string">
                return ("game Max")
              </function>
              <function name="CallMax" type="int">
                return (Max(1, 2))
              </function>
            </asl>
            """;
        return await GameDriver.LoadAsync(new GameData(Encoding.UTF8.GetBytes(aslx), "mathnameshadowingtest.aslx"));
    }

    private static async Task<object?> RunAsync(GameDriver driver, string function, Parameters? parameters = null) =>
        await driver.Model.RunProcedureAsync(function, parameters ?? new Parameters(), true);

    [TestMethod]
    public async Task LocalVariableCalledTau_ReadsTheVariable()
    {
        var driver = await LoadAsync();
        (await RunAsync(driver, "LocalTau")).ShouldBe(10);
        (await RunAsync(driver, "LocalTauUpperCase")).ShouldBe(5);
    }

    [TestMethod]
    public async Task ParameterCalledTau_ReadsTheParameter()
    {
        var driver = await LoadAsync();
        (await RunAsync(driver, "ParameterTau", new Parameters("tau", 7))).ShouldBe(7);
    }

    [TestMethod]
    public async Task Tau_WithNoVariableOrObjectOfThatName_IsStillTheConstant()
    {
        var driver = await LoadAsync();
        (await RunAsync(driver, "MathTau")).ShouldBe(Math.Tau);
    }

    [TestMethod]
    public async Task ObjectCalledTau_ReadsTheObject()
    {
        var driver = await LoadAsync("""
            <object name="tau">
              <alias>tau object</alias>
            </object>
            <function name="ObjectTau" type="string">
              return (tau.alias)
            </function>
            """);
        (await RunAsync(driver, "ObjectTau")).ShouldBe("tau object");
    }

    // Quest 5 read "e" and "pi" as Math.E and Math.PI even with a variable of that name
    [TestMethod]
    public async Task LocalVariableCalledEOrPi_StillReadsTheConstant_AsInQuest5()
    {
        var driver = await LoadAsync();
        (await RunAsync(driver, "LocalE")).ShouldBe(Math.E);
        (await RunAsync(driver, "LocalPi")).ShouldBe(Math.PI);
    }

    [TestMethod]
    public async Task GameFunctionCalledLikeANewMathMethod_IsCalled()
    {
        var driver = await LoadAsync();
        (await RunAsync(driver, "CallClamp")).ShouldBe("game Clamp");
        (await RunAsync(driver, "CallLog2")).ShouldBe("game Log2 8");
    }

    [TestMethod]
    public async Task NewMathMethod_WithNoGameFunctionOfThatName_IsStillCalled()
    {
        var driver = await LoadAsync();
        (await RunAsync(driver, "CallCopySign")).ShouldBe(-3.0);
    }

    // Quest 5 called Math.Max even when the game had a function called Max
    [TestMethod]
    public async Task GameFunctionCalledLikeAQuest5MathMethod_StillCallsMath_AsInQuest5()
    {
        var driver = await LoadAsync();
        (await RunAsync(driver, "CallMax")).ShouldBe(2);
    }
}
