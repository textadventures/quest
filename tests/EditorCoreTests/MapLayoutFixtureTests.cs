using System.Runtime.CompilerServices;
using System.Text.Json;
using System.Text.Json.Nodes;
using Moq;
using QuestViva.Common;
using QuestViva.EditorCore;
using QuestViva.Engine;
using QuestViva.Engine.Scripts;

namespace QuestViva.EditorCoreTests;

// The editor's map (issue #2917) lays rooms out in TypeScript (ui-v2/src/map/layout.ts), a second
// implementation of CoreGrid's Grid_CalculateMapCoordinates. Each fixture in tests/map-layout
// holds a game's MapData, as EditorController.GetMapData gives it, and where CoreGrid puts each
// room as the player walks round the game. This test keeps both halves up to date; the layout's
// own tests (ui-v2/test/layout.test.mjs) check it puts every room in the same place.
//
// After a change to MapData or CoreGrid, run with UPDATE_MAP_LAYOUT_FIXTURES=1 to rewrite them,
// then check the diff and the layout tests.
[TestClass]
public class MapLayoutFixtureTests
{
    private static string RepoRoot([CallerFilePath] string path = "") =>
        Path.GetFullPath(Path.Combine(Path.GetDirectoryName(path)!, "..", ".."));

    [TestMethod]
    [DataRow("compass", "tests/map-layout/compass.aslx")]
    [DataRow("levels", "tests/map-layout/levels.aslx")]
    // A game published with Quest 5.8, which carries its own copy of CoreGrid
    [DataRow("example-map", "examples/map.quest")]
    public async Task FixtureMatchesEditorAndCoreGrid(string name, string game)
    {
        var root = RepoRoot();
        var gamePath = Path.Combine(root, game);
        var fixturePath = Path.Combine(root, "tests", "map-layout", name + ".json");

        var actual = await BuildFixtureAsync(gamePath);

        if (Environment.GetEnvironmentVariable("UPDATE_MAP_LAYOUT_FIXTURES") == "1")
        {
            await File.WriteAllTextAsync(fixturePath, actual);
            return;
        }

        Assert.IsTrue(File.Exists(fixturePath), $"{fixturePath} is missing: run with UPDATE_MAP_LAYOUT_FIXTURES=1");
        var expected = (await File.ReadAllTextAsync(fixturePath)).ReplaceLineEndings("\n");
        Assert.AreEqual(expected, actual,
            $"{fixturePath} is out of date: run with UPDATE_MAP_LAYOUT_FIXTURES=1, then check the diff and the layout tests");
    }

    [TestMethod]
    public async Task GetMapData_GameWithoutTheMap_HasDefaultSizes()
    {
        // simple.aslx doesn't turn the map on, but its room still gets defaultroom's sizes
        var controller = new EditorController();
        var bytes = await File.ReadAllBytesAsync(Path.Combine(RepoRoot(), "examples", "simple.aslx"));
        await controller.Initialise(new GameData(bytes, "simple.aslx"));

        var data = controller.GetMapData();

        Assert.AreEqual("room", data.StartRoom);
        var start = data.Rooms.Single(r => r.Name == data.StartRoom);
        Assert.AreEqual(1, start.Width);
        Assert.AreEqual(1, start.Length);
        Assert.AreEqual(15, start.BorderSides);
        Assert.IsTrue(start.ParentOffsetAuto);
        // Players don't see a map (game.gridmap), which the editor's map says
        Assert.IsFalse(data.ShowToPlayers);
        // Nor a background picture
        Assert.IsNull(data.Background);
        controller.Dispose();
    }

    [TestMethod]
    public async Task GetMapData_HasTheBackgroundPicture_WithCoreTypesDefaults()
    {
        const string game = """
            <asl version="610">
              <include ref="English.aslx" />
              <include ref="Core.aslx" />
              <game name="Test">
                <gameid>map-background</gameid>
                <mapbackgroundimage>island.png</mapbackgroundimage>
                <mapbackgroundwidth type="double">12.5</mapbackgroundwidth>
                <mapbackgroundlevel type="int">2</mapbackgroundlevel>
              </game>
              <object name="hall">
                <inherit name="editor_room" />
                <object name="player">
                  <inherit name="editor_player" />
                </object>
              </object>
            </asl>
            """;
        var controller = new EditorController();
        Assert.IsTrue(await controller.Initialise(new GameData(System.Text.Encoding.UTF8.GetBytes(game), "background.aslx")));

        var data = controller.GetMapData();
        var json = JsonNode.Parse(controller.GetMapDataJson())!;
        controller.Dispose();

        Assert.AreEqual(new MapBackground("island.png", -5, -5, 12.5, 10, 2), data.Background);
        Assert.AreEqual("island.png", (string?)json["background"]?["image"]);
    }

    [TestMethod]
    public async Task GetMapData_ListsWhatIsDirectlyInEachRoom()
    {
        const string game = """
            <asl version="610">
              <include ref="English.aslx" />
              <include ref="Core.aslx" />
              <game name="Test">
                <gameid>map-objects</gameid>
              </game>
              <object name="hall">
                <inherit name="editor_room" />
                <object name="player">
                  <inherit name="editor_player" />
                  <object name="torch" />
                </object>
                <object name="lamp">
                  <alias>brass lamp</alias>
                </object>
                <object name="rug">
                  <scenery />
                </object>
                <object name="ghost">
                  <visible type="boolean">false</visible>
                </object>
                <object name="bob">
                  <inherit name="namedmale" />
                </object>
                <object name="box">
                  <object name="key" />
                </object>
                <object name="cupboard">
                  <inherit name="editor_room" />
                </object>
                <exit alias="east" to="kitchen">
                  <inherit name="eastdirection" />
                </exit>
              </object>
              <object name="kitchen">
                <inherit name="editor_room" />
              </object>
            </asl>
            """;
        var controller = new EditorController();
        Assert.IsTrue(await controller.Initialise(new GameData(System.Text.Encoding.UTF8.GetBytes(game), "objects.aslx")));

        var data = controller.GetMapData();
        controller.Dispose();

        // Not the player or what they carry, not what's in the box, and not the room inside the hall
        CollectionAssert.AreEqual(new[] { "lamp", "rug", "ghost", "bob", "box" }, data.Objects.Select(o => o.Name).ToArray());
        Assert.IsTrue(data.Objects.All(o => o.Room == "hall"));
        var objects = data.Objects.ToDictionary(o => o.Name);
        Assert.AreEqual("brass lamp", objects["lamp"].Alias);
        Assert.IsNull(objects["rug"].Alias);
        Assert.IsTrue(objects["rug"].Scenery);
        Assert.IsFalse(objects["lamp"].Scenery);
        Assert.IsFalse(objects["ghost"].Visible);
        Assert.IsTrue(objects["lamp"].Visible);
        Assert.IsTrue(objects["bob"].Character);
        Assert.IsFalse(objects["box"].Character);
    }

    private static async Task<string> BuildFixtureAsync(string gamePath)
    {
        var bytes = await File.ReadAllBytesAsync(gamePath);
        var filename = Path.GetFileName(gamePath);

        var controller = new EditorController();
        Assert.IsTrue(await controller.Initialise(new GameData(bytes, filename)), $"{filename} didn't load in the editor");
        var mapData = controller.GetMapData();
        var mapDataJson = JsonNode.Parse(controller.GetMapDataJson())!;
        controller.Dispose();

        var coreGrid = await CoreGridCoordinatesAsync(new GameData(bytes, filename), mapData);

        var fixture = new JsonObject
        {
            ["game"] = filename,
            ["mapData"] = mapDataJson,
            ["coreGrid"] = coreGrid
        };
        return fixture.ToJsonString(new JsonSerializerOptions { WriteIndented = true }) + "\n";
    }

    // Plays the game and moves the player into every room CoreGrid can place, in the order the
    // walk from the start room reaches them (through exits, and to the room each one is inside),
    // so each is placed from a room that already has been. Then reads where CoreGrid put them.
    private static async Task<JsonObject> CoreGridCoordinatesAsync(GameData game, MapData mapData)
    {
        var world = new WorldModel(game, null);
        Assert.IsTrue(await world.Initialise(new Mock<IPlayer>().Object), string.Join("; ", world.Errors));
        await world.BeginAsync();

        var order = WalkOrder(mapData);
        var scripts = new ScriptFactory(world);
        var context = new ScriptContext(world);
        foreach (var room in order.Skip(1))
        {
            await scripts.CreateScript($"MovePlayer ({room})", context).ExecuteAsync(new Context());
        }

        var result = new JsonObject();
        foreach (var room in order)
        {
            var position = new JsonObject();
            foreach (var coordinate in new[] { "x", "y", "z" })
            {
                var value = (double)(await world.EvaluateAsync(
                    $"Grid_GetGridCoordinateForPlayer(game.pov, {room}, \"{coordinate}\")"))!;
                position[coordinate] = value == 0 ? 0 : value;
            }

            result[room] = position;
        }

        return result;
    }

    private static List<string> WalkOrder(MapData mapData)
    {
        var rooms = mapData.Rooms.ToDictionary(r => r.Name);
        var order = new List<string>();
        if (mapData.StartRoom == null)
        {
            return order;
        }

        var seen = new HashSet<string> { mapData.StartRoom };
        var queue = new Queue<string>([mapData.StartRoom]);
        while (queue.Count > 0)
        {
            var room = queue.Dequeue();
            order.Add(room);
            var next = new List<string?> { rooms[room].Parent };
            next.AddRange(mapData.Exits
                .Where(e => e.Room == room && !e.LookOnly && e.Direction != null)
                .Select(e => e.To));
            foreach (var n in next)
            {
                if (n != null && rooms.ContainsKey(n) && seen.Add(n))
                {
                    queue.Enqueue(n);
                }
            }
        }

        return order;
    }
}
