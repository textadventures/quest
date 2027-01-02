using System.Text;
using System.Text.RegularExpressions;
using System.Xml.Linq;
using QuestViva.Common;
using QuestViva.Engine;
using QuestViva.Engine.GameLoader;
using Shouldly;

namespace QuestViva.EngineTests;

// The mistakes that are easy to make in Core/Languages, which nothing else reports: a dynamic template's
// expression isn't evaluated until a player triggers it, and a template whose name or kind doesn't match
// English.aslx (which every language includes) is silently ignored. See #3608.
[TestClass]
public class LanguageTemplateTests
{
    private static readonly string LanguagesDirectory = Path.Combine(AppContext.BaseDirectory, "Core", "Languages");

    private static readonly string[] Directions =
        ["NW", "N", "NE", "W", "E", "SW", "S", "SE", "Up", "Down", "In", "Out"];

    // Languages that join an ending, a pronoun or a preposition to an object's article or gender, as in
    // the Spanish "cogerlo", the Portuguese "fechado" and the Russian "на него".
    private static readonly string[] JoinsToPronoun = ["Espanol", "Greek", "Portugues", "Portugues-Portugal", "Russian"];

    public static IEnumerable<object[]> Languages =>
        Directory.GetFiles(LanguagesDirectory, "*.aslx")
            .Select(f => Path.GetFileNameWithoutExtension(f)!)
            .Where(f => !f.StartsWith("Editor"))
            .Order()
            .Select(f => new object[] { f });

    private static XElement Load(string language) =>
        XDocument.Load(Path.Combine(LanguagesDirectory, language + ".aslx")).Root!;

    private static string Name(XElement element) => element.Attribute("name")!.Value;

    private static bool IsCommand(XElement element) => element.Attribute("templatetype")?.Value == "command";

    private static string Text(string language, string template) =>
        Load("English").Elements("template").Concat(Load(language).Elements("template"))
            .Last(t => Name(t) == template).Value;

    private static Task<GameDriver> LoadGameAsync(string language, string objects)
    {
        var xml = $"""
            <asl version="620">
              <include ref="{language}.aslx"/>
              <include ref="Core.aslx"/>
              <game name="test"/>
              <object name="room">
                <inherit name="editor_room"/>
                <object name="player"><inherit name="editor_object"/><inherit name="editor_player"/></object>
                {objects}
              </object>
              {string.Concat(Directions.Select(d => $"<object name=\"to{d}\"><inherit name=\"editor_room\"/></object>"))}
            </asl>
            """;
        return GameDriver.LoadAsync(new GameData(Encoding.UTF8.GetBytes(xml), "test.aslx"));
    }

    [TestMethod]
    [DynamicData(nameof(Languages))]
    public async Task DynamicTemplatesGiveWellFormedText(string language)
    {
        var root = Load(language);
        var english = Load("English").Elements("dynamictemplate").ToDictionary(Name, e => e.Value);
        var translated = root.Elements("dynamictemplate").Select(Name).ToHashSet();
        string[] types = ["namedmale", "namedfemale", "plural", .. root.Elements("type").Select(Name)];
        var objects = types.Distinct().ToDictionary(t => "a_" + t, t => $"<inherit name=\"{t}\"/>");
        objects["plain"] = "";
        objects["internalname"] = "";
        // Words that can't be mistaken for anything in the template
        objects["marked"] = "<gender>GGG</gender><article>AAA</article>";
        var driver = await LoadGameAsync(language, string.Concat(objects.Select(
            o => $"<object name=\"{o.Key}\"><inherit name=\"editor_object\"/>{o.Value}<alias>NNN</alias></object>")));
        driver.StartError.ShouldBeNull();

        var problems = new List<string>();
        // All of them, as the ones a language doesn't translate still use its functions. The English expression
        // also shows which parameters Core passes.
        foreach (var (name, expression) in english)
        {
            foreach (var key in objects.Keys)
            {
                var obj = driver.Model.Elements.Get(ElementType.Object, key);
                string text;
                try
                {
                    text = Regex.IsMatch(expression, @"\btext\b")
                        ? await driver.Model.Template.GetDynamicTextAsync(name, "TTT")
                        : Regex.IsMatch(expression, @"\bobject[12]\b")
                            ? await driver.Model.Template.GetDynamicTextAsync(name, obj, obj)
                            : await driver.Model.Template.GetDynamicTextAsync(name, obj);
                }
                catch (Exception ex)
                {
                    problems.Add($"{name} ({key}): {ex.Message}");
                    continue;
                }

                if (!translated.Contains(name)) continue;
                var malformed = key == "marked"
                    ? Regex.IsMatch(text, @"(GGG|AAA|NNN|TTT)\p{L}")
                      || !JoinsToPronoun.Contains(language) && Regex.IsMatch(text, @"\p{L}(GGG|AAA|NNN|TTT)")
                    : text.Contains("  ") || Regex.IsMatch(text, @" [.,](\s|$)") || text.Contains("Object: ")
                      // Russian adds case endings to an object's name, so there it has to be the word's stem
                      || language != "Russian" && text.Contains("internalname", StringComparison.OrdinalIgnoreCase);
                if (malformed) problems.Add($"{name} ({key}): {text}");
            }
        }

        problems.ShouldBeEmpty();
    }

    [TestMethod]
    [DynamicData(nameof(Languages))]
    public void StaticTemplatesDoNotContainExpressions(string language)
    {
        // The editor's default for a new verb is an expression, which the author can change
        Load(language).Elements("template")
            .Where(t => !IsCommand(t) && Name(t) != "EditorVerbDefaultExpression")
            .Where(t => Regex.IsMatch(t.Value, "\" *\\+|\\+ *\"|\\bobject\\.|^\".*\"$"))
            .Select(t => $"{Name(t)}: {t.Value}")
            .ShouldBeEmpty();
    }

    [TestMethod]
    [DynamicData(nameof(Languages))]
    public void TemplatesOverrideTheEnglishOnes(string language)
    {
        var english = Load("English").Elements().Where(e => e.Attribute("name") != null)
            .Select(e => (Kind(e), Name(e))).ToHashSet();

        Load(language).Elements()
            .Where(e => e.Name.LocalName is "template" or "dynamictemplate" or "verbtemplate")
            .Select(e => (Kind(e), Name(e))).Distinct()
            .Where(e => !english.Contains(e))
            .ShouldBeEmpty();

        static string Kind(XElement e) => IsCommand(e) ? "command" : e.Name.LocalName;
    }

    // Templates that at least one language leaves out because they'd be the same as in English. Greek has its own
    // commands for open and close. Give any other new template a translation in every language instead.
    private static readonly HashSet<string> SameAsEnglish = [.. """
        Again2 alttellto close CompassDirectionSuffix InOutDirectionSuffix LanguageSpecificObjectTypes open
        ShowMenuResponsePrompt UpDownDirectionSuffix UseDefaultPrefixIfNamed
        """.Split((char[]?)null, StringSplitOptions.RemoveEmptyEntries)];

    [TestMethod]
    public void EveryLanguageTranslatesNewTemplates()
    {
        var english = Load("English").Elements().Where(IsTemplate).Select(Name).ToHashSet();
        var missing = Languages.Select(l => (string)l[0])
            .ToDictionary(l => l, l => english.Except(Load(l).Elements().Where(IsTemplate).Select(Name)).ToList());

        missing.SelectMany(m => m.Value.Except(SameAsEnglish).Select(name => $"{m.Key}: {name}"))
            .ShouldBeEmpty("not translated");
        SameAsEnglish.Except(missing.SelectMany(m => m.Value))
            .ShouldBeEmpty("in every language now, so remove from SameAsEnglish");

        static bool IsTemplate(XElement e) => e.Name.LocalName is "template" or "dynamictemplate" or "verbtemplate";
    }

    // Such as the [name] of a saved game, which the player fills in
    [TestMethod]
    [DynamicData(nameof(Languages))]
    public void PlaceholdersAreKept(string language)
    {
        var english = Load("English").Elements("template").Where(t => !IsCommand(t))
            .ToDictionary(Name, Placeholders);

        foreach (var template in Load(language).Elements("template").Where(t => !IsCommand(t)))
        {
            if (english.TryGetValue(Name(template), out var placeholders) && placeholders != "")
            {
                Placeholders(template).ShouldBe(placeholders, $"{Name(template)}: {template.Value}");
            }
        }

        static string Placeholders(XElement e) =>
            string.Join(",", Regex.Matches(e.Value, @"\[\w+\]").Select(m => m.Value).Order());
    }

    // The first verb that fits is used, so "sit" listed before "sit on" makes SIT ON CHAIR look for "on chair"
    [TestMethod]
    [DynamicData(nameof(Languages))]
    public void ShorterVerbsDoNotHideLongerOnes(string language)
    {
        var problems = new List<string>();
        foreach (var verbs in Load(language).Elements("verbtemplate").GroupBy(Name))
        {
            var pattern = Utility.ConvertVerbSimplePattern(string.Join("; ", verbs.Select(v => v.Value)), null);
            foreach (var verb in verbs.SelectMany(v => v.Value.Split(';', StringSplitOptions.TrimEntries)))
            {
                var command = verb.Contains("#object#") ? verb.Replace("#object#", "xyz") : verb + " xyz";
                var found = Regex.Match(command, pattern, RegexOptions.IgnoreCase).Groups["object"].Value;
                if (found != "xyz")
                {
                    problems.Add($"{verbs.Key}: \"{command}\" looks for \"{found}\"");
                }
            }
        }

        problems.ShouldBeEmpty();
    }

    // These often start with a verb that means "look at", which mustn't take the command instead
    [TestMethod]
    [DynamicData(nameof(Languages))]
    public async Task PlaceVerbsAreUnderstood(string language)
    {
        var driver = await LoadGameAsync(language,
            "<object name=\"thing\"><inherit name=\"editor_object\"/><alias>xyz</alias></object>");
        driver.StartError.ShouldBeNull();
        var thing = driver.Model.Elements.Get(ElementType.Object, "thing");
        var problems = new List<string>();

        foreach (var (name, template) in new[] { ("lookin", "DefaultLookIn"), ("enter", "DefaultEnter") })
        {
            var expected = await driver.Model.Template.GetDynamicTextAsync(template, thing);
            foreach (var verb in Load(language).Elements("verbtemplate").Where(v => Name(v) == name))
            {
                var command = verb.Value.Contains("#object#")
                    ? verb.Value.Replace("#object#", "xyz")
                    : verb.Value + " xyz";
                var reply = string.Join(" / ", (await driver.SendCommandAsync(command)).Skip(1));
                if (reply != expected) problems.Add($"{command}: \"{reply}\", not \"{expected}\"");
            }
        }

        problems.ShouldBeEmpty();
    }

    [TestMethod]
    [DynamicData(nameof(Languages))]
    public async Task AgainRepeatsTheLastCommand(string language)
    {
        var driver = await LoadGameAsync(language,
            "<object name=\"thing\"><inherit name=\"editor_object\"/><alias>xyz</alias></object>");
        var again = Text(language, "Again1");

        (await driver.SendCommandAsync(again)).Last().ShouldBe(Text(language, "NothingToRepeat"));
        var first = (await driver.SendCommandAsync(Text(language, "LookAt") + " xyz")).Last();
        first.ShouldBe(Text(language, "DefaultObjectDescription"));
        (await driver.SendCommandAsync(again)).Last().ShouldBe(first);
    }

    // Core looks for the short form of "again" before any command, so it can't also be a direction
    [TestMethod]
    [DynamicData(nameof(Languages))]
    public void AgainIsNotADirection(string language)
    {
        var translated = Load(language).Elements("template").Where(t => !IsCommand(t)).Select(Name).ToHashSet();
        var directions = Directions.SelectMany(d => new[] { $"Compass{d}", $"Compass{d}Short" })
            .Select(name => Text(language, name).ToLower()).ToList();

        foreach (var name in new[] { "Again1", "Again2" })
        {
            directions.ShouldNotContain(Text(translated.Contains(name) ? language : "English", name).ToLower());
        }
    }

    [TestMethod]
    [DynamicData(nameof(Languages))]
    public async Task VersionIsTranslated(string language)
    {
        var driver = await LoadGameAsync(language, "");

        foreach (var word in Load(language).Elements("template").Last(t => Name(t) == "version_cmd").Value
                     .Trim('^', '$', '(', ')').Split('|'))
        {
            string.Join(" ", await driver.SendCommandAsync(word)).ShouldContain(Text(language, "VersionTitle"), customMessage: word);
        }
    }

    [TestMethod]
    [DynamicData(nameof(Languages))]
    public async Task SavingIsACommand(string language)
    {
        var driver = await LoadGameAsync(language, "");

        foreach (var command in Load(language).Elements("template").Last(t => IsCommand(t) && Name(t) == "save").Value
                     .Split('|').Select(c => c.Trim('^', '$')).Append("save"))
        {
            string.Join(" ", await driver.SendCommandAsync(command))
                .ShouldNotContain(Text(language, "UnrecognisedCommand"), customMessage: command);
        }
    }

    // Saving compiles every function, so one that isn't valid stops every game in the language being saved
    [TestMethod]
    [DynamicData(nameof(Languages))]
    public async Task GamesCanBeSaved(string language)
    {
        var driver = await LoadGameAsync(language, "");
        driver.StartError.ShouldBeNull();

        driver.Model.Save(SaveMode.SavedGame).ShouldNotBeNullOrEmpty();
    }

    [TestMethod]
    [DataRow("player", "masculine", "il tuo")]
    [DataRow("player", "feminine", "la tua")]
    [DataRow("bob", "maleplural", "i suoi")]
    [DataRow("bob", "namedfemale", "la sua")]
    [DataRow("them", "femaleplural", "le loro")]
    public async Task ItalianPossessives(string owner, string type, string expected)
    {
        var driver = await LoadGameAsync("Italiano", $"""
            <object name="bob"><inherit name="editor_object"/><inherit name="namedmale"/></object>
            <object name="them"><inherit name="editor_object"/><inherit name="maleplural"/></object>
            <object name="thing"><inherit name="editor_object"/><inherit name="{type}"/></object>
            <command name="whose"><pattern>whose</pattern><script>msg (Possessive({owner}, thing))</script></command>
            """);
        driver.StartError.ShouldBeNull();

        (await driver.SendCommandAsync("whose")).Skip(1).ShouldBe([expected]);
    }

    // The garment's name has a word in it that also separates the objects of "take (something) from (something)"
    [TestMethod]
    [DataRow("English", "remove", "shirt out of time")]
    [DataRow("Espanol", "quitar", "camisa de dormir")]
    [DataRow("Francais", "enlever", "chemise de nuit")]
    [DataRow("Italiano", "togli", "scarpe da ballo")]
    [DataRow("Portugues", "tirar", "camisa de dormir")]
    [DataRow("Portugues-Portugal", "tirar", "camisa de dormir")]
    [DataRow("Romana", "scoți", "pantofi din piele")]
    public async Task ClothesNamedLikeRemovingFromCanBeRemoved(string language, string verb, string alias)
    {
        var driver = await LoadGameAsync(language, $"""
            <object name="thing">
              <inherit name="editor_object"/><feature_wearable/><inherit name="wearable"/><alias>{alias}</alias>
            </object>
            <command name="dress"><pattern>dress</pattern><script>WearGarment (thing)</script></command>
            """);
        driver.StartError.ShouldBeNull();
        var thing = driver.Model.Elements.Get(ElementType.Object, "thing");
        await driver.SendCommandAsync("dress");
        thing.Fields.GetAsType<bool>("worn").ShouldBeTrue();
        var expected = await driver.Model.Template.GetDynamicTextAsync("RemoveSuccessful", thing);

        (await driver.SendCommandAsync($"{verb} {alias}")).Skip(1).ShouldBe([expected]);

        thing.Fields.GetAsType<bool>("worn").ShouldBeFalse();
    }

    // A language's own types for an object's gender have to set the "(worn)" shown after its name too
    [TestMethod]
    [DataRow("Francais", "feminine", "portée")]
    [DataRow("Italiano", "feminine", "indossata")]
    [DataRow("Greek", "feminineplural", "φορέθηκαν")]
    [DataRow("Portugues", "feminine", "vestida")]
    [DataRow("Portugues-Portugal", "feminineplural", "vestidas")]
    [DataRow("Romana", "feminin", "purtată")]
    [DataRow("Russian", "skl14", "надета")]
    public async Task WornAgreesWithGender(string language, string type, string expected)
    {
        var driver = await LoadGameAsync(language, $"""
            <object name="thing">
              <inherit name="editor_object"/><inherit name="{type}"/><feature_wearable/><inherit name="wearable"/>
              <alias>xyz</alias>
            </object>
            <command name="dress"><pattern>dress</pattern><script>WearGarment (thing)
              msg (GetDisplayName(thing))</script></command>
            """);
        driver.StartError.ShouldBeNull();

        (await driver.SendCommandAsync("dress")).Last().ShouldEndWith($"xyz ({expected})");
    }

    // Every verb for putting clothes on and taking them off, and the replies when that can't be done
    [TestMethod]
    [DynamicData(nameof(Languages))]
    public async Task ClothesCanBeWornAndRemoved(string language)
    {
        const string garment = "<inherit name=\"editor_object\"/><feature_wearable/><inherit name=\"wearable\"/>";
        var driver = await LoadGameAsync(language, $"""
            <object name="thing">{garment}<alias>xyz</alias></object>
            <object name="stuck">{garment}<alias>qqq</alias><removeable type="boolean">false</removeable></object>
            """);
        driver.StartError.ShouldBeNull();
        var player = driver.Model.Elements.Get(ElementType.Object, "player");
        var thing = driver.Model.Elements.Get(ElementType.Object, "thing");
        var stuck = driver.Model.Elements.Get(ElementType.Object, "stuck");
        var wear = Verbs("wear");
        var remove = Verbs("remove");
        var problems = new List<string>();

        await Expect(wear[0], "xyz", thing, "CannotWearIfNotHeld");
        thing.Parent = player;
        stuck.Parent = player;
        await Expect(remove[0], "xyz", thing, "CannotRemoveIfNotWearing");
        for (var i = 0; i < Math.Max(wear.Count, remove.Count); i++)
        {
            await Expect(wear[i % wear.Count], "xyz", thing, "WearSuccessful");
            await Expect(wear[i % wear.Count], "xyz", thing, "AlreadyWearing");
            await Expect(remove[i % remove.Count], "xyz", thing, "RemoveSuccessful");
        }
        await Expect(wear[0], "qqq", stuck, "WearSuccessful");
        await Expect(remove[0], "qqq", stuck, "NotRemovable");

        problems.ShouldBeEmpty();

        List<string> Verbs(string name) => Load(language).Elements("verbtemplate")
            .Where(v => Name(v) == name).Select(v => v.Value).ToList();

        async Task Expect(string verb, string alias, Element obj, string template)
        {
            var command = verb.Contains("#object#") ? verb.Replace("#object#", alias) : $"{verb} {alias}";
            var expected = await driver.Model.Template.GetDynamicTextAsync(template, obj);
            var reply = string.Join(" / ", (await driver.SendCommandAsync(command)).Skip(1));
            if (reply != expected) problems.Add($"{command}: \"{reply}\", not \"{expected}\"");
        }
    }

    [TestMethod]
    [DynamicData(nameof(Languages))]
    public void CommandsCaptureTheSameNamesAsInEnglish(string language)
    {
        var english = Load("English").Elements("template").Where(IsCommand).ToDictionary(Name, Groups);

        foreach (var command in Load(language).Elements("template").Where(IsCommand))
        {
            if (english.TryGetValue(Name(command), out var groups))
            {
                Groups(command).ShouldBe(groups, $"{Name(command)}: {command.Value}");
            }
        }

        static string Groups(XElement e) => string.Join(",", new Regex(e.Value).GetGroupNames()
            .Where(n => !char.IsDigit(n[0])).Order());
    }

    [TestMethod]
    [DynamicData(nameof(Languages))]
    public async Task EveryDirectionCanBeTyped(string language)
    {
        var typeNames = new Dictionary<string, string>
        {
            ["NW"] = "northwest", ["N"] = "north", ["NE"] = "northeast", ["W"] = "west", ["E"] = "east",
            ["SW"] = "southwest", ["S"] = "south", ["SE"] = "southeast",
            ["Up"] = "up", ["Down"] = "down", ["In"] = "in", ["Out"] = "out"
        };
        // The editor saves a direction's name on the exit too
        var driver = await LoadGameAsync(language, string.Concat(Directions.Select(
            d => $"<exit alias=\"{Text(language, "Compass" + d)}\" to=\"to{d}\"><inherit name=\"{typeNames[d]}direction\"/></exit>")));
        driver.StartError.ShouldBeNull();
        var player = driver.Model.Elements.Get(ElementType.Object, "player");
        var room = driver.Model.Elements.Get(ElementType.Object, "room");

        var problems = new List<string>();
        foreach (var direction in Directions)
        {
            foreach (var template in new[] { "Compass" + direction, "Compass" + direction + "Short" })
            {
                var typed = Text(language, template);
                if (typed == "") continue;
                player.Parent = room;
                var reply = await driver.SendCommandAsync(typed);
                var reached = player.Parent?.Name;
                // In Russian, "в" is both "in" and short for east
                if (language == "Russian" && typed == "в" && reached == "room") continue;
                if (reached != "to" + direction) problems.Add($"{template} \"{typed}\" went to {reached}: {string.Join(" / ", reply)}");
            }
        }

        problems.ShouldBeEmpty();
    }

    // Clicking a verb on an object sends the verb's text and the object's name as a command
    [TestMethod]
    [DynamicData(nameof(Languages))]
    public async Task DisplayVerbsAreUnderstood(string language)
    {
        string[] verbs = ["LookAt", "Take", "Drop", "Use", "SpeakTo", "Open", "Close", "SwitchOn", "SwitchOff",
            "Eat", "Wear", "Remove"];
        var driver = await LoadGameAsync(language,
            "<object name=\"thing\"><inherit name=\"editor_object\"/><alias>xyz</alias></object>");
        driver.StartError.ShouldBeNull();

        var problems = new List<string>();
        foreach (var verb in verbs)
        {
            var command = Text(language, verb) + " xyz";
            var reply = (await driver.SendCommandAsync(command)).Skip(1).ToList();
            if (reply.Count == 0 || reply.Contains(Text(language, "UnrecognisedCommand")))
            {
                problems.Add($"{verb}: {command}: {string.Join(" / ", reply)}");
            }
        }

        problems.ShouldBeEmpty();
    }

    [TestMethod]
    // A direction that's also the start or end of another word
    [DataRow("Esperanto", "iru norden", "toN")]
    [DataRow("Esperanto", "orient", "toE")]
    [DataRow("Esperanto", "iru en", "room")]
    public async Task DirectionForms(string language, string command, string expected)
    {
        var driver = await LoadGameAsync(language, $"""
            <exit alias="{Text(language, "CompassN")}" to="toN"><inherit name="northdirection"/></exit>
            <exit alias="{Text(language, "CompassE")}" to="toE"><inherit name="eastdirection"/></exit>
            """);

        await driver.SendCommandAsync(command);

        driver.Model.Elements.Get(ElementType.Object, "player").Parent?.Name.ShouldBe(expected);
    }

    [TestMethod]
    [DataRow("Norsk", "gi rød ball", "Du kan ikke gi det.")]
    [DataRow("Norsk", "gi rød ball til bob", "Han vil ikke ha det.")]
    [DataRow("Deutsch", "bitte bob zu gehen", "Es passiert nichts.")]
    [DataRow("Deutsch", "bitte bob, das Buch zu nehmen", "Es passiert nichts.")]
    [DataRow("Espanol", "dar rød ball a bob", "El bob no lo quiere.")]
    [DataRow("Italiano", "indossa hat", "Indossi un hat.")]
    [DataRow("Nederlands", "kijk in box", "Erin zie je een coin.")]
    [DataRow("Portugues", "olha nos box", "Isso contém um coin.")]
    [DataRow("Greek", "κοίτα μέσα στα box", "Το box έχει μέσα ένα coin.")]
    [DataRow("Francais", "regarder à l'intérieur de l'box", "Il/elle contient un coin.")]
    [DataRow("Esperanto", "petu bob, ke li iru", "Nenio okazas.")]
    [DataRow("Francais", "demander à bob de partir", "Il ne fait rien.")]
    [DataRow("Francais", "dire à bob d'attendre", "Il ne fait rien.")]
    [DataRow("Icelandic", "biðja bob um að fara", "Ekkert gerist.")]
    [DataRow("Nederlands", "vraag bob om te gaan", "Er gebeurt niets.")]
    [DataRow("Nederlands", "vraag bob naar het weer", "Je krijgt geen antwoord.")]
    [DataRow("Nederlands", "vertel bob over het weer", "Je krijgt geen antwoord.")]
    [DataRow("Nederlands", "geef rød ball aan bob", "Hij wil het niet.")]
    [DataRow("Nederlands", "geef rød ball", "Je kan het niet geven.")]
    [DataRow("Nederlands", "gebruik rød ball met box", "Je kan het zo niet gebruiken.")]
    [DataRow("Nederlands", "haal coin uit box", "Je kan het niet pakken.")]
    [DataRow("Greek", "χτύπα στο box", "Δεν μπορείς να χτυπήσεις εκεί.")]
    [DataRow("Nederlands", "pak box op", "Je kan het niet pakken.")]
    [DataRow("Nederlands", "laat hat vallen", "Je laat het vallen.")]
    [DataRow("Nederlands", "doe box open", "Het is al open.")]
    [DataRow("Nederlands", "doe rød ball dicht", "Je kan het niet dicht doen.")]
    [DataRow("Nederlands", "doe box op slot", "Je kan het niet op slot doen.")]
    [DataRow("Nederlands", "haal box van het slot", "Je kan het niet openen.")]
    [DataRow("Nederlands", "zet box aan", "Je kan het niet aanzetten.")]
    [DataRow("Nederlands", "doe box uit", "Je kan het niet uitzetten.")]
    [DataRow("Nederlands", "vraag bob om de deur te openen", "Er gebeurt niets.")]
    [DataRow("Nederlands", "vraag bob om naar huis te gaan", "Er gebeurt niets.")]
    [DataRow("Nederlands", "vertel bob dat het over is", "Er gebeurt niets.")]
    [DataRow("Nederlands", "vraag bob naar de weg naar huis", "Je krijgt geen antwoord.")]
    [DataRow("Nederlands", "pak foto van oma op", "Je kan het niet pakken.")]
    [DataRow("Russian", "попросить bob помочь", "Ничего не происходит.")]
    [DataRow("Espanol", "entrar al box", "No puedes entrar en el box.")]
    [DataRow("Francais", "dire à bob d'accord", "Il ne répond pas.")]
    [DataRow("Norsk", "be bob om å gå", "Det skjer ingenting.")]
    [DataRow("Portugues", "pedir a bob para sair", "Nada acontece.")]
    [DataRow("Portugues-Portugal", "dizer a bob para sair", "Não acontece nada.")]
    [DataRow("Romana", "îi spui lui bob să plece", "Nu se întâmplă nimic.")]
    [DataRow("Romana", "îl rogi pe bob să plece", "Nu se întâmplă nimic.")]
    [DataRow("Russian", "попросить bob уйти", "Ничего не происходит.")]
    [DataRow("Russian", "сказать bob, чтобы ушел", "Ничего не происходит.")]
    public async Task CommandReplies(string language, string command, string expected)
    {
        var driver = await LoadGameAsync(language, """
            <object name="guard_1"><inherit name="editor_object"/><inherit name="namedmale"/><alias>bob</alias></object>
            <object name="ball_1"><inherit name="editor_object"/><alias>rød ball</alias></object>
            <object name="hat_1"><inherit name="editor_object"/><feature_wearable/><inherit name="wearable"/><alias>hat</alias></object>
            <object name="photo_1"><inherit name="editor_object"/><alias>foto van oma</alias></object>
            <object name="box_1">
              <inherit name="editor_object"/><inherit name="container_open"/><alias>box</alias>
              <object name="coin_1"><inherit name="editor_object"/><alias>coin</alias></object>
            </object>
            """);
        var player = driver.Model.Elements.Get(ElementType.Object, "player");
        foreach (var name in new[] { "ball_1", "hat_1" })
        {
            driver.Model.Elements.Get(ElementType.Object, name).Parent = player;
        }

        (await driver.SendCommandAsync(command)).Skip(1).ShouldBe([expected]);
    }
}
