---
title: More things to do with objects
sidebar:
  order: 9
---

## Giving and using objects

After a player has taken an object, they can give that object to, or use it on, other objects in the game.

For example, after picking up some flowers, a player can give them to a character called "Susan" by typing `GIVE FLOWERS TO SUSAN`.

"Give" and "Use" are set up in exactly the same way – the only difference is whether the player types "give ... to ..." or "use ... on ...".

In this example, we are going to revive the corpse of Bob in the lounge, using a [heart defibrillator](https://en.wikipedia.org/wiki/Defibrillation). First, we need to alter the setup of Bob so that we give a correct description whether he is dead or alive. To do this, we are going to use an **object flag**.

An object flag is simply a way of accessing a boolean attribute of an object (a boolean attribute can only be either "true" or "false"). You can use it to mark certain things as "done", and is a common way to track the progress of a game.

It is good practice to give flags meaningful names, and to have them start off (or false). For Bob, we will call the flag "alive".

So, using the defibrillator on Bob is going to add a flag called "alive" to Bob. In the "look at" description, we'll check whether Bob has his "alive" flag set. If so, we'll print "Bob is sitting up, appearing to feel somewhat under the weather", and if not, we'll print the old description "Bob is lying on the floor, a lot more still than usual."

## Updating the description

Getting the correct description to display is very similar to the "watch" example in the [Using scripts](/tutorial/using-scripts) section.

Change Bob's "look at" description to "Run script", and add an "if" command.

For the expression, choose "object has flag". Then select "Bob" and enter the flag name "alive". Add the descriptions above for "then" and "else" messages.

![](/images/Use1.png)

## Using the defibrillator

Now, add a "defibrillator" object to the lounge. Enter a description like "A heart defibrillator can magically revive a dead person, if all those hospital dramas are to be believed."

Go to the _Inventory_ tab and tick "Object can be taken".

Now go back to Bob. We need to turn on "Use/Give", so on his _Features_ tab, tick the "Use/Give:..." check box. His _Use/Give_ tab should now appear.

Go to the "Use (other object) on this" section of the new "Use/Give" tab, and choose "Handle objects individually".

![](/images/Use2.png)

A list will appear in the "Use" section. Here you can add the objects that can be used on Bob, with a script for each. Type "defibrillator" in the "Add entry key…" box, and click "Add".

The new entry opens, with a script editor under it. In this script, we want to print a message to tell the player what's happening, and also set the "alive" flag on Bob.

So, add a "print a message" script and type something like "Miraculously, the defibrillator lived up to its promise, and Bob is now alive again. He says his head feels kind of fuzzy."

Now add a "Set object flag" command. Choose Bob from the objects list, and enter the flag name "alive".

![](/images/Use3.png)

Now run the game. Look at Bob, then type `USE DEFIBRILLATOR ON BOB`, then look at Bob again. Verify that you see the correct text in each case.

Notice what happens when you type `USE DEFIBRILLATOR ON BOB` a second time - you get the same response again, as though Bob had been dead all over again. You should know how to fix this now: add an "if" command that checks Bob's "alive" flag, and only revives him if it isn't set. Try it yourself before reading on - the finished version is at the end of the next section.

## Using functions

It would be good if we could get the same effect just by typing `USE DEFIBRILLATOR`. There are a couple of things we could do here, from the defibrillator _Use/Give_ tab, under "Use (on its own)":

-   we can tick "Display menu of objects this can be used on". This will allow the player to select Bob to use the defibrillator on.
-   we can choose "Run script" from the Action list, to automatically defibrillate Bob.

The first option is definitely the easiest, but the second option allows us to demonstrate the use of functions.

Of course, we could simply copy the script we created in the section above, and paste it into the defibrillator's "use this object (on its own)" script. However, if we then wanted to make an update to one script, we would have to update the other one as well.

The best way to resolve this is to make both our existing `USE DEFIBRILLATOR ON BOB`, and our new `USE DEFIBRILLATOR` point to the same script. The way to do this is to set up a **function**.

Functions provide a way for you to set up scripts that can be called from anywhere in your game, so you don't have to keep copying and pasting or re-entering the script.

Let's create one now to store the script commands we use to resuscitate Bob. We can then set both `USE DEFIBRILLATOR ON BOB` and `USE DEFIBRILLATOR` to call this function.

First, cut the script out of Bob's _Use/Give_ tab:

1. Go to Bob's _Use/Give_ tab.
2. Click "defibrillator" in the "Use" list to open its script.
3. Tick the box beside the first command.
4. Shift-click the box beside the last command, to select them all.
5. Click **Cut** to move the script to the clipboard.

Now add a new function:

1. Select "Advanced" in the tree.
2. Click "+ Add Function".
3. Call it "revive bob".
4. In its script, click the **Paste** button.

![](/images/Functionrevive.png)

Now we just need to update `USE DEFIBRILLATOR ON BOB` and create `USE DEFIBRILLATOR`, to make them call this function. Go back to Bob's _Use/Give_ tab, and open the defibrillator script again.

Add a "Call function" script, and enter the name "revive bob".

Now we're kind of back where we started - if you run the game and type `USE DEFIBRILLATOR ON BOB`, it calls the "revive bob" function and so we get exactly the same behaviour as before.

We just need to make `USE DEFIBRILLATOR` call the same function now:

1. Go to the defibrillator's _Use/Give_ tab.
2. In the "Use (on its own)" section, set the Action to "Run script".
3. Add a "Call function" script that calls the "revive bob" function.

![](/images/Functionrevive2.png)

Launch the game now and verify you get the same response whether you type `USE DEFIBRILLATOR ON BOB` or just `USE DEFIBRILLATOR`.

## Finishing the function

Two things are still wrong, and now that both ways of using the defibrillator go through one function, we only have to fix them once.

The first is the one left hanging at the end of the last section: using the defibrillator on Bob twice revives him twice. The second is that if you pick up the defibrillator and walk to the kitchen, `USE DEFIBRILLATOR` still works - which would be remarkable at that range.

Both are "if" commands wrapped around the script we already have. Add an "if" with the condition "object has flag", for Bob and the flag "alive", and print something like "Bob is already about as alive as he gets." Then click "+ else if", choose "player is in room" and pick the lounge, and move the existing two commands inside it. Finally click "+ else", for the sarcastic message. Switch to Code View and it looks like this:

```quest
if (GetBoolean(Bob, "alive")) {
  msg ("Bob is already about as alive as he gets.")
}
else if (game.pov.parent = lounge) {
  msg ("Miraculously, the defibrillator lived up to its promise, and Bob is now alive again. He says his head feels kind of fuzzy.")
  Bob.alive = true
}
else {
  msg ("It would be remarkable for a defibrillator to work at this range.")
}
```

`GetBoolean` is what "object has flag" becomes behind the scenes. It reads a true or false attribute, and gives back false if the attribute isn't there at all - which is what we want here, since Bob has no "alive" attribute until the defibrillator gives him one.

Play the game and try all three cases: revive Bob, try it again, and try it from the kitchen.

## Giving objects

Giving an object to a character works in exactly the same way as using objects on a character. Look at the "Give" sections - notice that you get the same options as for "Use". You can add objects to it in the same way.

## Ask and tell

Ask and Tell work in the same way, so we'll only cover "ask" here.

As with "Use/Give", Ask/Tell has to be turned on first. But it is turned on for the whole game, so you only need to do it once:

1. Select "game" at the top of the tree.
2. On its _Features_ tab, tick "Ask/Tell: players can ask or tell characters about selected topics".
3. Select Bob, and go to his _Ask/Tell_ tab.

On Bob's "Ask/Tell" tab you can add subjects to the list, and give a script for each subject. You can also give a script to run when the player asks Bob about something he doesn't know about.

Let's make Bob respond to a question about the massive heart attack he's just amazingly recovered from. Under "Ask about", type some topic keywords in the "Add entry key…" box, for example "heart attack cardiac arrest". Then click "Add". When the player asks Bob about anything, this list of keywords is checked for matches in the player's command. So the player could type `ASK BOB ABOUT HEART` or `ASK BOB ABOUT CARDIAC ARREST`, and that will match this topic.

The new entry opens, with a script editor under it. It would make sense that the player can only ask questions of Bob when he's been brought back to life, so the first thing to do is add an "if" command and check that Bob's "alive" flag is set. If it is, he can say something like "Well, one moment I was sitting there, feeling pretty happy with myself after eating my afternoon snack - a cheeseburger, pizza and ice cream pie, smothered in bacon, which I'd washed down with a bucket of coffee and six cans of Red Bull - when all of a sudden, I was in terrible pain, and then everything was peaceful. Then you came along."

![](/images/Asktell.png)
