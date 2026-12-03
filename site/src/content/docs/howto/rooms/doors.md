---
title: Doors, locks and keys
description: Lock an exit and unlock it later, use a key, make a door that opens and closes from both sides, add a combination lock, and stop the player leaving
---

Most text adventures do not show doors. When the player goes into the kitchen, the game assumes that they open the door. But sometimes a way must stay closed until the player does something. For example, they find a key, type a code, or persuade a guard to move. This page shows how to make each of these.

| You want | Use |
|---|---|
| A way that's blocked until something happens | A [locked exit](#locking-an-exit), unlocked from a script |
| A locked door that a key opens | An ["unlock" verb that checks for the key](#a-locked-exit-and-a-key) |
| A door the player can open, close, lock and unlock from both sides | A [door object](#a-door-between-two-rooms) that the exits check |
| A keypad or combination lock | [`GetInput()`](#a-combination-lock) and a locked exit |
| To stop the player leaving, whichever way they try | [`notallowedtoexit`](#stopping-the-player-leaving) |

## Locking an exit

To lock an exit:

1. Select the exit in the tree.
2. On its _Exit_ tab, select "Locked".
3. In "Print message when locked", type the message for the player, such as "The back door is locked."

If the message is empty, the player sees "That way is locked."

The room description and the compass still show a locked exit, but the player cannot use it.

To unlock the exit during the game, a script must refer to it, so the exit needs a name. Exits have no name until you give them one. The editor reminds you when you select "Locked". Type a name such as "garden exit" in the "Name" box.

Then, in a script, add "Unlock exit" from the Objects category and select "garden exit". In code, this is:

```quest
UnlockExit (garden exit)
```

"Lock exit" (`LockExit`) does the opposite. These commands set the exit's `locked` attribute. To check if an exit is locked, test this attribute in an "If". You can also set it directly:

```quest
garden exit.locked = false
```

## A locked exit and a key

Quest Viva's built-in keys are for objects, not exits. The _Exit_ tab has no "key" setting. The easiest way to lock an exit with a key is to give the player an object to unlock.

1. Lock the exit and name it "garden exit", as above.
2. In the same room, add an object for the door, and call it "back door".
3. On its _Setup_ tab, select "Scenery", so that the room description does not list it separately.
4. On its _Verbs_ tab, add an "unlock" verb and set it to "Run a script".
5. Add an "If" with the condition "player is carrying object", and select the key:

```quest
if (Got(brass key)) {
  msg ("You unlock the door with the brass key.")
  UnlockExit (garden exit)
}
else {
  msg ("You need a key.")
}
```

The player can now type `UNLOCK DOOR`:

```
> south
The back door is locked.

> unlock door
You need a key.

> take key
You pick it up.

> unlock door
You unlock the door with the brass key.

> south
You are in a garden.
```

Use the same method for other ways to open the way. Examples are a lever, a password, or a guard who moves after you give him a sandwich. In each case, the script unlocks the exit.

## A door between two rooms

Sometimes the player must open and close a door, or lock it again. For this, make the door an object that the player can open, close and lock, and make the exits on the two sides check it. The door's lock uses the built-in key system. So you do not have to write scripts for `OPEN`, `CLOSE`, `LOCK` or `UNLOCK`.

In this example, the lounge has a door to the kitchen, to the west.

1. In the lounge, make an object called "door". On its _Setup_ tab, select "Scenery".
2. On its _Features_ tab, select "Container".
3. On the _Container_ tab, set "Container type" to "Openable/Closable". Keep "Script to run when opening object" and "Script to run when closing object" empty, so that Quest Viva opens and closes the door for you.
4. If the door has a lock, set "Lock type" to "Lockable". Set "Number of keys to unlock container" to 1, and select the key.
5. If the door is locked at the start, select "Locked". You can also change "Unlock message" and "Lock message".
6. Keep the two exits unlocked: west from the lounge, and east from the kitchen.
7. On each exit's _Exit_ tab, select "Run a script (instead of moving the player automatically)". Add this script to the two exits:

```quest
if (door.isopen) {
  MoveObject (game.pov, this.to)
}
else {
  msg ("The door is closed.")
}
```

`this.to` is the room that the exit goes to, so the two exits can use the same script. The exits do not need names, because they check the door. They are not locked themselves.

### Making the door visible from both sides

An object can be in only one room at a time. To show the door in the player's room, move it there when the player arrives:

1. On the lounge's _Scripts_ tab, add this script to "Before entering the room":

   ```quest
   MoveObject (door, lounge)
   ```

2. On the kitchen's _Scripts_ tab, add the same script, but with `kitchen`.

The player now sees the door from both sides. This includes the room where the player starts:

```
> w
The door is closed.

> open door
It is locked.

> take key
You pick it up.

> unlock door
You unlock the door.
You open it.

> w
You are in a kitchen.

> close door
You close it.

> lock door
You lock the door.

> e
The door is closed.

> open door
You unlock the door.
You open it.
```

"Automatically unlock if player has the key(s)" and "Automatically open when unlocked" are selected by default. This is why `UNLOCK DOOR` also opens the door, and `OPEN DOOR` also unlocks it. To make the player do each step separately, clear them. The player cannot lock the door while it is open, unless you select "Can be locked open".

### Telling the player

To tell the player if the door is open, use the text processor in each room's description:

```
The lounge is very retro. The door to the west is {either door.isopen:open|closed}.
```

Scripts can check `door.isopen` and `door.locked` in the same way, or change them. For example, `door.isopen = true` opens the door on the two sides at the same time. To make the door open at the start, select "Is open" on its _Container_ tab.

## A combination lock

In this example, the player must type the correct code on a keypad to unlock the vault.

1. Lock the exit to the vault and name it "vault exit", as in [Locking an exit](#locking-an-exit).
2. Give it a message such as "The vault door is locked. There is a keypad next to it."
3. Add a "keypad" object. On its _Features_ tab, select "Use/Give".
4. On the _Use/Give_ tab, below "Use (on its own)", set "Action" to "Run script".
5. To ask for the code, use "Set a variable or attribute", and select "player's typed input":

```quest
msg ("Enter the code:")
code = GetInput()
if (code = "4321") {
  msg ("The keypad beeps, and the lock clicks open.")
  UnlockExit (vault exit)
}
else {
  msg ("The keypad buzzes angrily.")
}
```

`USE KEYPAD` now asks for the code and waits for the player to type it. For more about `GetInput()`, see [Asking the player](/howto/scripting/asking-the-player). That page also shows how to check answers that the player can type in different ways.

### A different code every game

To stop players from finding the code online, choose a random code when the game starts. On the game's _Scripts_ tab, add this to the "Start script":

```quest
game.code = ToString(GetRandomInt(1000, 9999))
```

This gives a code with four digits. `GetInput()` always gives a string, and the two values must match. So `ToString` changes the number to a string. In the keypad's script, compare the input with the random code:

```quest
if (code = game.code) {
```

Then put the code somewhere that the player can find it. For example, put it in a note's description, with the text processor:

```
Someone has scribbled {game.code} on it.
```

## Stopping the player leaving

Sometimes the player must not go anywhere for a time. For example, they are tied to a chair, or they sit in a rollercoaster car. Do not lock all of the exits. Instead, add **Prevent player leaving** (in the _Player_ category) to the script that ties them up. Type the message for the player. If the message is empty, the player sees the default, "You can't go anywhere right now."

```quest
PreventPlayerLeaving ("You can't go anywhere while you're tied to the chair.")
```

Now every exit shows that message, and the player does not move. To let the player move again, add **Allow player to leave**:

```quest
AllowPlayerLeaving ()
```

This only stops the player from going through exits. Scripts can still move the player with `MoveObject`. A locked exit still shows its own locked message first.

The block sets the `notallowedtoexit` attribute of the current player object. So if you [change the player](/howto/player/player-object) to a different character, the first character cannot leave until you allow it.

## See also

- [Exits](/howto/rooms/exits) for everything else on the _Exit_ tab
- [Containers](/howto/objects/containers) for locked boxes and chests, which use the same key settings as the door
