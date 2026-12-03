# Docs style guide

The rules for writing pages on the docs site (`site/src/content/docs/`).
Most pages use "STE-lite". The tutorials, the home page and the release notes
use only part of it.

## STE-lite

STE-lite is a subset of [ASD-STE100 Simplified Technical
English](https://www.asd-ste100.org/). STE was made for aircraft maintenance
manuals. Its short sentences and fixed words are easy to scan. They are also
easy for a person who reads English as a second language, for machine
translation and for AI agents. We do not use all of STE. Its approved
dictionary is not openly licensed, and some of its words read stiffly in
documentation about games.

### Where it applies

| Folder | STE-lite? |
| --- | --- |
| `howto/` | Yes |
| `reference/` | Yes |
| `publishing/`, and pages about `qv` | Yes |
| `customise/` | Yes |
| `understanding/` | Yes |
| `contribute/`, `download.mdx`, `privacy.md`, `intro.md` | Yes |
| `tutorial/` | Only for steps and words. Tutorials teach, and their voice is part of that. Write each set of clicks as numbered steps, use the words table, and keep the editor labels correct. The prose can keep its longer sentences. |
| `whats-new.md`, `index.mdx` | Only for steps and words, as for `tutorial/`. The home page sells, and the release notes report. |

The agent skill in `plugins/questviva/skills/questviva/` follows STE-lite too,
because AI agents read it.

### Sentences and paragraphs

- A sentence in a numbered step has 20 words or fewer.
- Any other sentence has 25 words or fewer.
- A paragraph has 6 sentences or fewer, and one topic.
- An inline `code` span, a link or a "quoted" piece of text counts as one
  word. So a long editor label or game message in quotes does not push a
  sentence over the limit.

### Instructions

- Write a procedure as numbered steps.
- Give one action in each step. "Open the _Switchable_ tab" and "Select
  'Can be switched on/off'" are two steps.
- Use the imperative: "Select **Scenery**", not "You should select
  **Scenery**" or "Scenery can be selected".
- Put a condition before the action: "If the object is a container, select
  …".
- Put a warning before the step it applies to, not after it.

### Grammar

- Use the active voice. "Quest Viva shows the message", not "the message is
  shown".
- Use simple tenses: present, past and future.
- Do not use phrasal verbs when a single verb exists: "remove", not "take
  out"; "choose", not "pick out". Player commands such as `TURN ON` and
  `PICK UP` are names, so this rule does not apply to them.
- Do not use dashes to join two ideas in one sentence. Write two sentences, or
  join them with "so", "because" or "but".

### Words

- Use one word for one concept, and one meaning for one word. For example,
  "show" is what Quest Viva does with text. Do not also use "print",
  "display" and "output" for it in prose. Script command names such as `msg`
  are names, so this rule does not apply to them.
- Use the exact label of an editor control, in quotes or bold, even if it
  breaks a rule here. It is the text that the author sees.
- Quest Viva terms such as object, attribute, verb, command, type and script
  are technical names. Use them with their Quest Viva meaning only.
- Use plain connectives: "so", "because", "but", "then", "also".
- Use the possessive: "the object's _Inventory_ tab", not "the _Inventory_
  tab of the object". Keep "of" when the possessive makes a long chain, such
  as "the description of the room that the object is in".
- Use the everyday word, not a formal one. Short sentences already make the
  text simple. Formal words only make it stiff.

These words are not house style. The check rejects them:

| Do not use | Use |
| --- | --- |
| thus, hence, therefore | so |
| in order to | to |
| whilst | while |
| utilise, utilize | use |
| operate (for something that works; "operating system" is fine) | work |
| sufficient | enough |
| occur | happen |

These words are not rejected by the check, but use the everyday word when it
means the same:

| Formal | Everyday |
| --- | --- |
| examine (a value, in a script) | check |
| sequence | order |
| usual (object, exit) | ordinary |
| unserviceable | unusable |
| immediately (for position) | directly |

"Examine" is still correct for the player's `EXAMINE` command.

### Where STE-lite is different from STE

- We do not use STE's approved dictionary. Use common, everyday words with
  one meaning instead, such as "so", "work" and "check".
- Quoted text counts as one word for the sentence limits.
- Contractions are not permitted in STE. Avoid them in STE-lite pages too, but
  do not change a quoted game message.

### Rewriting a page

Short, plain sentences make a vague claim easy to see. If a sentence sounds
odd after you simplify it, the original was possibly vague or incorrect too.
Find out what the original meant, then write that. Do not only change the
words.

For example, the old Annotations text said that notes are for "the things
that do not fit anywhere else". The plain version, "things that have no other
location", showed that this is not true: the notes could go in a separate
document. Their real purpose is notes about one room, so the page now says
"Use it for notes about that room".

After a rewrite, read the page again as a whole. Make sure that each sentence
still says something true and useful, and that no step or condition was lost.
The check cannot find these problems.

## The check

`npm run check-style` in `site/` checks each page in the docs and each file of
the agent skill, in
[`site/scripts/check-style.mjs`](../site/scripts/check-style.mjs).
It checks the sentence and paragraph lengths and the words in the table
above. On the pages in `LIGHT_PAGES` (`tutorial/`, the home page and the
release notes), it checks only the numbered steps and the words.
CI runs it before the site build. A person must check the other rules.

A new page is checked when you add it, so you do not need to list it. If a new
page needs only the lighter check, add it to `LIGHT_PAGES` and to the table
above. To see the pages with the most long sentences, run
`node scripts/check-style.mjs --report`.
