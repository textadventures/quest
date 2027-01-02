using Shouldly;

namespace QuestViva.EngineTests;

// English.aslx's ToWords (#2400): hyphenated compound tens, "one thousand" rather than
// "ten hundred", and numbers outside the range keeping their sign.
[TestClass]
public class ToWordsTests
{
    private static async Task<string> ToWords(int number)
    {
        var driver = await GameDriver.LoadAsync("towordstest.aslx");
        driver.StartError.ShouldBeNull();
        // The output starts with the echoed command.
        return (await driver.SendCommandAsync($"eval ToWords({number})")).Last();
    }

    [TestMethod]
    [DataRow(0, "zero")]
    [DataRow(7, "seven")]
    [DataRow(13, "thirteen")]
    [DataRow(20, "twenty")]
    [DataRow(21, "twenty-one")]
    [DataRow(35, "thirty-five")]
    [DataRow(99, "ninety-nine")]
    [DataRow(100, "one hundred")]
    [DataRow(101, "one hundred and one")]
    [DataRow(115, "one hundred and fifteen")]
    [DataRow(240, "two hundred and forty")]
    [DataRow(999, "nine hundred and ninety-nine")]
    [DataRow(1000, "one thousand")]
    [DataRow(1001, "one thousand and one")]
    [DataRow(1042, "one thousand and forty-two")]
    [DataRow(1100, "one thousand one hundred")]
    [DataRow(1999, "one thousand nine hundred and ninety-nine")]
    public async Task InRange(int number, string expected)
    {
        (await ToWords(number)).ShouldBe(expected);
    }

    [TestMethod]
    [DataRow(-1, "minus one")]
    [DataRow(-21, "minus twenty-one")]
    [DataRow(-1000, "minus one thousand")]
    [DataRow(-1999, "minus one thousand nine hundred and ninety-nine")]
    public async Task Negative(int number, string expected)
    {
        (await ToWords(number)).ShouldBe(expected);
    }

    [TestMethod]
    [DataRow(2000, "2000")]
    [DataRow(12345, "12345")]
    [DataRow(-2000, "-2000")]
    [DataRow(-12345, "-12345")]
    public async Task OutOfRangeReturnsDigits(int number, string expected)
    {
        (await ToWords(number)).ShouldBe(expected);
    }
}
