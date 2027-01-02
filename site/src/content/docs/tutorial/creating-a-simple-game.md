---
title: Creating a simple game
sidebar:
  order: 2
---

This tutorial guides you through creating your first text adventure game. If you want to create a gamebook instead, see [Creating a gamebook](/tutorial/gamebook/).

## Creating a blank game

Open the editor - either in your browser, or the desktop app. Then:

1. Click **New game**.
2. Enter a name like "Tutorial Game".
3. Make sure that "Text Adventure" is selected as the **Game type**.
4. Choose a **Language** from the list.
5. Click **Create**.

This tutorial makes a game in English, but the editor looks mostly the same whichever language you pick.

In a browser that can save to your computer, you can also choose where to **Keep it**: "In this browser" (the default), or "In a folder on this device" if you'd rather store the game file yourself. For a folder, the button is **Create…**, and you choose the folder next. Either way, you then see the main Editor screen.

Whichever you choose, it's worth [backing up your game](/howto/testing/backups) every so often once you're working on something more than a tutorial exercise - it only takes one accidental change to lose something you'd rather have kept.


## The editor screen

On the left is a tree showing you every element of the game. The "game" element is currently selected, so that's what we can see in the middle, with its properties arranged in tabs.

On the right is a map of your game. Quest Viva has created a room called "room" for us, and inside this room is the "player" object, so that's where the player will begin when you run the game. That's the one square on the map, with a dot to show the player starts there. The map draws each new room as you add it, laid out from the exits between them.

The map is there to help you write the game, but players can have one too - a map that draws itself as they explore. They don't see it unless you choose to show it to them. The eye button at the top of the map tells you which: while it's crossed out, players don't get a map. Let's give our players one. Click the eye and choose "Show it to players". The eye is no longer crossed out. To hide the map in the editor, click the map button in the toolbar. See [Showing a map](/howto/rooms/map) for more.

You can test the game by clicking the "Preview" button towards the top right. The game opens in a pane beside the editor, so you can keep editing while it runs. While the Preview is open, the map moves above the properties to make room.

As you'll see, it's a pretty empty game at the moment. We can type some standard commands such as `INVENTORY` to see that Quest Viva comes up with some default responses, but that's about all we can do at the moment.

You can leave the Preview open while you work through the rest of this page. Some changes, such as a new room, only show when the game starts again, so click **Restart** at the top of the Preview pane after each change. Or click **Replay to here** to start again and replay what you've typed so far. When you're done, close the Preview pane with the **X** at its top right. See [Testing in the Preview](/howto/testing/preview) for everything else the pane can do.

## Setting up rooms

Quest Viva created a room called "room", which isn't a very good name. In this tutorial game, we want to start in a lounge, so select "room" from the tree and change its name.

![](/images/Renameroom.png)

To create a room description, click the _Room_ tab. Enter a Description in the text editor - something like "This is quite a plain lounge with an old beige carpet and peeling wallpaper."

![](/images/Editroomdescription.png)

Let's add a second room to the game:

1. Click "+ Add" on the toolbar.
2. Click "Add Room".

The "..." menu on an existing element in the tree also offers "Add Room".

Add a room called "kitchen", and give it a description - use your imagination!

If you play the game at this point, you'll see the player is still trapped in the lounge, with no way out. To be able to get to the kitchen from the lounge, you need to add an exit.

### Adding an exit

To do this:

1. Select the "lounge" room in the tree.
2. Go to the _Exits_ tab.
3. Click the "South" exit:

![](/images/Addexit1.png)

A panel opens underneath, headed "Create exit: south". In it:

1. Leave "A room that exists" chosen.
2. Pick "kitchen" from the list.
3. Make sure that "Also create the return exit" is ticked.
4. Click "Create exit".

![](/images/Addexit2.png)

When you click "Create exit", actually *two* exits are created - one exit south from to lounge to the kitchen, and another exit north from the kitchen back to the lounge. You can see both exits in the tree.

It is helpful to think of exits as "one way". Each exit is "in" only one parent room (the "from" room), and points "to" one other room. That is why we have one exit in the lounge, pointing to the kitchen. A separate exit is in the kitchen, pointing to the lounge.

Exits, like every object in Quest Viva, can have an alias, which is simply a way of displaying a particular name to the player. Notice how the two exits we just created have aliases of "south" and "north". (We could give our exits any alias - it doesn't have to be a compass direction. If we were setting a game on a ship for example, we might have exits with aliases like "port" and "starboard".)

Look at the map: the kitchen is now drawn below the lounge, joined by a line for the two exits. The map works out where each room goes from its exits, so you never place rooms yourself. The players' map works the same way, but it only draws a room once they have been there: restart the Preview, go south, and watch the kitchen appear.

![](/images/TutorialMap.png)

Play the game and verify that the player can go south and north between the lounge and kitchen.

You don't always have to make a room before the exit to it. If the room it leads to doesn't exist yet, choose "A new room" in that panel instead and type its name: the room is made there and then, with the exits both ways. You can also do this from the map. Select a room on the map, and a **+** appears on each side that has no exit yet. Clicking one opens the same choices as the _Exits_ tab. We'll use the map to make the garden later on.

## Adding objects

Now let's add some objects to the lounge, to give the player something to do.

A lounge is barely a lounge without a TV in it, so let's add one now. With the lounge selected, you have a couple of ways of adding an object to the room. You can:

-   Click "+ Add" on the toolbar, then **Add Object in "lounge"**
-   Use the "..." menu on "lounge" in the tree, and choose "Add Object here"

Use one of these methods to add an object to the lounge. A prompt will appear asking you to enter a name for the object:

1. Enter "TV" as the **Name**.
2. Leave the **Parent** as "lounge".
3. Click **OK**.

### Object names and aliases

It is important to note the distinction between:

-   the names that *players* can see and use to refer to objects
-   the names that your Quest Viva scripts use

**Name:** To avoid confusion, each object must have a unique name. So, if you have multiple televisions in your game, they must be given different names – like "TV1", "TV2" and so on.

**Alias:** Of course, this wouldn’t sound natural if these were the names that players saw, which is why Quest Viva lets you set an alias. This is the name of the object that the player sees. In the example of multiple televisions, each of your TV objects could have an alias of "TV".

If you don't set an alias, players will see the object name – so you only usually need to worry about this if you want different objects to have the same displayed name.

So for now, we can leave the Alias box blank for the TV.

### Other names

If you go to the _Object_ tab, you'll see an "Other Names" box. This lets you specify additional names that players can use to refer to this object. It is important to note that different players will have different ways of interacting with your game – many players prefer to use hyperlinks, but some prefer to type. You want to make it easy for Quest Viva to understand what players type in, so you can add additional, alternative object names to ensure that happens. For example, for our TV object, some players might type in `LOOK AT TELEVISION`, and would reasonably expect that to work.

So, add "television" to the list of Other Names for this object. This will ensure that players can type in either `LOOK AT TV` or `LOOK AT TELEVISION` to look at this object.

As an exercise, add any other alternative names you think that players might want to use.

![](/images/Othernames.png)

### Description

If you run the game and look at the TV, you’ll see that Quest Viva doesn’t have much to say on the subject - it says "Nothing out of the ordinary".

That's a bit boring - it's a sign of a bad game if you can't even be bothered to come up with descriptions for all your objects. We don't want to make a bad game, so let's add a description for this object. To do this, go to the Description drop-down in the bottom half of the object's _Setup_ tab and select "Text".

![](/images/Objectdescription.png)

Now enter the description. You could write something like "The TV is an old model, possibly 20 years old. It is currently showing an old western."

Launch the game again and verify that it now shows you the description when you look at the TV.

### Adding a verb

It is a good idea to think about what kinds of things players might try to do to any objects in your game. In our example of the TV, it seems likely that a player might try to type `WATCH TV`, so it would be good if our game came up with a good response, rather than just saying it didn't understand.

To do this, let's add the verb "watch" to our TV object. As you should remember from school, verbs are "doing words", and that's what they are in Quest Viva – verbs let you say what things can be "done" to your object.

1. Go to the _Verbs_ tab.
2. Click the "Add" button, and type "watch".
3. Choose "Print a message". (You could also choose "Run a script".)
4. Enter a message. For example, "You watch for a few minutes. As your will to live slowly ebbs away, you remember that you’ve always hated watching westerns."

![](/images/Addverb.png)

### Exercises

As an exercise, add the following objects to the lounge:

-   A sofa. Give it a sensible description. Add a verb "sit on" so that the player can type `SIT ON SOFA`. This should print a message like "There’s no time for lounging about now."
-   A table. Enter a sensible description.
-   A newspaper. Enter a description, and add a verb "read" which will print an appropriate message.

Launch the game and verify that the objects you've just created have been set up and are working correctly – check that you can watch the TV, try to sit on the sofa, and read the newspaper.

We're now on our way to making our first text adventure game. You may have noticed that, so far, we've only been walking around the game world and looking at things – we've not yet managed to interact with it and change it. We'll start to do that in the next section, where we look at taking and dropping objects.
