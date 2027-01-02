---
title: Hosting your game
description: Put your game on your own website, on itch.io, or anywhere else that serves files - and what each option needs from your host
---

Once you've made a Quest Viva game, you'll want other people to play it. There are various ways to host it.

If you're not sure which to pick, [Publishing your game](/publishing) has a table that compares all of them.

## Upload to textadventures.co.uk

The easiest way is to put your game on [textadventures.co.uk](https://textadventures.co.uk). The **textadventures.co.uk** option in the Publish dialog does this for you. You can also upload a published `.quest` file yourself. You'll get a link that you can send to anyone, and they can play the game in their web browser.

## Publish as HTML

The easiest way to host a game yourself is to let the editor put it together with the Quest player. In the editor's **File** menu, choose **Publish…**. The dialog has two HTML options:

- **Zip with player included** (about 16 MB to download, about 40 MB unzipped). This has the full player plus your game, in `index.html`. Unzip it, and upload the folder to any static web host. Nothing is fetched from anywhere else.
- **Small HTML file**. This is one small `.html` file with your game in it. Players' browsers load the player from a CDN.
  - Your players must be able to get to the CDN ([jsDelivr](https://www.jsdelivr.com/)). The same package is also on [unpkg](https://unpkg.com/). If jsDelivr is blocked for your players, open the exported `.html` file. Find the `<base href="https://cdn.jsdelivr.net/npm/@textadventures/quest-viva-wasmplayer@...">` line. Change it to the same path on `https://unpkg.com/@textadventures/quest-viva-wasmplayer@...`.
  - The small HTML file always uses the Quest Viva version that you exported with, not the latest version. To use a newer player, export again from the editor.

Both options work on any web host, such as Netlify. You can try [Netlify Drop](https://app.netlify.com/drop) even without logging in, though you'll need to log in if you want your site to stick around.

Neither works if you open the file by double-clicking it on disk: it has to be on a website, or a simple local web server. You'll get a clear on-screen message if you try. For offline play, see the [desktop app](/download/).

### Upload to itch.io

[itch.io](https://itch.io/) hosts games that you play in the browser. The zip export is exactly what it expects.

1. Publish a **Zip with player included**. The export puts `index.html` at the top of the zip, where itch.io needs it.
2. On itch.io, make a project.
3. Set **Kind of project** to HTML.
4. Upload the zip, and mark it as playable in the browser.

itch.io has these limits for an uploaded zip: 500 MB of unzipped content, 200 MB for one file, and 1,000 files. The player uses about 40 MB and approximately 100 files. That's comfortably within the limits, so only your own images, audio and video are likely to get near them.

The small HTML file also works on itch.io. But the zip is the better choice, because a game that carries its own player carries on working even if players can't reach the CDN.

## Upload a .quest file to your own website

If you'd rather not host the player, you can upload just your `.quest` file to your own website, and let the Quest Viva player site run it.

1. Upload your `.quest` file to a public URL.
2. Go to the [Quest Viva Player site](https://play.questviva.com/player/).
3. Put the URL in the "Load from URL" box.

If that works, the game loads. The address in the browser changes to a link that you can share: `https://play.questviva.com/player/?url=<your game url>`.

The URL can also be a `.zip` file with your game in it. If the zip has a `.quest` file, the player uses that. If not, it plays the `.aslx` file, with the pictures, sounds and libraries in the zip.

You must set your website's CORS headers to let `https://play.questviva.com` get your URL. If you can't change them, publish as HTML instead, which needs no special headers.

## Host WasmPlayer yourself

The zip export above is the packaged version of this. Do it yourself if you want to serve several games from one copy of the player, or to customise the player's configuration.

1. Download the latest `WasmPlayer.zip` file from the [Quest Viva Releases page](https://github.com/textadventures/quest/releases).
2. Unzip it into a folder.
3. Add your `.quest` file to that folder.
4. Edit `quest-config.js`, and set `defaultGameUrl` to your `.quest` file.
5. Upload the full folder to your web host.

## Host WebPlayer yourself

:::caution[Removed in 6.1]
WebPlayer was removed in Quest Viva 6.1. The 6.0 version is still available and still gets bug fixes, but it won't get new features, and it can't play games saved by Quest Viva 6.1 or later.
:::

This option needs a bit more setup, and is only worth it if players mustn't download your `.quest` file. For example, some people have used it for online treasure hunts, where the `.quest` file stays on the server, so players can't look inside it. See the separate [WebPlayer](/publishing/webplayer/) guide.
