---
title: Styling the classic interface with CSS
description: Add your own CSS to a game that uses the classic interface, which of its elements are safe to target, and how to test the result on a phone and after loading a saved game
---

This page is for games that use the [classic interface](/customise/classic/): games from older versions of Quest, and newer ones with **Use the classic interface** ticked. For any other game, see [Styling the player with CSS](/customise/css) instead. The element IDs below don't exist in the new interface.

The Appearance and Interface tabs of the `game` object cover most of what you'll want to change about how your game looks (see [Look and feel](/customise/look-and-feel)). When they don't go far enough, you can add your own CSS, because the player is a web page. This page shows where to put your CSS, which parts of the page you can style, and some recipes that work on a phone as well as on a wide screen.

| You want to | Use |
|---|---|
| Change the theme, fonts, text colours, links or location bar colours | The Appearance and Interface tabs - see [Look and feel](/customise/look-and-feel) |
| Change a few properties of one element | `JS.setCss` |
| Add a handful of CSS rules | `JS.addScript` with a `<style>` block |
| Add a longer stylesheet | The **Stylesheet** page, under **Advanced** in the tree |

## The Stylesheet page

The quickest place for your CSS is **Stylesheet**, under **Advanced** in the tree. The game applies it whenever it starts or the player loads a saved game, so you don't need a script.

The classic interface's own CSS isn't in cascade layers, so your rule only wins over the player's own if it's at least as specific. It also loses to the styles that the player sets on elements themselves (see [When a rule has no effect](#when-a-rule-has-no-effect)).

The rest of this page uses scripts, which work in a game of any version.

## Where your scripts go

Select the `game` object, go to the _Features_ tab and tick "Show advanced scripts for the game object". Then, on the _Advanced Scripts_ tab, use the "User interface initialisation script (run at start and also when loading a saved game)".

That script runs after Quest Viva has set up the interface from your Appearance and Interface tab options, so your changes are applied on top of them. More importantly, it runs again whenever the player loads a saved game. A loaded game gets a page rebuilt from scratch, so anything that you change from any other script, such as the start script, a command or a room's script, is lost after a load. Keep all your styling in this one script.

Don't print anything from this script. At the start of the game it runs before the title is shown, so any text appears above the title.

### A few properties: JS.setCss

`JS.setCss` takes a CSS selector and a list of properties, each written `name:value` and separated by semicolons:

```quest
JS.setCss ("#qv-status", "background:#3b2f2f;color:wheat;border:none")
```

It can't handle a value that contains a colon, such as a full `https://` address in `url(...)`. Use a `<style>` block for those.

### A handful of rules: JS.addScript

`JS.addScript` adds HTML to the page. Give it a `<style>` block to add ordinary CSS rules, including ones that `JS.setCss` can't express, like `:hover` or rules for elements that don't exist yet:

```quest
JS.addScript ("<style>#lstInventory li:hover { background: gold; } #commandPane a:hover { text-decoration: underline; }</style>")
```

### A longer stylesheet: a Javascript element

A stylesheet written inside a Quest string soon gets hard to read. For more than a few rules, add a Javascript element, and put the CSS in its file. To add one, select **Advanced** in the tree, then click **Add JavaScript**. See [Calling the game from JavaScript](/customise/javascript#adding-your-own-javascript). For example:

```js
if (!document.getElementById("game-css")) {
  document.head.insertAdjacentHTML("beforeend", `<style id="game-css">
    #lstInventory li:hover { background: gold; }
    #commandPane a:hover { text-decoration: underline; }
  </style>`);
}
```

The file loads every time the game starts or the player loads a saved game, before the interface is set up, so you don't need to call anything from the initialisation script. The `if` stops the rules being added twice when the player loads a game without leaving the page.

You can also keep the CSS in a separate `.css` file in your game folder, and load it from the initialisation script with `AddExternalStylesheet (GetFileURL("style.css"))`. Every file in the game folder goes into the published `.quest` file, so this works in a published game too.

### When a rule has no effect

Quest Viva sets some styles directly on elements, and these beat an ordinary rule in a stylesheet:

- Every line of the game text has its font and colour on it, so change those on the Appearance tab, or during play with functions such as `SetFontName` and `SetForegroundColour`.
- Links in the text carry the link colour from the Appearance tab.
- The page font and colour, the location bar colours, and the colours from "Colour scheme for panes" are set on their elements. All of these are on the Appearance tab.

`JS.setCss` sets styles the same way, and because the initialisation script runs last, it wins. In a stylesheet, add `!important` to a rule that needs to override one of these.

## Elements

These are the parts of the player page that you can style. Quest Viva's own libraries use them too, and they're unlikely to change. Avoid classes starting with `ui-`, other than `.ui-selected`. They come from the jQuery UI library that the player uses for its buttons and panes, and restyling them tends to break more than you meant to. For example, `.ui-icon` is both the pane arrows and the compass arrows.

| Selector | What it is |
|---|---|
| `body` | The whole page. Its background is the margin colour. |
| `.qv-narrow` | A class on `body` when the window is narrower than the game's width, for example on a phone. The panes are then in the ☰ drawer. Start a rule with `.qv-narrow` to apply it only then. |
| `#gameBorder` | The column holding the game, centred on a wide screen. |
| `#qv-status` | The location bar across the top. It also holds the Save/Load and ☰ buttons, and grows taller on a phone. |
| `#location` | The room name, inside the location bar. Quest Viva replaces its contents whenever the player moves. |
| `#controlButtons` | The buttons at the right of the location bar. |
| `#divOutput` | The game text. |
| `#txtCommandDiv`, `#txtCommand` | The command bar, and the box the player types in. |
| `#endWaitLink` | The "Continue..." link shown while the game waits for a key press. |
| `#sidebar` | The container for the panes. On a phone, it is the drawer. |
| `#gamePanes` | The panes. |
| `#inventoryLabel`, `#inventoryAccordion` | The Inventory pane's heading and body. The list inside is `#lstInventory`. |
| `#statusVarsLabel`, `#statusVarsAccordion` | The Status pane's heading and body. The text inside is `#statusVars`. |
| `#placesObjectsLabel`, `#placesObjectsAccordion` | The Places and Objects pane's heading and body. The list inside is `#lstPlacesObjects`. |
| `#compassLabel`, `#compassAccordion` | The Compass pane's heading and body. |
| `#commandPane`, `#customStatusPane` | The command pane and custom status pane - see [Panes](/customise/classic/#panes). |
| `#gamePanesFinished` | The "Game Over" message that replaces the panes when the game finishes. |
| `.accordion-header-text` | The text of each pane heading. |
| `.elementList li`, `.ui-selected` | An entry in the Inventory or Places and Objects list, and the selected entry. |
| `a.cmdlink` | A link in the game text. Object links also have the class `elementmenu`, exit links `exitlink` and command links `commandlink`. |
| `#gamePanel`, `#gridPanel` | The picture frame and the map. |

The player sizes and positions the location bar, panes, drawer and text column itself, differently on a wide screen and on a phone. Do not set a `width`, `height`, `position`, `left` or `top` on `#gameBorder`, `#qv-status`, `#sidebar`, `#gamePanes` or `#gameContent`. Do not fix the command bar in place either. It might look right on your screen, but it breaks the phone layout. To change the width of the game, use "Set a custom display width" on the Appearance tab.

## Recipes

Each of these goes in the user interface initialisation script unless it says otherwise.

### Colouring the location bar

For plain colours, set the location bar's "Background colour", "Text colour" and "Border colour" on the Appearance tab. With the classic interface, untick "Classic location style" first. For anything more, use CSS:

```quest
JS.setCss ("#qv-status", "background:#3b2f2f;color:wheat;border:none")
```

Setting `background` rather than `background-color` also removes the classic style's background image.

### Adding the score and turns to the location bar

This recipe is only for the classic interface. The new interface has no `controlButtons` element, and its markup isn't safe to add to. It doesn't need this anyway: make the score and turns [status attributes](/customise/panes#status-attributes-as-bars), and add them to **Status attributes to keep in view in the location bar** on the game's _Attributes_ tab. The new interface then shows them in the location bar instead of the Status pane, with no JavaScript.

This shows "Score: 5 | Turns: 12" at the right of the location bar, next to the Save/Load button. On a phone it moves onto a second line of the bar.

Tick "Score" on the game's _Features_ tab. On the game's _Attributes_ tab, add an integer attribute `turns`, set to 0. Then add a Javascript element with this function. It adds a `status-extra` element to the location bar the first time that it runs, and updates it after that:

```js
function setStatusExtra(html) {
  var el = document.getElementById("status-extra");
  if (!el) {
    el = document.createElement("span");
    el.id = "status-extra";
    document.getElementById("controlButtons").after(el);
  }
  el.innerHTML = html;
}
```

Add a function called `UpdateStatusExtra`, with this script:

```quest
JS.setStatusExtra ("Score: " + GetInt(game, "score") + " | Turns: " + game.turns)
```

`GetInt` gives 0 if the score hasn't been set up yet, which is the case when the initialisation script first runs. Add a turn script, tick "Enabled when the game begins", and give it this script:

```quest
game.turns = game.turns + 1
UpdateStatusExtra
```

Finally, add this to the user interface initialisation script, so the bar is filled in at the start and after a load:

```quest
JS.addScript ("<style>#status-extra { float: right; padding: 4px 8px; } .qv-narrow #status-extra { padding-top: 12px; }</style>")
UpdateStatusExtra
```

### Hiding a pane during the game

To hide a pane partway through, use the "Show/hide part of the interface" script command, in the Interface category, or the `SetPaneVisible` function. It works the same in both interfaces, and the pane stays hidden after the player loads a saved game. See [Changing the interface during play](/customise/interface-scripts).

## Testing

Before you publish, check each change:

- **At phone width.** Make your browser window narrow, or use your browser's developer tools to emulate a phone about 375 pixels wide. Check the location bar, the text, and the panes in the ☰ drawer.
- **After loading a saved game.** Play a few turns, save, then load the game again. Anything that only appears at the start of the game belongs in the user interface initialisation script.
- **With your own colours.** The classic interface always uses its light colours, even if the player's device is in dark mode, so check your styles against the game's own colours. Whenever you set a background colour, set a text colour too, and the other way round.

To see what's on the page and which styles apply, right-click while playing and choose "Inspect" (or similar) to open your browser's developer tools.

## See also

- [JS functions](/reference/js-classic/) - all the `JS.` functions, including `setPanes` and `setInterfaceString`
- [The classic interface](/customise/classic/) - what else is different
- [Calling the game from JavaScript](/customise/javascript)
