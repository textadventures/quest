---
title: Setting up a shop
description: Let the player buy and sell items using the built-in money feature, with stock kept in a stockroom
---

This page shows how to make a shop. In the shop, the player can see what is for sale, buy things if they have enough money, and sell things back.

The shop uses Quest Viva's built-in money feature, a stockroom that the player can never get to, and three commands: BUY, BROWSE and SELL. The same three commands work for every shop in your game.

The example is a bakery that sells a lamington, a Victoria sponge and a fairy cake.

## Turn on money

1. On the game object's _Features_ tab, select "Money". The player's money now shows in the status pane.
2. On the game object's _Player_ tab, set "Format for money". The `!` is the amount, so `£!` shows 10 as "£10".
3. On the player object's _Player_ tab, set "Starting money". If you do not set it, the player starts with no money.

Money is always a whole number, so decide if your unit is pounds or pence. For more formats, see [DisplayMoney](/reference/functions/string#displaymoney).

For more about money, and the "Increase money" and "Decrease money" script commands, see [Score, health and money](/howto/score/score-health-money).

## The shop and its stockroom

1. Make the shop as an ordinary room, "bakery", with exits to and from it as usual.
2. Make a second room, "bakery stock", with no exits. This is the stockroom.
3. Put everything that the bakery sells in the stockroom.
4. On each item's _Inventory_ tab, set its "Price".

The player can never get to the stockroom, so they cannot see or take anything in it. The only way to get stock out is to buy it.

Then connect the shop to its stockroom:

1. On the bakery's _Attributes_ tab, add an attribute called `stock`.
2. Set its type to "Object", and select "bakery stock".

Every room with a `stock` attribute is a shop. The commands below look in the stockroom that this attribute refers to.

You can also set it in a script, such as the game's start script on the _Scripts_ tab:

```quest
bakery.stock = bakery stock
```

## Buying

To add a command, select "Commands" (below "game") in the tree, and click "+ Add Command". Then set:

- **Pattern**: "Command pattern", `buy #object#; purchase #object#`
- **Scope**: `stock`
- **Unresolved object text**: "Text", `That isn't for sale here.`

With the scope set to `stock`, Quest Viva looks for `#object#` in the stockroom that the current room's `stock` attribute refers to. A room that is not a shop has no `stock` attribute, so BUY finds nothing for sale there.

Then click "Code view" in the script editor, and paste this into the command's script:

```quest
if (not HasObject(game.pov.parent, "stock")) {
  msg ("There's nothing for sale here.")
}
else if (object.parent = game.pov) {
  msg ("You already have " + object.article + ".")
}
else if (not object.parent = game.pov.parent.stock) {
  msg ("That isn't for sale here.")
}
else if (object.price > game.pov.money) {
  msg ("You can't afford " + GetDisplayName(object) + ". It costs " + DisplayMoney(object.price) + ".")
}
else {
  DecreaseMoney (object.price)
  MoveObject (object, game.pov)
  msg ("You buy " + GetDisplayName(object) + " for " + DisplayMoney(object.price) + ".")
}
```

The script checks these cases in order:

1. **The player is not in a shop.** If Quest Viva cannot find the object in a stockroom, it also looks in the room and the player's inventory. So outside the shop, BUY LAMINGTON can find a lamington that the player carries.
2. **The player already has the item.** For example, the player types BUY SPONGE after they bought the only sponge.
3. **The item is in a different place.** For example, it is on the shop floor, not in this shop's stockroom.
4. **The player does not have enough money.** The player buys the item only when the price is not more than their money. So their money can never go below zero. A player with exactly enough money can buy the item, and then has no money.
5. **Otherwise, the player buys the item.** `DecreaseMoney` takes the price from the player's money, and the item moves from the stockroom to the player.

This is how it plays, when the player starts with £10:

```
> buy sponge
You buy a Victoria sponge for £8.

> buy lamington
You can't afford a lamington. It costs £3.

> buy fairy cake
You buy a fairy cake for £2.

> buy sponge
You already have it.
```

Your BUY command replaces the built-in BUY verb. The built-in verb only tells the player that they cannot buy the object.

## Seeing what's for sale

The player cannot see into the stockroom, so give them a way to list it. Add a second command:

1. Set the pattern to `browse; list stock; wares`.
2. Keep the scope empty.
3. Paste in this script:

```quest
if (not HasObject(game.pov.parent, "stock")) {
  msg ("There's nothing for sale here.")
}
else {
  items = GetDirectChildren(game.pov.parent.stock)
  if (ListCount(items) = 0) {
    msg ("Everything has sold out.")
  }
  else {
    msg ("For sale:")
    foreach (item, items) {
      msg ("- " + CapFirst(GetDisplayAlias(item)) + ", " + DisplayMoney(item.price))
    }
  }
}
```

```
> browse
For sale:
- Lamington, £3
- Victoria sponge, £8
- Fairy cake, £2
```

Items that the player bought are not in the stockroom, so they are not in the list. To tell the player about the command, you can mention it in the shop's description. For example: "A sign says: BROWSE to see what's for sale."

## Selling

Selling works in the opposite direction. The item goes from the player to the shop's stockroom, and the player gets money for it. Add a third command:

- **Pattern**: "Command pattern", `sell #object#`
- **Scope**: `inventory`
- **Unresolved object text**: "Text", `You aren't carrying that.`

With the `inventory` scope, Quest Viva looks in the player's inventory first. Paste in this script:

```quest
if (not HasObject(game.pov.parent, "stock")) {
  msg ("There's no one here to buy it.")
}
else if (not object.parent = game.pov) {
  msg ("You aren't carrying " + object.article + ".")
}
else if (object.price = 0) {
  msg ("The shopkeeper doesn't want " + object.article + ".")
}
else {
  offer = object.price / 2
  IncreaseMoney (offer)
  MoveObject (object, game.pov.parent.stock)
  msg ("You sell " + GetDisplayName(object) + " for " + DisplayMoney(offer) + ".")
}
```

The shop pays half of the item's price. So the player cannot make money if they buy and sell the same thing. When you divide one whole number by another, you get a whole number, rounded down. So a £3 lamington sells for £1. The player cannot sell items that have no price, such as a pebble that they picked up.

Sold items go into the shop's stockroom. So they show in BROWSE, and the player can buy them back at the full price:

```
> sell lamington
You sell a lamington for £1.

> browse
For sale:
- Victoria sponge, £8
- Fairy cake, £2
- Lamington, £3
```

If you do not want the player to sell anything, do not add this command.

## Adding more shops

For each new shop:

1. Make its room and a stockroom.
2. Put the stock in the stockroom.
3. Give the shop a `stock` attribute that refers to the stockroom.

You do not have to change the commands.

## Variation: shops that never run out

To let the player buy an item as many times as they want, sell them a copy (a [clone](/howto/scripting/clones)). Keep the original in the stockroom. In the BUY script, replace the `MoveObject` line with:

```quest
CloneObjectAndMove (object, game.pov)
```

The original never leaves the stockroom. So it stays in BROWSE, and BUY LAMINGTON always finds it before a lamington that the player carries.

But if the player sells a clone back, the stockroom then has two lamingtons. So in the SELL script, remove clones, and move only originals into the stockroom. Replace the `MoveObject` line with:

```quest
if (HasObject(object, "prototype")) {
  RemoveObject (object)
}
else {
  MoveObject (object, game.pov.parent.stock)
}
```

Every clone has a `prototype` attribute that refers to the object that it is a copy of. This is how the script knows which items are clones.

## See also

- [Score, health and money](/howto/score/score-health-money)
- [Commands](/howto/commands/how-commands-work)
- [Advanced scope](/howto/commands/scope) - more ways to set a command's scope
- [Clones](/howto/scripting/clones)
