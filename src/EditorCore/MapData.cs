using System.Text.Json;
using System.Text.Json.Serialization;
using QuestViva.Engine;

namespace QuestViva.EditorCore;

// The rooms and exits of a text adventure, as the editor's map lays them out (issue #2917). This
// is plain data on purpose: the layout that turns it into coordinates is TypeScript
// (src/WasmPlayer/ui-v2/src/map/layout.ts), so a QV7 editor can feed it the same thing from its
// own world model. It's the game as the file has it: exits added or moved by script at run
// time, and map attributes set in script, aren't here.

/// <summary>Everything the editor's map needs to lay out and draw a game.</summary>
/// <param name="StartRoom">The room the player starts in, or null if there isn't one.</param>
/// <param name="Scale">game.mapscale: pixels per grid square.</param>
/// <param name="ExitColour">game.mapexitcolour, the colour of exits' lines.</param>
/// <param name="ExitWidth">game.mapexitwidth, how thick they are.</param>
/// <param name="Objects">What's in each room (issue #3147), in the game's order.</param>
/// <param name="ShowToPlayers">game.gridmap: whether players see a map, which the editor's map says.</param>
/// <param name="Background">The game's background picture (issue #3205), or null if it has none.</param>
public sealed record MapData(
    string? StartRoom,
    IReadOnlyList<MapRoom> Rooms,
    IReadOnlyList<MapExit> Exits,
    double Scale,
    string? ExitColour,
    double ExitWidth,
    IReadOnlyList<MapObject> Objects,
    bool ShowToPlayers,
    MapBackground? Background);

/// <summary>
/// The game's background picture for the map (game.mapbackgroundimage, issue #3205), stretched
/// over a rectangle in grid squares from the top-left corner of the start room, on one level.
/// </summary>
public sealed record MapBackground(
    string Image,
    double X,
    double Y,
    double Width,
    double Height,
    int Level);

/// <summary>A room, with the attributes the map draws it from (defaultroom's grid_*).</summary>
/// <param name="Parent">The room this one is inside, which CoreGrid draws around it.</param>
public sealed record MapRoom(
    string Name,
    string? Parent,
    string? Alias,
    double Width,
    double Length,
    string? Fill,
    string? Border,
    double BorderWidth,
    int BorderSides,
    string? Label,
    string? LabelColour,
    string? Image,
    bool ParentOffsetAuto,
    double ParentOffsetX,
    double ParentOffsetY);

/// <summary>An exit, in the order CoreGrid's AllExits() goes through them.</summary>
/// <param name="Room">The room the exit leads from.</param>
/// <param name="To">The room it leads to, or null if it isn't set.</param>
/// <param name="Direction">
/// north, northeast, east, southeast, south, southwest, west, northwest, up, down, in or out,
/// from the direction type the exit inherits, or null for an exit with no direction.
/// </param>
public sealed record MapExit(
    string Name,
    string Room,
    string? To,
    string? Direction,
    string? Alias,
    double Length,
    double OffsetX,
    double OffsetY,
    bool LookOnly,
    bool Visible);

/// <summary>
/// An object directly inside a room: not an exit, not the player (the start room's dot), and not
/// a room, which is drawn as one. What's inside it, a key in a box, isn't listed.
/// </summary>
/// <param name="Room">The room it's in.</param>
/// <param name="Scenery">Whether it's scenery, which the player doesn't see listed.</param>
/// <param name="Visible">False for a hidden object (visible = false).</param>
/// <param name="Character">Whether it's a character: it inherits npc_type, as male and female do.</param>
public sealed record MapObject(
    string Name,
    string Room,
    string? Alias,
    bool Scenery,
    bool Visible,
    bool Character);

[JsonSourceGenerationOptions(PropertyNamingPolicy = JsonKnownNamingPolicy.CamelCase,
    DefaultIgnoreCondition = JsonIgnoreCondition.WhenWritingNull)]
[JsonSerializable(typeof(MapData))]
internal partial class MapDataJsonContext : JsonSerializerContext;

internal static class MapDataBuilder
{
    // In the order Grid_CalculateMapCoordinates checks them, which only matters for an exit
    // that inherits more than one.
    private static readonly string[] Directions =
    [
        "north", "east", "south", "west", "northwest", "northeast", "southwest", "southeast",
        "up", "down", "in", "out"
    ];

    public static MapData Build(WorldModel worldModel)
    {
        var directionTypes = DirectionTypes(worldModel);

        var objects = worldModel.Elements.Objects.ToList();
        var exits = objects.Where(o => o.Type == ObjectType.Exit && o.Parent != null).ToList();

        // A room is anything the editor calls one, anything an exit leads from or to, the room
        // the player starts in, and anything one of those is inside: CoreGrid places and draws
        // all of them. (A hand-written game's rooms needn't be editor_rooms.)
        var pov = Pov(worldModel);
        var start = pov?.Parent;
        var rooms = new HashSet<Element>();
        void AddRoom(Element? room)
        {
            while (room != null && room.Type == ObjectType.Object && rooms.Add(room))
            {
                room = room.Parent;
            }
        }

        AddRoom(start);
        foreach (var o in objects.Where(o => o.Type == ObjectType.Object && o.Fields.GetAsType<bool>("isroom")))
        {
            AddRoom(o);
        }

        foreach (var exit in exits)
        {
            AddRoom(exit.Parent);
            AddRoom(exit.Fields.Get("to") as Element);
        }

        var mapRooms = objects.Where(rooms.Contains).Select(r => new MapRoom(
            r.Name,
            r.Parent?.Name,
            r.Fields.GetString("alias"),
            Number(r, "grid_width", 1),
            Number(r, "grid_length", 1),
            r.Fields.GetString("grid_fill"),
            r.Fields.GetString("grid_border"),
            Number(r, "grid_borderwidth", 1),
            (int)Number(r, "grid_bordersides", 15),
            NullIfEmpty(r.Fields.GetString("grid_label")),
            r.Fields.GetString("grid_label_colour"),
            NullIfEmpty(r.Fields.GetString("grid_image")),
            r.Fields.Get("grid_parent_offset_auto") is true,
            Number(r, "grid_parent_offset_x", 0),
            Number(r, "grid_parent_offset_y", 0))).ToList();

        var mapExits = exits.Where(e => rooms.Contains(e.Parent!)).Select(e => new MapExit(
            e.Name,
            e.Parent!.Name,
            (e.Fields.Get("to") as Element)?.Name,
            DirectionOf(directionTypes, e),
            e.Fields.GetString("alias"),
            Number(e, "grid_length", 1),
            Number(e, "grid_offset_x", 0),
            Number(e, "grid_offset_y", 0),
            e.Fields.Get("lookonly") is true,
            e.Fields.Get("visible") is not false)).ToList();

        var npcType = worldModel.Elements.ContainsKey(ElementType.ObjectType, "npc_type")
            ? worldModel.Elements.Get(ElementType.ObjectType, "npc_type")
            : null;
        var mapObjects = objects
            .Where(o => o.Type == ObjectType.Object && o != pov && !rooms.Contains(o)
                && o.Parent != null && rooms.Contains(o.Parent))
            .Select(o => new MapObject(
                o.Name,
                o.Parent!.Name,
                NullIfEmpty(o.Fields.GetString("alias")),
                o.Fields.Get("scenery") is true,
                o.Fields.Get("visible") is not false,
                npcType != null && o.Fields.InheritsTypeRecursive(npcType))).ToList();

        var game = worldModel.Game;
        return new MapData(start?.Name, mapRooms, mapExits,
            Number(game, "mapscale", 30), game.Fields.GetString("mapexitcolour"), Number(game, "mapexitwidth", 1),
            mapObjects, game.Fields.Get("gridmap") is true, Background(game));
    }

    // As 610 CoreGrid's Grid_DrawBackground draws it, with CoreTypes' defaults
    private static MapBackground? Background(Element game)
    {
        var image = NullIfEmpty(game.Fields.GetString("mapbackgroundimage"));
        return image == null
            ? null
            : new MapBackground(image,
                Number(game, "mapbackgroundx", -5),
                Number(game, "mapbackgroundy", -5),
                Number(game, "mapbackgroundwidth", 10),
                Number(game, "mapbackgroundheight", 10),
                (int)Number(game, "mapbackgroundlevel", 0));
    }

    /// <summary>The direction an exit goes (north ... out), from the direction type it inherits, checked in CoreGrid's order.</summary>
    public static string? DirectionOf(WorldModel worldModel, Element exit) => DirectionOf(DirectionTypes(worldModel), exit);

    private static string? DirectionOf(List<(string Name, Element Type)> directionTypes, Element exit) =>
        directionTypes.FirstOrDefault(d => exit.Fields.InheritsTypeRecursive(d.Type)).Name;

    private static List<(string Name, Element Type)> DirectionTypes(WorldModel worldModel) => Directions
        .Where(d => worldModel.Elements.ContainsKey(ElementType.ObjectType, d + "direction"))
        .Select(d => (Name: d, Type: worldModel.Elements.Get(ElementType.ObjectType, d + "direction")))
        .ToList();

    public static string ToJson(MapData data) => JsonSerializer.Serialize(data, MapDataJsonContext.Default.MapData);

    // The player, whose room is where Core's InitialiseGame starts the game: game.pov, or else the
    // object called "player". (If there's neither, Core makes one in the first object, which
    // isn't worth guessing at.) game.start can move the player somewhere else, which the map
    // can't know about.
    private static Element? Pov(WorldModel worldModel)
    {
        var pov = worldModel.Game.Fields.Get("pov") as Element;
        if (pov == null && worldModel.Elements.ContainsKey(ElementType.Object, "player"))
        {
            pov = worldModel.Elements.Get(ElementType.Object, "player");
        }

        return pov;
    }

    private static double Number(Element element, string attribute, double fallback) =>
        element.Fields.Get(attribute) switch
        {
            int i => i,
            double d => d,
            _ => fallback
        };

    private static string? NullIfEmpty(string? s) => string.IsNullOrEmpty(s) ? null : s;
}
