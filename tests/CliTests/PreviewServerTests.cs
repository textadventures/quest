using System.Text.Json;
using QuestViva.Cli;

namespace QuestViva.CliTests;

[TestClass]
public class PreviewServerTests
{
    private static readonly HttpClient Http = new() { Timeout = TimeSpan.FromSeconds(10) };

    private DirectoryInfo _root = null!;
    private DirectoryInfo _player = null!;
    private DirectoryInfo _gameFolder = null!;
    private PreviewServer _server = null!;

    private string Base => $"http://127.0.0.1:{_server.Port}/";

    [TestInitialize]
    public void Start()
    {
        _root = Directory.CreateDirectory(Path.Combine(Path.GetTempPath(), "qv-preview-" + Guid.NewGuid()));
        _player = _root.CreateSubdirectory("player");
        File.WriteAllText(Path.Combine(_player.FullName, "index.html"), "<html>player</html>");
        _player.CreateSubdirectory("_framework");
        File.WriteAllText(Path.Combine(_player.FullName, "_framework", "dotnet.js"), "// runtime");
        File.WriteAllText(Path.Combine(_root.FullName, "outside.txt"), "secret");

        _gameFolder = _root.CreateSubdirectory("game");
        Write("game.aslx", "<asl version=\"580\" />");
        Write("mylib.aslx", "<library />");
        Write("other.xml", "<library />");
        Write("map.png", "png");
        Write(".secret", "secret");

        _server = PreviewServer.Start(PlayerBundle.FromFolder(_player),
            new FileInfo(Path.Combine(_gameFolder.FullName, "game.aslx")), seed: 7);
    }

    [TestCleanup]
    public async Task Stop()
    {
        // Start can fail before it sets either, and that failure is the one to report.
        if (_server is not null)
        {
            await _server.DisposeAsync();
        }

        _root?.Delete(recursive: true);
    }

    private void Write(string name, string content) =>
        File.WriteAllText(Path.Combine(_gameFolder.FullName, name), content);

    private async Task<(int Status, string? Type, string Body)> GetAsync(string path)
    {
        using var response = await Http.GetAsync(Base + path);
        return ((int)response.StatusCode, response.Content.Headers.ContentType?.MediaType,
            await response.Content.ReadAsStringAsync());
    }

    [TestMethod]
    public void TheUrlBootsTheQvSourceWithTheSeed()
    {
        Assert.AreEqual($"http://127.0.0.1:{_server.Port}/?source=qv&seed=7", _server.Url);
    }

    [TestMethod]
    public void OnlyThisComputerCanReachItByDefault()
    {
        Assert.IsFalse(_server.Network);
        Assert.AreEqual(0, _server.NetworkUrls.Count);
    }

    [TestMethod]
    public async Task WithNetworkItServesOtherDevicesAndShimsCryptoSubtle()
    {
        await using var server = PreviewServer.Start(PlayerBundle.FromFolder(_player),
            new FileInfo(Path.Combine(_gameFolder.FullName, "game.aslx")), seed: 7, network: true);
        Assert.IsTrue(server.Network);
        foreach (var url in server.NetworkUrls)
        {
            Assert.IsTrue(url.StartsWith("http://", StringComparison.Ordinal), url);
            Assert.IsFalse(url.StartsWith("http://127.", StringComparison.Ordinal), url);
            StringAssert.EndsWith(url, $":{server.Port}/?source=qv&seed=7");
        }

        // Still reachable on loopback, and the player page carries the crypto.subtle stand-in that a
        // page opened by a network address over plain HTTP needs, ahead of everything else.
        var page = await Http.GetStringAsync($"http://127.0.0.1:{server.Port}/");
        StringAssert.StartsWith(page, "<script>if (!window.isSecureContext");
        StringAssert.EndsWith(page, "<html>player</html>");
        Assert.AreEqual("// runtime", await Http.GetStringAsync($"http://127.0.0.1:{server.Port}/_framework/dotnet.js"));

        // And on this computer's own network addresses, where it has any.
        if (server.NetworkUrls.Count > 0)
        {
            var root = server.NetworkUrls[0][..server.NetworkUrls[0].IndexOf("?", StringComparison.Ordinal)];
            StringAssert.Contains(await Http.GetStringAsync(root + "qv/game"), "\"file\":\"game.aslx\"");
        }
    }

    [TestMethod]
    public async Task ServesThePlayer()
    {
        Assert.AreEqual((200, "text/html", "<html>player</html>"), await GetAsync(""));
        Assert.AreEqual((200, "text/javascript", "// runtime"), await GetAsync("_framework/dotnet.js"));
        Assert.AreEqual(404, (await GetAsync("nosuch.js")).Status);
        Assert.AreEqual(404, (await GetAsync("..%2Foutside.txt")).Status);
    }

    [TestMethod]
    public async Task SaysWhichGameAndLibrariesToLoad()
    {
        var (status, type, body) = await GetAsync("qv/game");
        Assert.AreEqual(200, status);
        Assert.AreEqual("application/json", type);
        using var json = JsonDocument.Parse(body);
        Assert.AreEqual("game.aslx", json.RootElement.GetProperty("file").GetString());
        CollectionAssert.AreEqual(new[] { "mylib.aslx", "other.xml" },
            json.RootElement.GetProperty("libraries").EnumerateArray().Select(e => e.GetString()).ToList());
    }

    [TestMethod]
    public async Task ServesTheGamesFolderButNothingElse()
    {
        Assert.AreEqual((200, "image/png", "png"), await GetAsync("game/map.png"));
        Assert.AreEqual((200, "application/xml", "<asl version=\"580\" />"), await GetAsync("game/game.aslx"));
        Assert.AreEqual(404, (await GetAsync("game/.secret")).Status);
        Assert.AreEqual(404, (await GetAsync("game/..%2Foutside.txt")).Status);
        Assert.AreEqual(404, (await GetAsync("game/nosuch.png")).Status);
    }

    // Reads the event stream until a reload arrives, or returns false after the timeout.
    private async Task<bool> WaitForReloadAsync(Func<Task> action, TimeSpan timeout)
    {
        using var cancel = new CancellationTokenSource(timeout);
        using var response = await Http.GetAsync(Base + "qv/events", HttpCompletionOption.ResponseHeadersRead);
        Assert.AreEqual("text/event-stream", response.Content.Headers.ContentType?.MediaType);
        using var reader = new StreamReader(await response.Content.ReadAsStreamAsync());
        Assert.AreEqual(": connected", await reader.ReadLineAsync());

        await action();
        try
        {
            while (await reader.ReadLineAsync(cancel.Token) is { } line)
            {
                if (line == "event: reload")
                {
                    return true;
                }
            }
        }
        catch (OperationCanceledException)
        {
        }

        return false;
    }

    [TestMethod]
    public async Task EditingAFileReloads()
    {
        Assert.IsTrue(await WaitForReloadAsync(() =>
        {
            Write("game.aslx", "<asl version=\"580\"><!-- edited --></asl>");
            return Task.CompletedTask;
        }, TimeSpan.FromSeconds(10)));
    }

    [TestMethod]
    public async Task HiddenFilesAndPublishedPackagesDontReload()
    {
        // On macOS, the watcher can report Start's own fixture files a moment after it starts, and
        // under load from the tests running beside this one, that's late enough to reload here. Wait
        // until those have passed.
        for (var i = 0; i < 10 && await WaitForReloadAsync(() => Task.CompletedTask, TimeSpan.FromSeconds(1)); i++)
        {
        }

        Assert.IsFalse(await WaitForReloadAsync(() =>
        {
            Write(".notes", "x");
            Write("game.quest", "x");
            Write("game.quest.tmp", "x");
            return Task.CompletedTask;
        }, TimeSpan.FromSeconds(2)));
    }

    [TestMethod]
    public async Task SwitchingGameReloads()
    {
        Write("second.aslx", "<asl version=\"580\" />");
        Assert.IsTrue(await WaitForReloadAsync(() =>
        {
            _server.SetGame(new FileInfo(Path.Combine(_gameFolder.FullName, "second.aslx")));
            return Task.CompletedTask;
        }, TimeSpan.FromSeconds(10)));
        StringAssert.Contains((await GetAsync("qv/game")).Body, "\"file\":\"second.aslx\"");
    }
}
