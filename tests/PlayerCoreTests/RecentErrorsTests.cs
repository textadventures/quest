using QuestViva.Engine;
using QuestViva.PlayerCore;

namespace QuestViva.PlayerCoreTests;

[TestClass]
public class RecentErrorsTests
{
    private static string[] Messages(RecentErrors errors) => errors.ToArray().Select(e => e.Message).ToArray();

    [TestMethod]
    public void KeepsErrorsInOrder()
    {
        var errors = new RecentErrors();
        errors.Add(new RuntimeError("first"));
        errors.Add(new RuntimeError("second"));

        CollectionAssert.AreEqual(new[] { "first", "second" }, Messages(errors));
        Assert.AreEqual(2, errors.Total);
    }

    [TestMethod]
    public void DropsTheOldestOnceFull()
    {
        var errors = new RecentErrors(3);
        for (var i = 1; i <= 5; i++)
        {
            errors.Add(new RuntimeError($"error {i}"));
        }

        CollectionAssert.AreEqual(new[] { "error 3", "error 4", "error 5" }, Messages(errors));
        Assert.AreEqual(5, errors.Total);
    }

    [TestMethod]
    public void LocatingALoggedError_ReplacesIt()
    {
        var errors = new RecentErrors();
        errors.Add(new RuntimeError("bad"));
        errors.Locate(new RuntimeError("bad", Element: "room", Attribute: "enter"));

        var all = errors.ToArray();
        Assert.HasCount(1, all);
        Assert.AreEqual("room", all[0].Element);
        Assert.AreEqual(1, errors.Total);
    }

    [TestMethod]
    public void LocatingAnErrorThatWasntLogged_AddsIt()
    {
        var errors = new RecentErrors();
        errors.Add(new RuntimeError("other"));
        errors.Locate(new RuntimeError("bad", Element: "room"));

        CollectionAssert.AreEqual(new[] { "other", "bad" }, Messages(errors));
        Assert.AreEqual(2, errors.Total);
    }

    [TestMethod]
    public void LocatingReplacesTheLatestMatch_AndLeavesEarlierErrorsAlone()
    {
        var errors = new RecentErrors();
        // Logged while handling a command: never located.
        errors.Add(new RuntimeError("bad"));
        errors.Add(new RuntimeError("bad"));
        errors.Locate(new RuntimeError("bad", Element: "room"));
        // The first "bad" isn't waiting any more, so this is a new error.
        errors.Locate(new RuntimeError("bad", Element: "hall"));

        CollectionAssert.AreEqual(new string?[] { null, "room", "hall" },
            errors.ToArray().Select(e => e.Element).ToArray());
        Assert.AreEqual(3, errors.Total);
    }

    [TestMethod]
    public void ClearEmptiesTheListAndCount()
    {
        var errors = new RecentErrors();
        errors.Add(new RuntimeError("error"));
        errors.Clear();

        Assert.IsEmpty(errors.ToArray());
        Assert.AreEqual(0, errors.Total);
    }

    [TestMethod]
    public void CapacityMustBePositive()
    {
        Assert.ThrowsExactly<ArgumentOutOfRangeException>(() => new RecentErrors(0));
    }
}
