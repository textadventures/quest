---
title: A simple combat system
description: Spawn monsters from a prototype, fight them with melee weapons and firearms, let them fight back, and loot the bodies
---

This page makes a small combat system for a zombie game. It has:

- zombies that appear in a room
- weapons that the player can equip
- a pistol that runs out of ammunition, and that the player must reload
- zombies that attack each turn
- bodies to search

You can use the same parts for any monsters.

The system has these parts. The sections below describe each one:

| Part | What it is |
|---|---|
| The player's health | Quest Viva's built-in Health feature |
| Weapons | Objects with attributes for how well they hit and how much damage they do |
| `DoAttack` | One function that every attack goes through - the player's and the zombies' |
| Monsters | One zombie built in the editor and kept off-stage, then cloned into rooms |
| ATTACK, SHOOT, EQUIP, UNEQUIP, RELOAD | Commands |
| Zombie attacks | A turn script |

It is easiest to paste the scripts into the script editor's code view. For more about these parts, see [Commands](/tutorial/custom-commands), [Functions](/howto/scripting/functions) and [Turn scripts](/howto/time/time-turns-and-timers).

To see all of it work first, download the finished game, [simple-combat.aslx](/examples/simple-combat.aslx), and open it in the editor. It has a yard with a spade and a pistol, and a street with two zombies.

## The player's health

1. Select the `game` object, and open its _Features_ tab.
2. Select "Health".

Now the player has a `health` attribute. It starts at 100, and the status pane shows it as a percentage. See [Score, health and money](/howto/score/score-health-money#health).

Then, on the `game` object's _Player_ tab, set "Script to run when health reaches zero":

```quest
msg ("The zombies drag you to the ground. You have died.")
finish
```

## Weapons

Each weapon has four attributes. Add them on its _Attributes_ tab:

| Attribute | Type | Meaning |
|---|---|---|
| `attack` | Integer | Added to the roll to hit - higher is more accurate |
| `damage` | String | Damage done on a hit, in dice notation such as `2d4` (two four-sided dice), or a fixed number such as `2` |
| `hitmsg` | String | Printed on a hit. `#target#` is replaced by the target's name |
| `missmsg` | String | Printed on a miss |

Add a spade. On its _Inventory_ tab, select "Object can be taken". Then give it these attributes:

| Attribute | Value |
|---|---|
| `attack` | 2 |
| `damage` | `2d4` |
| `hitmsg` | `You whack #target# with your spade.` |
| `missmsg` | `You swing your spade at #target# and miss.` |

When the player does not hold a weapon, they fight with their hands. Then the game uses the player object as the weapon. So give the player object the same four attributes:

- `attack`: 0
- `damage`: `1d3`
- `hitmsg`: `You punch #target#.`
- `missmsg`: `You swing a fist at #target# and miss.`

## The attack function

All attacks in the game go through one function, the player's attacks and the zombies' attacks. So the rules for a hit are in one place.

1. In the tree, select "Advanced", and click "+ Add Function".
2. Call it `DoAttack`.
3. Add four parameters: `attacker`, `weapon`, `target` and `firearm`.
4. Do not change "Return type".
5. Give it this script:

```quest
if (firearm) {
  prefix = "firearm"
  weapon.ammo = weapon.ammo - 1
}
else {
  prefix = ""
}
roll = DiceRoll("1d20") + GetInt(weapon, prefix + "attack") - GetInt(target, "defence")
if (roll > 10) {
  damage = DiceRoll(GetAttribute(weapon, prefix + "damage"))
  s = GetString(weapon, prefix + "hitmsg") + " (" + damage + " damage)"
}
else {
  damage = 0
  s = GetString(weapon, prefix + "missmsg")
}
s = Replace(s, "#target#", GetDefiniteName(target))
s = Replace(s, "#Attacker#", CapFirst(GetDefiniteName(attacker)))
msg (s)
if (damage > 0) {
  target.health = target.health - damage
}
```

The script rolls a twenty-sided dice. It adds the weapon's `attack`, and subtracts the target's `defence`. If the result is more than 10, the attack hits.

`DiceRoll` accepts dice notation, such as `"2d4"`, or a number. So a weapon's `damage` can be either. `GetInt` gives 0 if the object does not have the attribute. So the player needs a `defence` only if you want one.

A firearm has a second set of attributes, which start with `firearm`, such as `firearmattack` and `firearmdamage`. So the player can fire the pistol, or hit with it. When `firearm` is `true`, the function uses these attributes, and uses one round of ammunition.

The player and the monsters both use `health`. For the player, the Health feature handles what happens at zero. For monsters, you add a script to their `health` later on this page.

## Monsters

Make one zombie in the editor, and keep it in a room that the player can never get to. Then put copies of it, called clones, in rooms when the game needs them. Each clone gets all of the original's attributes, verbs and scripts. For more, see [Clones](/howto/scripting/clones).

Add a room called `offstage`, with no exits to it. Add an object called `zombie` in it. On the zombie's _Attributes_ tab, add:

| Attribute | Type | Value |
|---|---|---|
| `health` | Integer | 12 |
| `defence` | Integer | 0 |
| `attacks` | String List | `zombie_bite`, `zombie_claw`, `zombie_vomit` |
| `adjectives` | String List | `shambling`, `rotting`, `limping`, `groaning` |

`attacks` is the list of the zombie's attacks. You make them in [Monsters fighting back](#monsters-fighting-back). `adjectives` gives each zombie a different name, so that the player can tell them apart.

### When a monster dies

On the same _Attributes_ tab, select `health`, and click "Add Change Script". A change script runs each time the attribute changes. So this script runs each time the zombie is hurt:

```quest
if (this.health <= 0 and not GetBoolean(this, "dead")) {
  msg (CapFirst(GetDefiniteName(this)) + " falls to the ground and lies still.")
  this.dead = true
  this.alias = "dead " + this.alias
}
```

In the zombie's scripts, use `this`, not `zombie`. Then each clone changes itself, and not the original.

### Putting zombies in a room

Add a function called `SpawnZombie`, with one parameter, `room`:

```quest
z = CloneObjectAndMove(zombie, room)
adjective = PickOneString(zombie.adjectives)
list remove (zombie.adjectives, adjective)
z.alias = adjective + " zombie"
```

`CloneObjectAndMove` makes a clone of the zombie, and puts the clone in the room. Then the function picks an adjective at random from the list, and uses it in the clone's name. It removes that adjective from the list, so no two zombies have the same name. Put more adjectives in the list than the number of zombies in your game.

To put two zombies in a room, open the room's _Scripts_ tab. Add this to "Before entering the room for the first time":

```quest
SpawnZombie (this)
SpawnZombie (this)
```

You can call `SpawnZombie` from any script, for example when the player starts a car alarm.

## Attacking

Add a command with the pattern `attack #object#; hit #object#; kill #object#`, and this script:

```quest
weapon = GetAttribute(game.pov, "equipped")
if (weapon = null) {
  weapon = game.pov
}
if (object = game.pov or not HasInt(object, "health")) {
  msg ("You can't attack that.")
}
else if (GetBoolean(object, "dead")) {
  msg ("It's already dead.")
}
else {
  DoAttack (game.pov, weapon, object, false)
}
```

The player's `equipped` attribute holds the weapon that the player has ready. `GetAttribute` gives `null` if it is not set yet. Then the player fights with their hands. The player can attack anything that has `health`, but not themselves.

Commands do not add themselves to an object's link menu. So on the zombie's _Object_ tab, add "Attack" and "Shoot" to its "Display verbs".

## Equipping weapons

Add a command with the pattern `equip #object#; wield #object#`:

```quest
if (object = game.pov or not HasAttribute(object, "damage")) {
  msg ("You can't equip that.")
}
else if (not object.parent = game.pov) {
  msg ("You aren't carrying " + object.article + ".")
}
else if (object = GetAttribute(game.pov, "equipped")) {
  msg ("You already have your " + GetDisplayAlias(object) + " ready.")
}
else {
  game.pov.equipped = object
  msg ("You ready your " + GetDisplayAlias(object) + ".")
}
```

Each object with a `damage` attribute is a weapon. Then add a command with the pattern `unequip #object#`:

```quest
if (not object = GetAttribute(game.pov, "equipped")) {
  msg ("You don't have " + object.article + " ready.")
}
else {
  game.pov.equipped = null
  msg ("You put away your " + GetDisplayAlias(object) + ".")
}
```

Both commands use `GetDisplayAlias`, so the messages give the name of the weapon that the player chose.

## Firearms

Add a pistol, and select "Object can be taken". Give it the four weapon attributes for when the player hits with it. Then add the firearm attributes and its ammunition:

| Attribute | Type | Value |
|---|---|---|
| `attack` | Integer | 0 |
| `damage` | Integer | 2 |
| `hitmsg` | String | `You pistol-whip #target#.` |
| `missmsg` | String | `You swing the pistol at #target# and miss.` |
| `firearmattack` | Integer | 5 |
| `firearmdamage` | String | `2d6` |
| `firearmhitmsg` | String | `You shoot #target#.` |
| `firearmmissmsg` | String | `You fire at #target# and miss.` |
| `ammo` | Integer | 2 |
| `maxammo` | Integer | 6 |

`ammo` is the number of rounds in the pistol. Set its description to show them:

```
A battered pistol, with {pistol.ammo} of {pistol.maxammo} rounds loaded.
```

The spare bullets are the player's:

1. Give the player object a `bullets` attribute. Make it an Integer, for example 4.
2. To show it in the status pane, add `bullets` to "Status attributes" at the top of the _Attributes_ tab.
3. Set its format to `Bullets: !`. See [Status attributes](/reference/attributes/status).

Add a command with the pattern `shoot #object#`:

```quest
weapon = GetAttribute(game.pov, "equipped")
if (weapon = null) {
  weapon = game.pov
}
if (object = game.pov or not HasInt(object, "health")) {
  msg ("You can't shoot that.")
}
else if (GetBoolean(object, "dead")) {
  msg ("It's already dead.")
}
else if (not HasInt(weapon, "ammo")) {
  msg ("You haven't got a gun ready.")
}
else if (weapon.ammo = 0) {
  msg ("Click. Your " + GetDisplayAlias(weapon) + " is empty.")
}
else {
  DoAttack (game.pov, weapon, object, true)
}
```

A weapon with an `ammo` attribute is a firearm. When the pistol is empty, the player can still ATTACK with it. Then it uses its usual `attack` and `damage`.

Then add a command with the pattern `reload #object#`:

```quest
if (not HasInt(object, "ammo")) {
  msg ("You can't reload " + object.article + ".")
}
else if (object.ammo = object.maxammo) {
  msg ("It's already fully loaded.")
}
else if (game.pov.bullets = 0) {
  msg ("You haven't got any bullets left.")
}
else {
  n = object.maxammo - object.ammo
  if (n > game.pov.bullets) {
    n = game.pov.bullets
  }
  object.ammo = object.ammo + n
  game.pov.bullets = game.pov.bullets - n
  msg ("You load " + n + " bullets into your " + GetDisplayAlias(object) + ".")
}
```

## Monsters fighting back

Each zombie attack is an object with the same four attributes as a weapon. Put them in the `offstage` room with the zombie. Give them the names in the zombie's `attacks` list. The zombie's name replaces `#Attacker#`:

| Object | `attack` | `damage` | `hitmsg` | `missmsg` |
|---|---|---|---|---|
| `zombie_bite` | 0 | `1d8` | `#Attacker# sinks its teeth into your arm.` | `#Attacker# snaps at you, but you pull away.` |
| `zombie_claw` | 2 | `1d4` | `#Attacker# rakes its nails across your face.` | `#Attacker# claws at you and misses.` |
| `zombie_vomit` | -2 | `2d6` | `#Attacker# vomits all over you.` | `#Attacker# retches, but nothing comes up.` |

Now add a turn script:

1. Select the `game` object, and open its _Scripts_ tab.
2. Below the turn scripts list, click "+ Add Turn Script".
3. Select "Enabled when the game begins".
4. Give it this script:

```quest
foreach (obj, GetDirectChildren(game.pov.parent)) {
  if (HasAttribute(obj, "attacks") and not GetBoolean(obj, "dead") and game.pov.health > 0) {
    DoAttack (obj, GetObject(PickOneString(obj.attacks)), game.pov, false)
  }
}
```

After each turn, each living zombie in the room picks one of its attacks at random, and uses it on the player. The script checks `game.pov.health`, so the other zombies stop when the player is dead.

Turn scripts run only when Quest Viva understands the command. So a typing mistake does not give the zombies a free attack.

A different monster can use the same attacks, or have its own attacks in its `attacks` list. To make one attack more likely than the others, put it in the list two times.

## Looting

Add a second off-stage room called `loot`. In it, put the things that the player can find on a body, for example a tin of beans and a chocolate bar. Make them [edible](/howto/objects/food), and set "Change health by", so that they give the player health.

On the zombie's _Verbs_ tab, add "search", and select "Run a script":

```quest
if (not GetBoolean(this, "dead")) {
  msg ("Not while it's still moving!")
}
else if (GetBoolean(this, "searched")) {
  msg ("You've already searched it.")
}
else {
  this.searched = true
  if (RandomChance(50)) {
    n = DiceRoll("2d3")
    game.pov.bullets = game.pov.bullets + n
    msg ("You find " + n + " bullets.")
  }
  else {
    item = CloneObjectAndMoveHere(PickOneChild(loot))
    msg ("You find " + GetDisplayName(item) + ".")
  }
}
```

Half of the time, the body has two to six bullets. If not, `PickOneChild` picks one of the things in the `loot` room. Then `CloneObjectAndMoveHere` puts a copy of it on the ground. So the player can find the same item more than one time.

## Playing it

```
> equip pistol
You ready your pistol.
The rotting zombie sinks its teeth into your arm. (1 damage)
The groaning zombie vomits all over you. (7 damage)

> shoot rotting zombie
You shoot the rotting zombie. (9 damage)
The rotting zombie rakes its nails across your face. (3 damage)
The groaning zombie rakes its nails across your face. (2 damage)

> shoot rotting zombie
You shoot the rotting zombie. (7 damage)
The rotting zombie falls to the ground and lies still.
The groaning zombie retches, but nothing comes up.

> search rotting zombie
You find a chocolate bar.
The groaning zombie sinks its teeth into your arm. (2 damage)
```

## Taking it further

- **Critical hits**: in `DoAttack`, make a roll of more than 18 a critical hit, and double the damage.
- **Armour**: give the player a `defence` attribute. Make it larger when the player wears something. See [Wearables](/howto/objects/clothing).
- **Zombies that follow**: when the player leaves a room, move the living zombies into the player's new room. See [NPCs that move](/howto/characters/moving).
- **Other monsters**: make a different prototype, with its own `health`, `defence` and `attacks`. The commands, `DoAttack` and the turn script work for all objects with `health` and an `attacks` list.
