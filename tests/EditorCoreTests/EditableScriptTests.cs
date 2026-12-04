using QuestViva.EditorCore;

namespace QuestViva.EditorCoreTests;

[TestClass]
public class EditableScriptTests : EditorControllerTestBase
{
    private void TestUndoRedo(string initialScript, string initialDisplayString, string transactionDescription,
        Action<IEditableScript> changeValue, string newDisplayString)
    {
        EditableScriptsUpdatedEventArgs? updatedEventArgs = null;

        // Nothing in the undo/redo lists to start with
        Assert.AreEqual(0, UndoList.Count);
        Assert.AreEqual(0, RedoList.Count);

        // Create a new script and apply it to game.somescript
        var newScripts = Controller.CreateNewEditableScripts("game", "somescript", initialScript, true);

        // When the Updated event fires, store the event arguments locally
        newScripts.Updated += delegate(object? sender, EditableScriptsUpdatedEventArgs e) { updatedEventArgs = e; };

        // We should now have one script, and the undo list should have one item
        Assert.AreEqual(1, newScripts.Scripts.Count());
        Assert.AreEqual(1, UndoList.Count);
        Assert.AreEqual(0, RedoList.Count);
        var script = newScripts[0];
        Assert.AreEqual(initialDisplayString, script.DisplayString());

        // Now make a change to the script
        Controller.StartTransaction(transactionDescription);
        changeValue(script);

        // We expect the Updated event to have been triggered
        Assert.IsTrue(updatedEventArgs != null, "Expected Updated event to be triggered");

        // TO DO: Test the updated event args are correct

        Controller.EndTransaction();

        // We now have an additional undo list item
        Assert.AreEqual(2, UndoList.Count);
        Assert.AreEqual(0, RedoList.Count);
        Assert.AreEqual(transactionDescription, UndoList[0]);

        // Display string should be correct
        Assert.AreEqual(newDisplayString, script.DisplayString());

        // Now undo, and check the undo/redo lists are correct
        Controller.Undo();
        Assert.AreEqual(1, UndoList.Count);
        Assert.AreEqual(1, RedoList.Count);
        Assert.AreEqual(transactionDescription, RedoList[0]);

        // The display string should be back to what it was before the change
        Assert.AreEqual(initialDisplayString, script.DisplayString());

        // Now redo, and check the undo/redo lists are correct
        Controller.Redo();
        Assert.AreEqual(2, UndoList.Count);
        Assert.AreEqual(0, RedoList.Count);
        Assert.AreEqual(transactionDescription, UndoList[0]);

        // Display string should be back to the "changed" version
        Assert.AreEqual(newDisplayString, script.DisplayString());
    }

    [TestMethod]
    public void TestSimpleUndoRedo()
    {
        TestUndoRedo(
            "msg (\"hello\")",
            "Print \"hello\"",
            "Change msg script value",
            script => script.SetParameter("0", "\"new value\""),
            "Print \"new value\"");
    }

    [TestMethod]
    public void TestIfExpressionUndoRedo()
    {
        TestUndoRedo(
            "if (someExpression) { msg (\"Then script\") }",
            "If (someExpression) Then (Print \"Then script\")",
            "Change expression",
            script => ((EditableIfScript) script).SetAttribute("expression", "newExpression"),
            "If (newExpression) Then (Print \"Then script\")");
    }

    [TestMethod]
    public void TestIfThenUndoRedo()
    {
        TestUndoRedo(
            "if (someExpression) { msg (\"Then script\") }",
            "If (someExpression) Then (Print \"Then script\")",
            "Change then script",
            script => ((EditableIfScript) script).ThenScript[0].SetParameter("0", "\"new value\""),
            "If (someExpression) Then (Print \"new value\")");
    }

    [TestMethod]
    public void TestIfThenElseIf()
    {
        // Create an "if (...) { } else if (...) { }" script
        var newScripts = Controller.CreateNewEditableScripts("game", "somescript",
            "if (someExpression) { msg (\"Then script\") }", true);
        ((EditableIfScript) newScripts[0]).AddElseIf();
        var newElseIf = ((EditableIfScript) newScripts[0]).ElseIfScripts.First();
        newElseIf.Expression = "elseIfExpression";
        newElseIf.EditableScripts.AddNew("msg (\"test\")", "game");

        // Capture update events
        EditableScriptsUpdatedEventArgs? lastArgs = null;
        newScripts.Updated += (sender, e) => { lastArgs = e; };

        // Check the initial display string is correct
        var initialExpectedDisplayString =
            "If (someExpression) Then (Print \"Then script\"), Else If (elseIfExpression) Then (Print \"test\")";
        Assert.AreEqual(initialExpectedDisplayString, newScripts.DisplayString());

        // Now change the expression
        Controller.StartTransaction("Change elseif expression");
        newElseIf.Expression = "newElseIfExpression";
        Controller.EndTransaction();

        // Check the new display string is correct, and that we received the update event
        var newExpectedDisplayString =
            "If (someExpression) Then (Print \"Then script\"), Else If (newElseIfExpression) Then (Print \"test\")";
        Assert.AreEqual(newExpectedDisplayString, newScripts.DisplayString());
        Assert.AreEqual("newElseIfExpression", lastArgs!.UpdatedScriptEventArgs!.NewValue);

        // Now undo and redo, and check the display strings update correctly
        Controller.Undo();
        Assert.AreEqual(initialExpectedDisplayString, newScripts.DisplayString());
        Controller.Redo();
        Assert.AreEqual(newExpectedDisplayString, newScripts.DisplayString());

        // Now change the script. This automatically creates a transaction.
        newElseIf.EditableScripts.AddNew("msg (\"test2\")", "game");

        // Check the new display string is correct
        var newerExpectedDisplayString =
            "If (someExpression) Then (Print \"Then script\"), Else If (newElseIfExpression) Then (Print \"test\" / Print \"test2\")"
                .Replace(" / ", Environment.NewLine);
        Assert.AreEqual(newerExpectedDisplayString, newScripts.DisplayString());

        // Now undo and redo, and check the display strings update correctly
        Controller.Undo();
        Assert.AreEqual(newExpectedDisplayString, newScripts.DisplayString());
        Controller.Redo();
        Assert.AreEqual(newerExpectedDisplayString, newScripts.DisplayString());
    }

    [TestMethod]
    public void TestSetCodeWithTruncatedScriptThrowsAndLeavesOriginalScriptIntact()
    {
        var newScripts = Controller.CreateNewEditableScripts("game", "somescript", "msg (\"hello\")", true);

        // Simulates a paste that got cut off mid-block - a dangling unclosed brace.
        Assert.ThrowsException<QuestViva.Engine.ScriptParseException>(() => newScripts.Code = "if (x) {\nmsg (\"hi\")");

        // The original script is untouched by the failed parse - not silently replaced with the
        // unparseable text (or an opaque placeholder for it).
        Assert.AreEqual(1, newScripts.Scripts.Count());
        Assert.AreEqual("Print \"hello\"", newScripts[0].DisplayString());
        Assert.AreEqual("msg (\"hello\")", newScripts.Code);

        // The transaction the setter opened must have been closed even though LoadCode threw -
        // otherwise this throws "Starting transaction when previous transaction not finished".
        Controller.StartTransaction("Unrelated later transaction");
        Controller.EndTransaction();
    }

    [TestMethod]
    public void TestSetCodeWithUnrecognisedScriptThrowsAndLeavesOriginalScriptIntact()
    {
        var newScripts = Controller.CreateNewEditableScripts("game", "somescript", "msg (\"hello\")", true);

        // An "else" with no preceding "if" is recognised as invalid but doesn't itself throw -
        // ScriptFactory just logs it and drops the line, so this exercises that path rather than
        // the brace-mismatch one above.
        Assert.ThrowsException<Exception>(() => newScripts.Code = "else { msg (\"orphan\") }");

        Assert.AreEqual(1, newScripts.Scripts.Count());
        Assert.AreEqual("Print \"hello\"", newScripts[0].DisplayString());
    }

    [TestMethod]
    public void TestAddNewAtIndexInsertsInTheMiddleAndUndoes()
    {
        var newScripts = Controller.CreateNewEditableScripts("game", "somescript", "msg (\"one\")", true);
        newScripts.AddNew("msg (\"three\")", "game");

        newScripts.AddNew("msg (\"two\")", "game", 1);

        Assert.AreEqual("msg (\"one\")\nmsg (\"two\")\nmsg (\"three\")", newScripts.Code);
        Assert.AreEqual(3, newScripts.Count);
        Assert.AreEqual("Print \"two\"", newScripts[1].DisplayString());

        Controller.Undo();
        Assert.AreEqual("msg (\"one\")\nmsg (\"three\")", newScripts.Code);
        Assert.AreEqual(2, newScripts.Count);
    }

    [TestMethod]
    public void TestAddNewWithIndexPastTheEndAppends()
    {
        var newScripts = Controller.CreateNewEditableScripts("game", "somescript", "msg (\"one\")", true);

        newScripts.AddNew("msg (\"two\")", "game", 5);

        Assert.AreEqual("msg (\"one\")\nmsg (\"two\")", newScripts.Code);
    }

    [TestMethod]
    public void TestCopyTakesASnapshotThatLaterEditsDontChange()
    {
        var source = Controller.CreateNewEditableScripts("game", "somescript", "msg (\"copied\")", true);
        source.Copy([0]);

        // Change the copied script in place after copying it.
        Controller.StartTransaction("Edit copied script");
        source[0].SetParameter("0", "\"changed\"");
        Controller.EndTransaction();

        var target = Controller.CreateNewEditableScripts("game", "otherscript", "msg (\"target\")", true);
        target.Paste(1, true);

        Assert.AreEqual("msg (\"target\")\nmsg (\"copied\")", target.Code);
    }

    [TestMethod]
    [Timeout(10000)]
    public void TestDisplayStringWithPlaceholderTextInAnEarlierParameter()
    {
        // The text put in for #0 contains "#0", and must not be read as another placeholder (#3242)
        var newScripts = Controller.CreateNewEditableScripts("game", "somescript",
            "DisplayHttpLink (\"Go #0\", \"a.com\", true)", true);

        Assert.AreEqual("Display link '\"Go #0\"' to http(s)://\"a.com\"", newScripts[0].DisplayString());
    }

    [TestMethod]
    public void TestDisplayStringKeepsDollarSignsInParameters()
    {
        // "$1" and "$&" are not substitutions in the text put in for a placeholder (#3243)
        var newScripts = Controller.CreateNewEditableScripts("game", "somescript",
            "msg (\"Costs $1 or $&\")", true);

        Assert.AreEqual("Print \"Costs $1 or $&\"", newScripts[0].DisplayString());
    }
}
