---
title: Hosting your game
description: Put your game on your own website, on itch.io, or anywhere else that serves files - and what each option needs from your host
---

When you have made a Quest Viva game, you want other people to play it. There are different ways to host it.

If you are not sure which to select, [Publishing your game](/publishing) has a table that compares all of them.

## Upload to textadventures.co.uk

The easiest way is to put your game on [textadventures.co.uk](https://textadventures.co.uk). The **textadventures.co.uk** option in the Publish dialog does this for you. You can also upload a published `.quest` file yourself. You get a link that you can send to anyone, and they can play the game in their web browser.

## Publish as HTML

The easiest way to host a game yourself is to let the editor put it together with the Quest player. In the editor's **File** menu, select **Publish…**. The dialog has two HTML options:

- **Zip with player included** (about 16 MB to download, about 40 MB unzipped). This has the full player plus your game, in `index.html`. Unzip it, and upload the folder to any static web host. It gets nothing from other places.
- **Small HTML file**. This is one small `.html` file with your game in it. When people play it, it loads the player from a CDN.
  - Your players must be able to get to the CDN ([jsDelivr](https://www.jsdelivr.com/)). The same package is also on [unpkg](https://unpkg.com/). If jsDelivr is blocked for your players, open the exported `.html` file. Find the `<base href="https://cdn.jsdelivr.net/npm/@textadventures/quest-viva-wasmplayer@...">` line. Change it to the same path on `https://unpkg.com/@textadventures/quest-viva-wasmplayer@...`.
  - The small HTML file always uses the Quest Viva version that you exported with, not the latest version. To use a newer player, export again from the editor.

The two options work on any web host, such as Netlify. You can try [Netlify Drop](https://app.netlify.com/drop) without a login. But if you want your site to stay, you must log in.

The two options do not work if you double-click the file on your disk. The file must be on a website, or on a simple local web server. If you try, the page shows a clear message. To play when you are not online, see the [desktop app](/download/).

### Upload to itch.io

[itch.io](https://itch.io/) hosts games that you play in the browser. The zip export is exactly what it expects.

1. Publish a **Zip with player included**. The export puts `index.html` at the top of the zip, where itch.io needs it.
2. On itch.io, make a project.
3. Set **Kind of project** to HTML.
4. Upload the zip, and mark it as playable in the browser.

itch.io has these limits for an uploaded zip: 500 MB of unzipped content, 200 MB for one file, and 1,000 files. The player uses about 40 MB and approximately 100 files. This is much less than the limits. So only your own images, audio and video can possibly get near them.

The small HTML file also works on itch.io. But the zip is the better choice. A game that has its own player continues to work if players cannot get to the CDN.

## Upload a .quest file to your own website

You can also upload only your `.quest` file to your own website, and let the Quest Viva player site run it. Then you do not have to host the player.

1. Upload your `.quest` file to a public URL.
2. Go to the [Quest Viva Player site](https://play.questviva.com/player/).
3. Put the URL in the "Load from URL" box.

If this works, the game loads. The address in the browser changes to a link that you can share: `https://play.questviva.com/player/?url=<your game url>`.

You must set your website's CORS headers to let `https://play.questviva.com` get your URL. If you cannot change them, publish as HTML. HTML needs no special headers.

## Host WasmPlayer yourself

The zip export above is the packaged version of this. Do it yourself if you want to serve several games from one copy of the player, or to change the player's configuration.

1. Download the latest `WasmPlayer.zip` file from the [Quest Viva Releases page](https://github.com/textadventures/quest/releases).
2. Unzip it into a folder.
3. Add your `.quest` file to that folder.
4. Edit `quest-config.js`, and set `defaultGameUrl` to your `.quest` file.
5. Upload the full folder to your web host.

## Host WebPlayer yourself

:::caution[Removed in 6.1]
WebPlayer was removed in Quest Viva 6.1. The 6.0 version is still available, and still gets bug fixes. But it does not get new features, and it cannot play games saved by Quest Viva 6.1 or later.
:::

This option needs more setup. Use it only if players must not download your `.quest` file. For example, some people used this option for online treasure hunts. The `.quest` file stays on the server, so players cannot look at it. See the separate [WebPlayer](/publishing/webplayer/) guide.
