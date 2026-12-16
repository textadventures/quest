---
title: Stopping the player saving
description: Refuse saves for a while, for example in a dungeon or during a fight, with your own message
---

Some games don't let the player save everywhere: not in the dungeon, say, or in the middle of a fight, or only at a save point. To do this:

1. Add **Prevent saving** (in the _Player_ category) to the script that starts that part of the game.
2. Type the message for the player.

If you leave the message empty, the player sees the default, "You can't save right now."

```quest
PreventSaving ("You can't save in the dungeon.")
```

While saving is prevented:

- When the player types SAVE, they see your message, and the game doesn't save.
- The **Save** button still opens the list of saved games, so the player can load an earlier save or start again. But the list shows your message, and doesn't let them save, overwrite a save or save to a file.

To let the player save again, add **Allow saving**:

```quest
AllowSaving ()
```

These commands set the game's `cansave` and `cansavemessage` attributes, so you can also set them yourself: saving is refused while `game.cansave` is `false`.

For a save point in one room, call **Allow saving** in that room's [enter](/reference/attributes/all#enter) script, and **Prevent saving** in its [onexit](/reference/attributes/all#onexit) script.

If you've written your own SAVE command, keep `request (RequestSave, "")` (or `requestsave`) in it, because that's what checks `cansave` and shows your message.
