using Shouldly;

namespace QuestViva.EngineTests;

// Francais.aslx's Conjugate, WriteVerb and the templates that use them (#2072). Templates pass
// verbs in the infinitive and get the form that agrees with the subject's gender attribute.
[TestClass]
public class FrenchConjugateTests
{
    private static async Task<string> Eval(string expression)
    {
        var driver = await GameDriver.LoadAsync("frenchconjugatetest.aslx");
        driver.StartError.ShouldBeNull();
        // The output starts with the echoed command.
        return (await driver.SendCommandAsync("eval " + expression)).Last();
    }

    [TestMethod]
    [DataRow("pierre", "être", "est")]
    [DataRow("marie", "avoir", "a")]
    [DataRow("soeurs", "être", "sont")]
    [DataRow("pommes", "contenir", "contiennent")]
    [DataRow("player", "pouvoir", "pouvez")]
    [DataRow("narrateur", "être", "suis")]
    [DataRow("groupe", "faire", "faisons")]
    [DataRow("coffre", "répondre", "répond")]
    public async Task IrregularVerbs(string obj, string verb, string expected)
    {
        (await Eval($"Conjugate({obj}, \"{verb}\")")).ShouldBe(expected);
    }

    [TestMethod]
    [DataRow("pierre", "parler", "parle")]
    [DataRow("soeurs", "parler", "parlent")]
    [DataRow("player", "porter", "portez")]
    [DataRow("groupe", "manger", "mangeons")]
    [DataRow("groupe", "commencer", "commençons")]
    [DataRow("narrateur", "retirer", "retire")]
    public async Task RegularErVerbs(string obj, string verb, string expected)
    {
        (await Eval($"Conjugate({obj}, \"{verb}\")")).ShouldBe(expected);
    }

    [TestMethod]
    public async Task WriteVerbElidesJe()
    {
        (await Eval("WriteVerb(narrateur, \"avoir\")")).ShouldBe("J'ai");
        (await Eval("WriteVerb(narrateur, \"pouvoir\")")).ShouldBe("Je peux");
    }

    [TestMethod]
    public async Task WriteVerbNegativeElidesNe()
    {
        (await Eval("WriteVerbNegative(marie, \"être\")")).ShouldBe("Elle n'est");
        (await Eval("WriteVerbNegative(pierre, \"dire\")")).ShouldBe("Il ne dit");
    }

    [TestMethod]
    [DataRow("pierre", "Il ne dit rien.")]
    [DataRow("soeurs", "Elles ne disent rien.")]
    public async Task DefaultSpeakTo(string obj, string expected)
    {
        (await Eval($"DynamicTemplate(\"DefaultSpeakTo\", {obj})")).ShouldBe(expected);
    }

    [TestMethod]
    public async Task SpeakToCommand()
    {
        var driver = await GameDriver.LoadAsync("frenchconjugatetest.aslx");
        string.Join("\n", await driver.SendCommandAsync("parler à soeurs")).ShouldContain("Elles ne disent rien.");
    }

    [TestMethod]
    public async Task DefaultAskAndTell()
    {
        (await Eval("DynamicTemplate(\"DefaultAsk\", marie)")).ShouldBe("Elle ne répond pas.");
        (await Eval("DynamicTemplate(\"DefaultTell\", soeurs)")).ShouldBe("Elles ne répondent pas.");
    }

    [TestMethod]
    public async Task DefaultGive()
    {
        (await Eval("DynamicTemplate(\"DefaultGive\", soeurs, pommes)")).ShouldBe("Elles ne les veulent pas.");
    }

    [TestMethod]
    public async Task ObjectContains()
    {
        (await Eval("DynamicTemplate(\"ObjectContains\", sacs)")).ShouldBe("Ils contiennent");
    }

    [TestMethod]
    [DataRow("coffre", "Il est fermé.")]
    [DataRow("boite", "Elle est fermée.")]
    [DataRow("boites", "Elles sont fermées.")]
    public async Task LookInClosed(string obj, string expected)
    {
        (await Eval($"DynamicTemplate(\"LookInClosed\", {obj})")).ShouldBe(expected);
    }

    [TestMethod]
    public async Task LookInEmpty()
    {
        (await Eval("DynamicTemplate(\"LookInEmpty\", sacs)")).ShouldBe("Ils sont vides.");
    }

    [TestMethod]
    public async Task DefaultTellTo()
    {
        (await Eval("DynamicTemplate(\"DefaultTellTo\", marie)")).ShouldBe("Elle ne fait rien.");
    }

    // Templates English.aslx used to supply, which came out as "Vous can't put le there."
    [TestMethod]
    [DataRow("ObjectCannotBeStored", "Vous ne pouvez pas le mettre là.")]
    [DataRow("WearSuccessful", "Vous le mettez.")]
    [DataRow("WearUnsuccessful", "Vous ne pouvez pas le porter.")]
    [DataRow("CannotWearIfNotHeld", "Vous devez d'abord le prendre pour pouvoir le mettre.")]
    [DataRow("AlreadyWearing", "Vous le portez déjà.")]
    [DataRow("CannotRemoveIfNotWearing", "Vous ne le portez pas.")]
    [DataRow("NotRemovable", "Vous ne pouvez pas le retirer !")]
    [DataRow("RemoveSuccessful", "Vous le retirez.")]
    [DataRow("CannotWearOver", "Vous ne pouvez pas porter ça par-dessus un chapeau.")]
    [DataRow("DefaultLookIn", "Vous ne pouvez pas voir à l'intérieur.")]
    [DataRow("DefaultEnter", "Vous ne pouvez pas y entrer.")]
    public async Task PlayerTemplates(string template, string expected)
    {
        (await Eval($"DynamicTemplate(\"{template}\", chapeau)")).ShouldBe(expected);
    }
}
