---
title: Stopping the player saving
description: Refuse saves for a while, for example in a dungeon or during a fight, with your own message
---

Some games don't let the player save everywhere: not in the dungeon, not in the middle of a fight, only at a save point. Add **Prevent saving** (in the _Player_ category) to the script that starts that part of the game, and type the message you want the player to see. Leave the message empty to use the default, "You can't save right now."

```quest
PreventSaving ("You can't save in the dungeon.")
```

While saving is prevented:

- typing SAVE shows your message instead of saving
- the **Save** button still opens the saved games, so the player can load an earlier save or start again, but it shows your message and doesn't offer to save, overwrite a save or save to a file

To let the player save again, add **Allow saving**:

```quest
AllowSaving ()
```

The blocks set the game's `cansave` and `cansavemessage` attributes, so you can also set them yourself: saving is refused while `game.cansave` is `false`. A save point that only allows saving in one room could call **Allow saving** in that room's [enter](/reference/attributes/all#enter) script and **Prevent saving** in its [onexit](/reference/attributes/all#onexit) script.

If you've written your own SAVE command, keep `request (RequestSave, "")` (or `requestsave`) in it: that's what checks `cansave` and shows your message.
