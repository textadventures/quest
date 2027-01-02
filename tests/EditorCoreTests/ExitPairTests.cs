using System.Text;
using QuestViva.Common;
using QuestViva.EditorCore;

namespace QuestViva.EditorCoreTests;

// An exit and its return exit (ExitPairs): finding the exit back, and keeping the pair's map
// length and offsets in step when one of them changes, so the editor's map can draw them in one
// place (issue #2917).
[TestClass]
public class ExitPairTests
{
    private const string Game = """
        <asl version="610">
          <include ref="English.aslx"/>
          <include ref="Core.aslx"/>
          <game name="ExitPairs" />
          <object name="hall">
            <inherit name="editor_room" />
            <object name="player"><inherit name="editor_object" /><inherit name="editor_player" /></object>
            <exit name="hall_south" alias="south" to="kitchen"><inherit name="southdirection" /></exit>
            <exit name="hall_east" alias="east" to="study"><inherit name="eastdirection" /></exit>
            <exit name="hall_west" alias="west" to="garden"><inherit name="westdirection" /></exit>
            <exit name="hall_up" alias="up" to="attic"><inherit name="updirection" /></exit>
          </object>
          <object name="kitchen">
            <inherit name="editor_room" />
            <exit name="kitchen_north" alias="north" to="hall"><inherit name="northdirection" /></exit>
          </object>
          <object name="study">
            <inherit name="editor_room" />
            <!-- Made a different length on purpose -->
            <exit name="study_west" alias="west" to="hall"><inherit name="westdirection" /><attr name="grid_length" type="int">2</attr></exit>
          </object>
          <object name="garden">
            <inherit name="editor_room" />
            <!-- Only something to look at, so not a way back -->
            <exit name="garden_east" alias="east" to="hall"><inherit name="eastdirection" /><lookonly /></exit>
          </object>
          <object name="attic">
            <inherit name="editor_room" />
            <exit name="attic_down" alias="down" to="hall"><inherit name="downdirection" /></exit>
          </object>
        </asl>
        """;

    private EditorController _controller = null!;

    [TestInitialize]
    public async Task Init()
    {
        _controller = new EditorController();
        // The tree's events, which adding and removing elements raise
        _controller.ClearTree += (_, _) => { };
        _controller.BeginTreeUpdate += (_, _) => { };
        _controller.EndTreeUpdate += (_, _) => { };
        _controller.AddedNode += (_, _) => { };
        _controller.RemovedNode += (_, _) => { };
        _controller.RetitledNode += (_, _) => { };
        Assert.IsTrue(await _controller.Initialise(new GameData(Encoding.UTF8.GetBytes(Game), "exitpairs.aslx")));
        // As the editor's host does once a game is loaded, which adding a room relies on
        _controller.UpdateTree();
    }

    [TestCleanup]
    public void Cleanup() => _controller.Dispose();

    private void Set(string exit, string attribute, int value)
    {
        var data = _controller.GetEditorData(exit)!;
        var old = data.GetAttribute(attribute);
        _controller.StartTransaction($"Set {attribute}");
        data.SetAttribute(attribute, value);
        _controller.KeepReturnExitInStep(exit, attribute, old);
        _controller.EndTransaction();
    }

    private object? Get(string exit, string attribute) => _controller.GetEditorData(exit)!.GetAttribute(attribute);

    [TestMethod]
    public void GetReturnExit_FindsTheExitBackTheOppositeWay()
    {
        Assert.AreEqual("kitchen_north", _controller.GetReturnExit("hall_south"));
        Assert.AreEqual("hall_south", _controller.GetReturnExit("kitchen_north"));
        Assert.AreEqual("attic_down", _controller.GetReturnExit("hall_up"));
    }

    [TestMethod]
    public void GetReturnExit_IgnoresAnExitYouCanOnlyLookThrough()
    {
        Assert.IsNull(_controller.GetReturnExit("hall_west"));
        Assert.IsNull(_controller.GetReturnExit("garden_east"));
    }

    [TestMethod]
    public void ChangingTheLength_ChangesTheReturnExitToo_AndOneUndoTakesBackBoth()
    {
        Set("hall_south", "grid_length", 3);

        Assert.AreEqual(3, Get("hall_south", "grid_length"));
        Assert.AreEqual(3, Get("kitchen_north", "grid_length"));

        _controller.Undo();
        Assert.AreEqual(1, Get("hall_south", "grid_length"));
        Assert.AreEqual(1, Get("kitchen_north", "grid_length"));
    }

    [TestMethod]
    public void ChangingTheOffset_GivesTheReturnExitTheOpposite()
    {
        Set("hall_south", "grid_offset_x", 1);

        Assert.AreEqual(-1, Get("kitchen_north", "grid_offset_x"));
    }

    [TestMethod]
    public void APairMadeDifferentOnPurpose_IsLeftAlone()
    {
        Set("hall_east", "grid_length", 3);

        Assert.AreEqual(2, Get("study_west", "grid_length"));
    }

    [TestMethod]
    public void OtherAttributes_DontTouchTheReturnExit()
    {
        var data = _controller.GetEditorData("hall_south")!;
        var old = data.GetAttribute("lockmessage");
        _controller.StartTransaction("Set lockmessage");
        data.SetAttribute("lockmessage", "It's stuck.");
        Assert.IsNull(_controller.KeepReturnExitInStep("hall_south", "lockmessage", old));
        _controller.EndTransaction();
    }

    [TestMethod]
    public void MatchReturnExit_CopiesTheLengthAndOpposesTheOffsets_AsOneUndo()
    {
        // study_west is 2 long; make hall_east match it, and give it an offset to oppose
        var study = _controller.GetEditorData("study_west")!;
        _controller.StartTransaction("Offset");
        study.SetAttribute("grid_offset_y", 1);
        _controller.EndTransaction();

        Assert.IsTrue(_controller.MatchReturnExit("hall_east"));
        Assert.AreEqual(2, Get("hall_east", "grid_length"));
        Assert.AreEqual(-1, Get("hall_east", "grid_offset_y"));

        _controller.Undo();
        Assert.AreEqual(1, Get("hall_east", "grid_length"));
        Assert.AreEqual(0, Get("hall_east", "grid_offset_y"));
    }

    [TestMethod]
    public void MatchReturnExit_WithNoReturnExit_DoesNothing()
    {
        Assert.IsFalse(_controller.MatchReturnExit("hall_west"));
    }

    [TestMethod]
    public async Task CreateRoomWithExit_MakesTheRoomBesideThisOne_WithTheExitAndTheWayBack_AsOneUndo()
    {
        var exit = _controller.CreateRoomWithExit("kitchen", "pantry", "east", "eastdirection", "west", "westdirection");

        Assert.IsTrue(_controller.IsRoom("pantry"));
        Assert.AreEqual(_controller.GetEditorData("kitchen")!.GetAttribute("parent"),
            _controller.GetEditorData("pantry")!.GetAttribute("parent"));
        Assert.AreEqual("pantry", ((IEditableObjectReference)_controller.GetEditorData(exit)!.GetAttribute("to")!).Reference);
        var back = _controller.GetReturnExit(exit);
        Assert.IsNotNull(back, "the new room's exit back should pair with the new exit");
        Assert.AreEqual(exit, _controller.GetReturnExit(back));

        await _controller.Undo();
        Assert.IsFalse(_controller.IsRoom("pantry"));
        Assert.IsNull(_controller.GetEditorData(exit));
        Assert.IsNull(_controller.GetEditorData(back));
    }

    [TestMethod]
    public void CreateRoomWithExit_WithNoWayBack_MakesOneExit()
    {
        var exit = _controller.CreateRoomWithExit("kitchen", "pantry", "east", "eastdirection", null, null);

        Assert.IsNull(_controller.GetReturnExit(exit));
        Assert.AreEqual(0, _controller.GetObjectNames("exit", "pantry", true).Count());
    }

    private double Size(string room, string attribute) =>
        Convert.ToDouble(_controller.GetEditorData(room)!.GetAttribute(attribute));

    [TestMethod]
    public async Task CreateRoomWithExit_In_FromASmallRoom_GrowsItToFitTheNewRoomInside()
    {
        _controller.CreateRoomWithExit("kitchen", "larder", "in", "indirection", "out", "outdirection");

        Assert.AreEqual(3, Size("kitchen", "grid_width"));
        Assert.AreEqual(3, Size("kitchen", "grid_length"));
        Assert.AreEqual(1, Size("larder", "grid_width"));
        Assert.AreEqual(1, Size("larder", "grid_length"));

        await _controller.Undo();
        Assert.AreEqual(1, Size("kitchen", "grid_width"));
        Assert.AreEqual(1, Size("kitchen", "grid_length"));
    }

    [TestMethod]
    public void CreateRoomWithExit_In_FromABigRoom_MakesASmallerRoomAndLeavesItBe()
    {
        var kitchen = _controller.GetEditorData("kitchen")!;
        kitchen.SetAttribute("grid_width", 5);
        kitchen.SetAttribute("grid_length", 4);

        _controller.CreateRoomWithExit("kitchen", "larder", "in", "indirection", null, null);

        Assert.AreEqual(5, Size("kitchen", "grid_width"));
        Assert.AreEqual(4, Size("kitchen", "grid_length"));
        Assert.AreEqual(3, Size("larder", "grid_width"));
        Assert.AreEqual(2, Size("larder", "grid_length"));
    }

    [TestMethod]
    public void CreateRoomWithExit_Out_MakesABiggerRoomAround()
    {
        _controller.CreateRoomWithExit("kitchen", "yard", "out", "outdirection", "in", "indirection");

        Assert.AreEqual(1, Size("kitchen", "grid_width"));
        Assert.AreEqual(3, Size("yard", "grid_width"));
        Assert.AreEqual(3, Size("yard", "grid_length"));
    }

    [TestMethod]
    public void CreateRoomWithExit_East_LeavesSizesAlone()
    {
        _controller.CreateRoomWithExit("kitchen", "pantry", "east", "eastdirection", null, null);

        Assert.AreEqual(1, Size("kitchen", "grid_width"));
        Assert.AreEqual(1, Size("pantry", "grid_width"));
    }
}
