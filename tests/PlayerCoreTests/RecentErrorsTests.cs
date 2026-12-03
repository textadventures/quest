using QuestViva.Engine;
using QuestViva.PlayerCore;

namespace QuestViva.PlayerCoreTests;

[TestClass]
public class RecentErrorsTests
{
    [TestMethod]
    public void KeepsErrorsInOrder()
    {
        var errors = new RecentErrors();
        errors.Add(new RuntimeError("first"));
        errors.Add(new RuntimeError("second", Element: "room", Attribute: "enter"));

        var all = errors.ToArray();
        Assert.HasCount(2, all);
        Assert.AreEqual("first", all[0].Message);
        Assert.AreEqual("second", all[1].Message);
        Assert.AreEqual("room", all[1].Element);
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

        CollectionAssert.AreEqual(new[] { "error 3", "error 4", "error 5" },
            errors.ToArray().Select(e => e.Message).ToArray());
        Assert.AreEqual(5, errors.Total);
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
