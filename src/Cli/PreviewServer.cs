using System.Net;
using System.Net.NetworkInformation;
using System.Net.Sockets;
using System.Text;
using System.Text.Json;

namespace QuestViva.Cli;

// `qv preview`'s web server: WasmPlayer and a game's folder, on loopback, or with network on every
// address this computer has, so a phone on the same network can play it.
//
//   /             the player (PlayerBundle), opened as /?source=qv
//   /qv/game      which file to play, and the libraries beside it the game could include
//   /qv/events    server-sent events: "reload" when a file in the game's folder changes
//   /game/<path>  the game's folder, which the player uses as its resourceRoot
//
// wasm-player.js's source=qv boot branch is the other half. Hidden files and anything outside the
// game's folder aren't served.
internal sealed class PreviewServer : IAsyncDisposable
{
    private static readonly TimeSpan ReloadDelay = TimeSpan.FromMilliseconds(250);
    private static readonly TimeSpan KeepAliveInterval = TimeSpan.FromSeconds(20);

    private static readonly Dictionary<string, string> ContentTypes = new(StringComparer.OrdinalIgnoreCase)
    {
        [".html"] = "text/html; charset=utf-8",
        [".htm"] = "text/html; charset=utf-8",
        [".js"] = "text/javascript; charset=utf-8",
        [".mjs"] = "text/javascript; charset=utf-8",
        [".css"] = "text/css; charset=utf-8",
        [".json"] = "application/json",
        [".wasm"] = "application/wasm",
        [".aslx"] = "application/xml",
        [".xml"] = "application/xml",
        [".txt"] = "text/plain; charset=utf-8",
        [".svg"] = "image/svg+xml",
        [".png"] = "image/png",
        [".jpg"] = "image/jpeg",
        [".jpeg"] = "image/jpeg",
        [".gif"] = "image/gif",
        [".webp"] = "image/webp",
        [".ico"] = "image/x-icon",
        [".mp3"] = "audio/mpeg",
        [".wav"] = "audio/wav",
        [".ogg"] = "audio/ogg",
        [".m4a"] = "audio/mp4",
        [".mp4"] = "video/mp4",
        [".webm"] = "video/webm",
        [".woff"] = "font/woff",
        [".woff2"] = "font/woff2",
        [".ttf"] = "font/ttf",
        [".otf"] = "font/otf"
    };

    // With --host, a page opened by a network address over plain HTTP isn't a secure context, so the
    // browser hides crypto.subtle, and the .NET runtime refuses to start without it. The runtime only
    // uses it for a SHA-256 cache key, which booting the player never asks for, so a stand-in that
    // says it can't is enough. Loopback is a secure context, so it does nothing there.
    private const string InsecureContextShim =
        "<script>if (!window.isSecureContext && window.crypto && !crypto.subtle) " +
        "Object.defineProperty(crypto, 'subtle', { value: { digest: () => Promise.reject(" +
        "new Error('crypto.subtle is only available over HTTPS or on localhost')) } });</script>";

    private readonly PlayerBundle _player;
    private readonly HttpListener _listener;
    private readonly int? _seed;
    private readonly CancellationTokenSource _stopping = new();
    private readonly List<EventClient> _eventClients = [];
    private readonly Lock _lock = new();
    private readonly Task _acceptLoop;
    private FileInfo _game;
    private FileSystemWatcher? _watcher;
    private Timer? _reloadTimer;

    private PreviewServer(PlayerBundle player, FileInfo game, HttpListener listener, int port, int? seed,
        bool network)
    {
        _player = player;
        _game = game;
        _listener = listener;
        _seed = seed;
        Port = port;
        Network = network;
        Watch();
        _acceptLoop = AcceptAsync();
        _ = KeepAliveAsync();
    }

    public int Port { get; }

    // Whether other computers on the network can reach it, not just this one.
    public bool Network { get; }

    public FileInfo Game
    {
        get
        {
            lock (_lock)
            {
                return _game;
            }
        }
    }

    public string Url => UrlFor("127.0.0.1");

    // The URLs other devices can use, one for each of this computer's network addresses. Empty
    // unless it was started with network.
    public IReadOnlyList<string> NetworkUrls => Network
        ? [.. NetworkAddresses().Select(a => UrlFor(a.ToString()))]
        : [];

    private string UrlFor(string host) =>
        $"http://{host}:{Port}/?source=qv" + (_seed is { } seed ? $"&seed={seed}" : "");

    // Starts serving game on port, or with port 0 on a free one. With network, it listens on every
    // address, not just loopback.
    public static PreviewServer Start(PlayerBundle player, FileInfo game, int port = 0, int? seed = null,
        bool network = false)
    {
        if (!game.Exists)
        {
            throw new FileNotFoundException($"File not found: {game.FullName}");
        }

        // HttpListener can't pick a port itself, so with port 0 ask the OS for a free one. Something
        // else can take that port between the probe closing and the listener starting (the tests
        // start many servers at once), so then try again with another one. A port the user chose
        // fails straight away, and so does access denied (Windows without an administrator's
        // terminal), which no other port would fix.
        const int attempts = 5;
        const int accessDenied = 5; // Windows' ERROR_ACCESS_DENIED
        for (var attempt = 1; ; attempt++)
        {
            var tryPort = port == 0 ? FreePort(network) : port;
            try
            {
                var listener = Listen(tryPort, network);
                return new PreviewServer(player, game, listener, tryPort, seed, network);
            }
            catch (HttpListenerException ex) when (port == 0 && attempt < attempts && ex.ErrorCode != accessDenied)
            {
            }
            catch (HttpListenerException ex)
            {
                throw BindFailed(tryPort, chosen: port != 0, network, ex);
            }
        }
    }

    private static int FreePort(bool network)
    {
        using var probe = new TcpListener(network ? IPAddress.Any : IPAddress.Loopback, 0);
        probe.Start();
        var port = ((IPEndPoint)probe.LocalEndpoint).Port;
        probe.Stop();
        return port;
    }

    private static HttpListener Listen(int port, bool network)
    {
        var listener = new HttpListener();
        // "+" matches any host name, so the listener takes requests to every address. On Windows,
        // http.sys only allows that for an administrator or a URL reserved with netsh.
        listener.Prefixes.Add(network ? $"http://+:{port}/" : $"http://127.0.0.1:{port}/");
        try
        {
            listener.Start();
            return listener;
        }
        catch
        {
            listener.Close();
            throw;
        }
    }

    private static IOException BindFailed(int port, bool chosen, bool network, HttpListenerException ex)
    {
        // A port the OS picked changes every run, so reserving it wouldn't help next time: then the
        // hint is to reserve a port and always use it.
        var hint = !network || !OperatingSystem.IsWindows() ? ""
            : chosen
                ? $" On Windows, serving to the network needs an administrator's terminal, or a URL reserved " +
                  $"once with: netsh http add urlacl url=http://+:{port}/ user=%USERNAME%"
                : " On Windows, serving to the network needs an administrator's terminal, or a URL reserved " +
                  "once with: netsh http add urlacl url=http://+:<port>/ user=%USERNAME% and then --port <port>";
        return new IOException($"Couldn't serve on port {port}: {ex.Message.TrimEnd('.')}.{hint}", ex);
    }

    // This computer's IPv4 addresses on networks that are up, other than loopback and link-local
    // ones, which another device couldn't use.
    private static IEnumerable<IPAddress> NetworkAddresses()
    {
        NetworkInterface[] interfaces;
        try
        {
            interfaces = NetworkInterface.GetAllNetworkInterfaces();
        }
        catch (NetworkInformationException)
        {
            return [];
        }

        return interfaces
            .Where(i => i.OperationalStatus == OperationalStatus.Up &&
                        i.NetworkInterfaceType != NetworkInterfaceType.Loopback)
            .SelectMany(i => i.GetIPProperties().UnicastAddresses)
            .Select(a => a.Address)
            .Where(a => a.AddressFamily == AddressFamily.InterNetwork && !IPAddress.IsLoopback(a) &&
                        !a.ToString().StartsWith("169.254.", StringComparison.Ordinal))
            .Distinct();
    }

    // Switches to another game. Open pages reload to play it.
    public void SetGame(FileInfo game)
    {
        lock (_lock)
        {
            if (string.Equals(game.FullName, _game.FullName, StringComparison.Ordinal))
            {
                return;
            }

            _game = game;
        }

        Watch();
        SendReload();
    }

    public async ValueTask DisposeAsync()
    {
        await _stopping.CancelAsync();
        _watcher?.Dispose();
        _reloadTimer?.Dispose();
        lock (_lock)
        {
            foreach (var client in _eventClients)
            {
                client.Response.Abort();
            }

            _eventClients.Clear();
        }

        // Close, not Stop then Close: on Linux and macOS, HttpListener unregisters its prefixes again
        // on a Close after a Stop, by port, so if another listener has been given this port since,
        // it's that one's prefix that goes.
        _listener.Close();
        try
        {
            await _acceptLoop;
        }
        catch (Exception ex) when (ex is ObjectDisposedException or HttpListenerException or OperationCanceledException)
        {
        }
    }

    private void Watch()
    {
        _watcher?.Dispose();
        var game = Game;
        var watcher = new FileSystemWatcher(game.DirectoryName!)
        {
            IncludeSubdirectories = true,
            NotifyFilter = NotifyFilters.FileName | NotifyFilters.DirectoryName | NotifyFilters.LastWrite |
                           NotifyFilters.Size
        };
        watcher.Changed += OnFileChanged;
        watcher.Created += OnFileChanged;
        watcher.Deleted += OnFileChanged;
        watcher.Renamed += OnFileChanged;
        watcher.EnableRaisingEvents = true;
        _watcher = watcher;
    }

    private void OnFileChanged(object sender, FileSystemEventArgs e)
    {
        var name = Path.GetFileName(e.FullPath);
        var relative = e.Name ?? name;
        // Hidden files (.git, editor swap files), temporary files, and published .quest output -
        // qv publish writes one beside the game - don't change the game being previewed.
        if (relative.Split('/', '\\').Any(s => s.StartsWith('.')) ||
            name.EndsWith(".tmp", StringComparison.OrdinalIgnoreCase) ||
            name.EndsWith('~') ||
            (name.EndsWith(".quest", StringComparison.OrdinalIgnoreCase) &&
             !string.Equals(name, Game.Name, StringComparison.Ordinal)))
        {
            return;
        }

        // An editor saving a file raises several events; reload once they've settled.
        lock (_lock)
        {
            _reloadTimer?.Dispose();
            _reloadTimer = new Timer(_ => SendReload(), null, ReloadDelay, Timeout.InfiniteTimeSpan);
        }
    }

    private void SendReload() => Broadcast("event: reload\ndata: \n\n");

    private void Broadcast(string message)
    {
        var bytes = Encoding.UTF8.GetBytes(message);
        List<EventClient> clients;
        lock (_lock)
        {
            clients = [.. _eventClients];
        }

        foreach (var client in clients)
        {
            try
            {
                lock (client.WriteLock)
                {
                    client.Response.OutputStream.Write(bytes);
                    client.Response.OutputStream.Flush();
                }
            }
            catch (Exception ex) when (ex is IOException or HttpListenerException or ObjectDisposedException
                                           or InvalidOperationException)
            {
                // The page went away.
                lock (_lock)
                {
                    _eventClients.Remove(client);
                }
            }
        }
    }

    // A comment line now and then, so a page that has gone is noticed and dropped.
    private async Task KeepAliveAsync()
    {
        try
        {
            while (!_stopping.IsCancellationRequested)
            {
                await Task.Delay(KeepAliveInterval, _stopping.Token);
                Broadcast(": keep-alive\n\n");
            }
        }
        catch (OperationCanceledException)
        {
        }
    }

    private async Task AcceptAsync()
    {
        while (!_stopping.IsCancellationRequested)
        {
            HttpListenerContext context;
            try
            {
                context = await _listener.GetContextAsync();
            }
            catch (Exception ex) when (ex is ObjectDisposedException or HttpListenerException or InvalidOperationException)
            {
                return;
            }

            _ = Task.Run(() => Handle(context));
        }
    }

    private void Handle(HttpListenerContext context)
    {
        var response = context.Response;
        try
        {
            var path = context.Request.Url?.AbsolutePath ?? "/";
            if (context.Request.HttpMethod is not ("GET" or "HEAD"))
            {
                Send(response, 405, "text/plain", "Only GET is supported."u8.ToArray());
            }
            else if (path == "/qv/events")
            {
                response.StatusCode = 200;
                response.ContentType = "text/event-stream";
                response.Headers["Cache-Control"] = "no-store";
                response.SendChunked = true;
                // Added before ": connected" is sent, so a reload sent once the page has seen it reaches
                // the page. The write lock keeps that reload from being written in the middle of it.
                var client = new EventClient(response);
                lock (client.WriteLock)
                {
                    lock (_lock)
                    {
                        _eventClients.Add(client);
                    }

                    response.OutputStream.Write(": connected\n\n"u8);
                    response.OutputStream.Flush();
                }

                // Left open: Broadcast writes to it until the page goes away.
                return;
            }
            else if (path == "/qv/game")
            {
                Send(response, 200, "application/json", JsonSerializer.SerializeToUtf8Bytes(GameInfo()));
            }
            else if (path.StartsWith("/game/", StringComparison.Ordinal))
            {
                var bytes = ReadGameFile(Uri.UnescapeDataString(path["/game/".Length..]));
                if (bytes == null)
                {
                    Send(response, 404, "text/plain", "Not found."u8.ToArray());
                }
                else
                {
                    Send(response, 200, ContentType(path), bytes);
                }
            }
            else
            {
                var relative = path == "/" ? "index.html" : Uri.UnescapeDataString(path.TrimStart('/'));
                var bytes = _player.Read(relative);
                if (bytes != null && Network && relative == "index.html")
                {
                    bytes = WithShim(bytes);
                }

                if (bytes == null)
                {
                    Send(response, 404, "text/plain", "Not found."u8.ToArray());
                }
                else
                {
                    Send(response, 200, ContentType(relative), bytes);
                }
            }
        }
        catch (Exception ex) when (ex is IOException or HttpListenerException or ObjectDisposedException
                                       or InvalidOperationException)
        {
            // The page went away mid-response.
        }

        try
        {
            response.Close();
        }
        catch (Exception ex) when (ex is IOException or HttpListenerException or ObjectDisposedException
                                       or InvalidOperationException)
        {
        }
    }

    private static byte[] WithShim(byte[] page)
    {
        // First thing in <head>, so it runs before the player's scripts start the runtime.
        var html = Encoding.UTF8.GetString(page);
        var head = html.IndexOf("<head>", StringComparison.OrdinalIgnoreCase);
        html = head < 0 ? InsecureContextShim + html : html.Insert(head + "<head>".Length, InsecureContextShim);
        return Encoding.UTF8.GetBytes(html);
    }

    private object GameInfo()
    {
        var game = Game;
        // Every .aslx or .xml beside the game is a library it could include, as in the Editor.
        var libraries = game.Directory!.EnumerateFiles()
            .Where(f => f.Name != game.Name && !f.Name.StartsWith('.') &&
                        (f.Extension.Equals(".aslx", StringComparison.OrdinalIgnoreCase) ||
                         f.Extension.Equals(".xml", StringComparison.OrdinalIgnoreCase)))
            .Select(f => f.Name)
            .Order(StringComparer.Ordinal)
            .ToList();
        return new { file = game.Name, libraries };
    }

    private byte[]? ReadGameFile(string relative)
    {
        var folder = Path.GetFullPath(Game.DirectoryName!) + Path.DirectorySeparatorChar;
        if (relative.Split('/', '\\').Any(s => s.Length == 0 || s.StartsWith('.')))
        {
            return null;
        }

        var full = Path.GetFullPath(Path.Combine(folder, relative));
        return full.StartsWith(folder, StringComparison.Ordinal) && File.Exists(full) ? File.ReadAllBytes(full) : null;
    }

    private static string ContentType(string path) =>
        ContentTypes.GetValueOrDefault(Path.GetExtension(path), "application/octet-stream");

    private static void Send(HttpListenerResponse response, int status, string contentType, byte[] body)
    {
        response.StatusCode = status;
        response.ContentType = contentType;
        // Everything is local and may change between reloads.
        response.Headers["Cache-Control"] = "no-store";
        response.ContentLength64 = body.Length;
        response.OutputStream.Write(body);
    }

    // A page's event stream. Its writes take WriteLock, so a reload, a keep-alive and the first
    // comment never interleave on the stream.
    private sealed class EventClient(HttpListenerResponse response)
    {
        public HttpListenerResponse Response { get; } = response;
        public Lock WriteLock { get; } = new();
    }
}
