---
title: Designing an RPG-style game
description: Questions to settle before you build an RPG-style game, and the parts Quest Viva already provides
---

In an RPG-style game, statistics define the player's character, for example strength, hit points and magic. Whether an action succeeds depends partly on these numbers, and partly on chance. Usually the statistics change during the game, and combat is a large part of it.

This page helps you decide what your game system needs before you start to build it. It also lists what Quest Viva already gives you. The other pages in this section show how to build the parts:

- [Character creation](/howto/player/character-creation) - ask the player for a name and a class at the start of the game.
- [A simple combat system](/howto/rpg/combat) - monsters, weapons and attacks.
- [Spells and magic](/howto/rpg/spells) - spells that the player learns and casts, with a mana cost.

## Designing the game system

RPG-style games are big. You must design a game system, write the scripts for it, and then make a world that uses it. Decide how the game plays before you open the editor. Do not think about the code yet. Think about what the player sees and does.

Each rule that you add makes the game more difficult to build and to test. So keep the system as simple as possible. But the player also needs real choices. If the sword always does more damage than the dagger, there is no decision to make. If the dagger is better against some enemies, the choice of weapon becomes part of the game.

Answer these questions, and write down your answers.

### Stats

What statistics define the player's character? Why is each one important during the game? For example, why does a player want good charisma?

### Mechanics

How does an attack work? In a tabletop game, which dice would you roll, and which result is a hit? How do you calculate the damage?

### Turns or real time?

Does the game use turns, where the player attacks and then the monsters attack? Or do monsters attack every few seconds, whatever the player does? Real time is more exciting, but it is more difficult to build and to balance. If you use real time, do the player's attacks need a cooldown?

### Defence

What does armour do? Is it one outfit, or separate pieces? Is there a disadvantage when the player wears it? In a science fiction game, a shield can absorb damage until it is empty.

Can the player parry or dodge? Which weapons can parry, and how does the player choose to do it?

### Attack

How often does each weapon hit, and how much damage does it do? How are a dagger, a polearm and a flail different, and when is each one the best choice?

How do ranged attacks work? Can the player shoot into the next room? Do you count ammunition?

### Positioning

Is position important? In most text adventures, the player is just in a room. But tabletop RPGs often use positions, for example to attack from the side or from behind, or from higher ground. If you record positions, how does the player move? How does the game tell the player where everyone is? Do you record which direction the player and the monsters face?

### Injuries

Do you record each wound, the damage to each part of the body, or only a total? How does the player heal, and what heals?

### Equipment

Can weapons, armour and shields break or wear out? Can the player repair them?

### Stealth

Can the player go past enemies quietly, or attack them by surprise? Can monsters do the same to the player?

### Magic and special effects

Is there magic? Can it make attack, armour or defence better? Does a spell cost something, for example magic points or a scroll that the player uses up? How does the player get it back? What about magic items, poison and venom?

How do you handle monsters with special abilities? For example, a monster can reflect spells, explode when it dies, or make the player's weapon rust.

### Companions

Can the player get a companion to help, for example a recruit, an elemental or a zombie? When there is more than one target, how does a monster decide which one to attack?

## What's built in

Quest Viva does not have a combat system. But many of the parts that you need are already there.

| You need | Use |
|---|---|
| Hit points, with something happening at zero | The **Health** feature. On the `game` object's _Features_ tab, select "Health". The player starts with 100, and the status pane shows it. You can set a script to run when it gets to zero. See [Score, health and money](/howto/score/score-health-money#health). |
| Gold or other currency | The **Money** feature, on the same tab. |
| Other statistics shown on screen | [Status attributes](/reference/attributes/status). The status pane can show any attribute of the player or the `game` object, such as strength, mana or experience points. |
| Dice rolls and random events | [Random functions](/reference/functions/random): `DiceRoll`, `RandomChance` and `GetRandomInt`. To pick something at random, use `PickOneString`, `PickOneObject`, `PickOneChild`, `PickOneExit` and the functions like them. |
| Many monsters of the same kind | [Clones](/howto/scripting/clones). Make one monster in the editor, and keep it in a place that the player cannot get to. Then copy it into the game with `CloneObjectAndMove`. |
| Monsters that act after each turn | [Turn scripts](/howto/time/time-turns-and-timers#turn-scripts), which run at the end of each turn. |
| Real-time combat | [Timers](/howto/time/time-turns-and-timers#real-time-timers), which run a script every few seconds. |

`DiceRoll` uses the usual tabletop dice notation. So a weapon can keep its damage in a string attribute, such as `"2d6+1"`:

```quest
damage = DiceRoll("2d6+1")
if (RandomChance(10)) {
  msg ("A critical hit!")
  damage = damage * 2
}
msg (PickOneString(Split("The zombie groans.;The zombie lurches towards you.", ";")))
```

`RandomChance(10)` is true 10% of the time. `PickOneString` selects one string from a list.

There are also libraries for combat and other RPG features, which people wrote for Quest 5. Nobody has tested them with Quest Viva. So try a library in a test game before you use it in your game.
