using System.Text;
using QuestViva.Common;
using QuestViva.EditorCore;

namespace QuestViva.EditorCoreTests;

// The "orderedlist" controls (OrderedLists): the panes on the Interface tab and the lines of the
// room description, each in order and shown or hidden, made from the attributes games already
// have, so existing games keep what they had.
[TestClass]
public class OrderedListTests
{
    private static async Task<EditorController> LoadController(string templateName = "English")
    {
        var template = EditorController.GetAvailableTemplates().Values.Single(t => t.TemplateName == templateName);
        var bytes = Encoding.UTF8.GetBytes(EditorController.CreateNewGameFile(template.ResourceName, "Test"));

        var controller = new EditorController();
        controller.ClearTree += (_, _) => { };
        controller.BeginTreeUpdate += (_, _) => { };
        controller.EndTreeUpdate += (_, _) => { };
        controller.AddedNode += (_, _) => { };
        Assert.IsTrue(await controller.Initialise(new GameData(bytes, "test.aslx")), $"Initialisation failed for '{templateName}'");
        return controller;
    }

    // "a b -c": a and b shown, in that order, then c hidden
    private static string Show(IOrderedList list, IEditorData game) =>
        string.Join(" ", list.Get(game).Select(i => i.Shown ? i.Id : "-" + i.Id));

    private static List<OrderedListItem> Items(string text) =>
        [.. text.Split(' ').Select(i => i.StartsWith('-') ? new OrderedListItem(i[1..], false) : new OrderedListItem(i, true))];

    private static readonly IOrderedList Panes = OrderedLists.Get("panes")!;
    private static readonly IOrderedList RoomDescription = OrderedLists.Get("roomdescription")!;

    // ── The panes ────────────────────────────────────────────────────────────────────────────

    [TestMethod]
    public async Task ANewGame_HasTheStandardPanesInTheirUsualOrder()
    {
        using var controller = await LoadController();
        var game = controller.GetEditorData("game")!;

        Assert.AreEqual("inventory objects status compass -commands -customstatus", Show(Panes, game));
    }

    [TestMethod]
    public async Task TheOldPaneOptions_GiveTheList()
    {
        using var controller = await LoadController();
        var game = controller.GetEditorData("game")!;
        game.SetAttribute("turnoffcompass", true);
        game.SetAttribute("commandpane", true);
        game.SetAttribute("statusandcompassattop", true);

        Assert.AreEqual("commands status inventory objects -customstatus -compass", Show(Panes, game));
    }

    [TestMethod]
    public async Task ANewPaneOrder_IsKept_AndReplacesStatusAndCompassAtTop()
    {
        using var controller = await LoadController();
        var game = controller.GetEditorData("game")!;
        game.SetAttribute("statusandcompassattop", true);

        Panes.Set(game, Items("objects compass commands -inventory -status -customstatus"));

        Assert.AreEqual("objects compass commands -inventory -status -customstatus", Show(Panes, game));
        Assert.AreEqual("objects;compass;commands;inventory;status;customstatus", game.GetAttribute("paneorder"));
        Assert.AreEqual(false, game.GetAttribute("statusandcompassattop"));
        // With the attributes SetPaneVisible uses
        Assert.AreEqual(true, game.GetAttribute("turnoffinventory"));
        Assert.AreEqual(true, game.GetAttribute("turnoffstatus"));
        Assert.AreEqual(true, game.GetAttribute("commandpane"));
    }

    [TestMethod]
    public async Task HidingAPane_LeavesTheOrderAlone()
    {
        using var controller = await LoadController();
        var game = controller.GetEditorData("game")!;

        Panes.Set(game, Items("inventory objects status -compass -commands -customstatus"));

        Assert.AreEqual(true, game.GetAttribute("turnoffcompass"));
        Assert.IsNull(game.GetAttribute("paneorder"));
    }

    [TestMethod]
    public async Task APaneOrder_ThatLeavesPanesOut_PutsThemAfterInTheirUsualOrder()
    {
        using var controller = await LoadController();
        var game = controller.GetEditorData("game")!;
        game.SetAttribute("paneorder", "compass; nosuchpane;compass");

        Assert.AreEqual("compass inventory objects status -commands -customstatus", Show(Panes, game));
    }

    [TestMethod]
    public async Task AChange_IsOneUndoStep()
    {
        using var controller = await LoadController();
        var game = controller.GetEditorData("game")!;
        var before = Show(Panes, game);

        controller.StartTransaction("Reorder the panes");
        Panes.Set(game, Items("status compass inventory -objects -commands -customstatus"));
        controller.EndTransaction();
        await controller.Undo();

        Assert.AreEqual(before, Show(Panes, game));
        Assert.IsNull(game.GetAttribute("paneorder"));
    }

    [TestMethod]
    [DataRow("inventory objects status")]
    [DataRow("inventory objects status compass commands customstatus inventory")]
    [DataRow("inventory objects status compass commands map")]
    public async Task AListWithoutEachItemOnce_IsRefused(string items)
    {
        using var controller = await LoadController();
        var game = controller.GetEditorData("game")!;

        Assert.ThrowsExactly<ArgumentException>(() => Panes.Set(game, Items(items)));
    }

    // ── The map, when it's in the panes ──────────────────────────────────────────────────────

    private static void PutMapInPanes(IEditorData game)
    {
        game.SetAttribute("gridmap", true);
        game.SetAttribute("mapposition", "panes");
    }

    [TestMethod]
    public async Task TheMap_IsFirstInTheList_WhenItsInThePanes_WithNoCheckbox()
    {
        using var controller = await LoadController();
        var game = controller.GetEditorData("game")!;
        PutMapInPanes(game);

        Assert.AreEqual("map inventory objects status compass -commands -customstatus", Show(Panes, game));
        Assert.IsTrue(Panes.Get(game).Single(i => i.Id == "map").Fixed);
        Assert.IsFalse(Panes.Get(game).Any(i => i.Id != "map" && i.Fixed));
    }

    [TestMethod]
    [DataRow(false, "panes")]
    [DataRow(true, "")]
    public async Task TheMap_IsLeftOut_WhenItIsntInThePanes(bool gridmap, string position)
    {
        using var controller = await LoadController();
        var game = controller.GetEditorData("game")!;
        game.SetAttribute("gridmap", gridmap);
        game.SetAttribute("mapposition", position);

        Assert.AreEqual("inventory objects status compass -commands -customstatus", Show(Panes, game));
    }

    [TestMethod]
    public async Task TheMap_GoesAfterThePanes_APaneOrderWithoutItNames()
    {
        // As the player has it: setMapPosition puts the map first, then setPaneOrder puts these
        // before it
        using var controller = await LoadController();
        var game = controller.GetEditorData("game")!;
        PutMapInPanes(game);
        game.SetAttribute("paneorder", "compass;inventory;objects;status;commands;customstatus");

        Assert.AreEqual("compass inventory objects status map -commands -customstatus", Show(Panes, game));
    }

    [TestMethod]
    public async Task TheMap_GoesAfterStatusAndCompassAtTop()
    {
        using var controller = await LoadController();
        var game = controller.GetEditorData("game")!;
        PutMapInPanes(game);
        game.SetAttribute("statusandcompassattop", true);

        Assert.AreEqual("status compass map inventory objects -commands -customstatus", Show(Panes, game));
    }

    [TestMethod]
    public async Task MovingTheMap_IsKeptInPaneOrder()
    {
        using var controller = await LoadController();
        var game = controller.GetEditorData("game")!;
        PutMapInPanes(game);

        Panes.Set(game, Items("inventory objects map status compass -commands -customstatus"));

        Assert.AreEqual("inventory;objects;map;status;compass;commands;customstatus", game.GetAttribute("paneorder"));
        Assert.AreEqual("inventory objects map status compass -commands -customstatus", Show(Panes, game));
    }

    [TestMethod]
    public async Task TheMap_KeepsItsPlace_WhileItsAboveTheGame()
    {
        using var controller = await LoadController();
        var game = controller.GetEditorData("game")!;
        PutMapInPanes(game);
        Panes.Set(game, Items("inventory objects map status compass -commands -customstatus"));

        game.SetAttribute("mapposition", "");
        Panes.Set(game, Items("objects inventory status compass -commands -customstatus"));
        Assert.AreEqual("objects;inventory;map;status;compass;commands;customstatus", game.GetAttribute("paneorder"));

        game.SetAttribute("mapposition", "panes");
        Assert.AreEqual("objects inventory map status compass -commands -customstatus", Show(Panes, game));
    }

    [TestMethod]
    [DataRow("inventory objects status compass -commands -customstatus")]
    [DataRow("inventory objects status compass -map -commands -customstatus")]
    public async Task AListThatLeavesOutOrHidesTheMap_IsRefused_WhileItsInThePanes(string items)
    {
        using var controller = await LoadController();
        var game = controller.GetEditorData("game")!;
        PutMapInPanes(game);

        Assert.ThrowsExactly<ArgumentException>(() => Panes.Set(game, Items(items)));
    }

    // ── The room description ─────────────────────────────────────────────────────────────────

    [TestMethod]
    public async Task ANewGame_HasEachLineOfTheRoomDescription()
    {
        using var controller = await LoadController();
        var game = controller.GetEditorData("game")!;

        Assert.AreEqual("youarein youcansee youcango description", Show(RoomDescription, game));
    }

    [TestMethod]
    public async Task TheRoomDescriptionNumbers_GiveTheList()
    {
        using var controller = await LoadController();
        var game = controller.GetEditorData("game")!;
        // As ShowRoomDescription reads them: lines with the same number in their usual order, and
        // any number outside 1 to 4 never shown
        game.SetAttribute("autodescription_youarein", 3);
        game.SetAttribute("autodescription_youcansee", 0);
        game.SetAttribute("autodescription_youcango", 1);
        game.SetAttribute("autodescription_description", 7);

        Assert.AreEqual("youcango youarein -youcansee -description", Show(RoomDescription, game));

        game.SetAttribute("autodescription_description", 1);
        Assert.AreEqual("youcango description youarein -youcansee", Show(RoomDescription, game));
    }

    [TestMethod]
    public async Task ANewRoomDescriptionOrder_NumbersTheShownLines_AndHidesTheOthers()
    {
        using var controller = await LoadController();
        var game = controller.GetEditorData("game")!;

        RoomDescription.Set(game, Items("description youarein -youcansee -youcango"));

        Assert.AreEqual(2, game.GetAttribute("autodescription_youarein"));
        Assert.AreEqual(0, game.GetAttribute("autodescription_youcansee"));
        Assert.AreEqual(0, game.GetAttribute("autodescription_youcango"));
        Assert.AreEqual(1, game.GetAttribute("autodescription_description"));
        Assert.AreEqual("description youarein -youcansee -youcango", Show(RoomDescription, game));
    }

    [TestMethod]
    public async Task OnlyTheLinesThatChange_AreSet()
    {
        using var controller = await LoadController();
        var game = (IEditorDataExtendedAttributeInfo)controller.GetEditorData("game")!;

        RoomDescription.Set(game, Items("youarein youcansee description -youcango"));

        var own = game.GetAttributeData().Where(a => !a.IsInherited).Select(a => a.AttributeName).ToList();
        CollectionAssert.Contains(own, "autodescription_youcango");
        CollectionAssert.Contains(own, "autodescription_description");
        CollectionAssert.DoesNotContain(own, "autodescription_youarein");
        CollectionAssert.DoesNotContain(own, "autodescription_youcansee");
    }

    // ── The tabs ─────────────────────────────────────────────────────────────────────────────

    [TestMethod]
    [DataRow("English", "Interface", "panes", "objects", "Places and objects")]
    [DataRow("Deutsch", "Interface", "panes", "objects", "Räume und Objekte")]
    [DataRow("Español", "Interfaz", "panes", "objects", "Lugares y objetos")]
    [DataRow("English", "Room Descriptions", "roomdescription", "youcango", "Exits list")]
    [DataRow("Deutsch", "Raumbeschreibungen", "roomdescription", "youarein", "Raumname")]
    [DataRow("Español", "Descripciones del lugar", "roomdescription", "youarein", "Nombre del lugar")]
    public async Task EachTab_HasItsList_WithEachItemCaptioned(string templateName, string tabCaption, string source, string item, string itemCaption)
    {
        using var controller = await LoadController(templateName);
        var definition = controller.GetEditorDefinition(controller.GetElementEditorName("game")!);
        var controls = definition.Tabs.Values.Single(t => t.Caption == tabCaption).Controls.ToList();

        var control = controls.Single(c => c.ControlType == "orderedlist" && c.GetString("source") == source);
        Assert.IsFalse(string.IsNullOrEmpty(control.Caption) || control.Caption.Contains('['), "the list's caption isn't translated");
        var captions = control.GetDictionary("validvalues")!;
        CollectionAssert.AreEqual(OrderedLists.Get(source)!.Items.ToArray(), captions.Keys.ToArray());
        Assert.AreEqual(itemCaption, captions[item]);
        Assert.IsFalse(captions.Values.Any(c => c.Contains('[')), "an item's caption isn't translated");

        // The controls the list replaces are gone
        foreach (var attribute in OrderedLists.Get(source)!.Attributes)
        {
            Assert.IsFalse(controls.Any(c => c.Attribute == attribute && c.ControlType != "orderedlist"), $"{attribute} still has a control");
        }
    }

    [TestMethod]
    public async Task ARunningPreview_GetsEveryAttributeThePanesAreMadeFrom()
    {
        using var controller = await LoadController();
        Panes.Set(controller.GetEditorData("game")!, Items("compass inventory objects status -commands -customstatus"));

        var attributes = controller.GetLiveInterfaceAttributes();

        foreach (var attribute in Panes.Attributes)
        {
            Assert.IsTrue(attributes.ContainsKey(attribute), $"{attribute} is missing");
        }
        Assert.AreEqual("compass;inventory;objects;status;commands;customstatus", attributes["paneorder"]);
    }
}
