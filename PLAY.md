# OpenWorld Play — specification

Version 0.4.0 (draft) · for [OpenWorld Format](SPEC.md) 0.19 · [changes](CHANGELOG-PLAY.md) · machine-readable schema in [`schema/play.schema.json`](schema/play.schema.json) · reference implementation in [openworld-core](https://github.com/openworld-format/core) (`openworld-core/play`)

## Contents

1. [Introduction](#1-introduction)
2. [The world as prepared and a game's copy](#2-the-world-as-prepared-and-a-games-copy)
3. [A play file](#3-a-play-file)
4. [Parties](#4-parties)
5. [The log](#5-the-log)
6. [Actions](#6-actions)
7. [Replaying](#7-replaying)
8. [Computations](#8-computations)
9. [The player view](#9-the-player-view)
10. [Converting the play state of 0.16 and earlier](#10-converting-the-play-state-of-016-and-earlier)
11. [Versioning](#11-versioning)
- [Appendix A. An example: the goblins](#appendix-a-an-example-the-goblins)

---

## 1. Introduction

### 1.1 What it is

A world, as the [specification](SPEC.md) describes it, is what a game master prepares. **Play** is what happens in it: a party enters a room, opens a door, springs a trap, kills two goblins and loses sight of the third. This document defines how that is written down so that tools agree on it: the **characters** and **parties** of a game, and the **log** of what they did.

Three things keep the layers apart:

1. **The world as prepared** (`barovia.owf`). What is there before anyone plays. Published, shared, and **never changed by a game**.
2. **A game's copy** of it (SPEC §5.3). The same format, made for one game, saying how things are **now**: a door opened, a trap disarmed, a chest taken, a group of goblins dead. Several parties of one game act in the same copy, so the second finds the room the first one looted. Two games in one world are two copies.
3. **The play**, a file of this format: the **log** of the actions taken in one game, and the characters. The log is the truth. The game's copy is the world as prepared with the log replayed on it, and so are the parties and what they know; a saved copy is a cache that can always be rebuilt.

Beside them stands the **host**: the application or the person that plays the game (a virtual tabletop, a viewer, a game master with a notebook). The rules, the dice, combat, hit points, inventories and what follows from the characters (the party moves at its slowest character's pace, sees with its best darkvision) belong to the host, which keeps its own record of each character, as it keeps the stat block of a creature. It reports **outcomes** to play as actions.

**No game system in play.** An action is a **fact** ("the trap was disarmed"), never an attempt ("tries to disarm"). Where the world asks for dice (the encounter tables), the host rolls them and the results are written in the log, so that replaying it gives the same game.

*Rule of thumb.* If the next party would see the difference, it is the world (the copy). If only the party that did it knows, it is play.

### 1.2 Where each thing is

| Thing | Where | How |
| --- | --- | --- |
| Places, passages, objects, clues, documents | The world | SPEC |
| A door open, closed, locked | The copy | `closure` |
| A trap set or not | The copy | `armed` (that it went off once is in the log) |
| A light source burning or out | The copy | `light.lit` |
| Loot taken | The copy | `taken` |
| A mob or an npc alive, awake, its attitude, captured | The copy | `alive`, `conscious`, `attitude`, `captured` |
| How many of a group, how much of a loot | The copy | `count`, `quantity` |
| Where a thing is, or that nobody knows | The copy | `parent`, possibly none |
| An event that has happened; the entries used of a table | The copy | `happened`, `used` |
| Dawn and dusk | The world | `day` (SPEC §5.2) |
| Found (a secret door, a hidden object, a trap's `detect`, a hidden side) | The party | §4 |
| Clues seen, documents given | The party | §4 |
| Visited, where it is | The party | §4 |
| The clock; the leftover of the journey | The party | §4 |
| The characters (an id, a name, a link to the host's record) | Play | §3.2; what they can do and how they combine into a party's is the host's |
| The cost of a kind of ground | The world | SPEC §13.10 |
| Routes, encounters on a journey, how lit a cell is | Computation of play | §8 |
| What a party carries; combat; rules | The host | |
| Exits, indexes, reachability, display names | The world, derived | SPEC §13 |

### 1.3 Notation and conformance

The key words MUST, MUST NOT, REQUIRED, SHOULD, SHOULD NOT, RECOMMENDED and MAY are used as in RFC 2119 and RFC 8174 when they appear in capitals. Sections are normative unless marked *informative*; examples are informative. "SPEC §x" is a section of [SPEC.md](SPEC.md).

| Class | Must |
| --- | --- |
| **Play file** | Pass `schema/play.schema.json` and the rules of §3 and §5. |
| **Producer** (a host, an editor that records a game) | Write an action only after it applied to the game as it stood (§5.2). Write the results of the dice it rolled (§6.2). Never write into the world as prepared. |
| **Consumer** (a viewer, a tool that replays) | Replay a log as §7 says, stop at the first action that does not apply (§5.2), and compute what §8 defines as it defines it. |

A consumer MAY support only part of play (for instance, only the log of the world's state), and then MUST still read the whole file and say which actions it did not apply.

## 2. The world as prepared and a game's copy

*Informative; the rules are SPEC §5.3.* A world as prepared is a `.owf` file. A game's copy is a `.owf` file as well, with `game` in its world info naming the world as prepared it was made from. The copy differs from the world as prepared only by what the actions of §6 change:

- the state attributes: `closure`, `armed`, `light.lit`, `count`, `quantity`, `parent`, `taken`, `alive`, `conscious`, `happened`, `used`, `attitude`, `captured`;
- objects added by actions (§6.4): a group that split in two, a mob an encounter brought, an NPC the GM made up;
- the absence of `parent` on an `npc` or a `mob` whose whereabouts nobody knows, and on a `loot` that is gone.

Nothing else changes, and no object is ever removed: ids are never reused (SPEC §4.1). The copy's `version` is the later of the world's own and `"0.19"`, because it may hold attributes of 0.18 and 0.19 (a parentless loot, SPEC §5.3, is allowed only from 0.19).

A consumer that has the world as prepared and the log can always build the copy (§7). A saved copy says how many actions it applied (`game.applied`), so that a consumer can tell that it lags behind the log, and replay the rest.

## 3. A play file

### 3.1 Top level

A play file is one JSON document (RFC 8259), UTF-8, whose name SHOULD end in `.play.json`. Its schema is [`schema/play.schema.json`](schema/play.schema.json).

```json
{
  "format": "openworld-play",
  "play": "0.4",
  "world": { "title": "Brackenford", "version": "0.19", "sha256": "2f0d…aa0" },
  "start": "08:00",
  "characters": [ { "id": "tamsin", "name": "Tamsin Reed", "ext": { "my-host": { "sheet": "c-17" } } } ],
  "log": [ { "do": "form", "party": "company", "characters": ["tamsin"], "place": "bf-cave-mouth" } ]
}
```

| Key | Value | Meaning |
| --- | --- | --- |
| `$schema` | string | OPTIONAL. Carries no meaning. |
| `format` | `"openworld-play"` | REQUIRED. |
| `play` | string `"<major>.<minor>"` | REQUIRED. The version of this document the file follows (§11). |
| `world` | `{ title, version, sha256 }` | REQUIRED. The world as prepared the log applies to: its `world.title`, its `version`, and the SHA-256, in 64 lowercase hexadecimal digits, of **the bytes of its `.owf` file**. |
| `start` | time of day `"HH:MM"` | OPTIONAL. The time of day at clock 0 (§8.3). Default: the world's dawn. |
| `characters` | list of characters | OPTIONAL. The characters the game starts with (§3.2). It is the same as an `add-character` action for each, before the first action of the log. |
| `log` | list of actions | REQUIRED. In the order they happened (§5). It MAY be empty. |

No other key is allowed.

**A log is not replayed on another world.** Except a move by a host (below), a consumer MUST NOT replay a log on a world whose `world.title` or `version` differs from `world` here, nor, when it can compute the SHA-256 of the file it read, whose hash differs. It says so, and does nothing else. (A consumer that only has the parsed world and cannot hash the bytes MAY skip the hash, and SHOULD say so.)

**Moving a log to another file of the world.** The rule above stands for every consumer but one. One kind of consumer is allowed more: a **host**, when the GM asks it to move a play to another file of the world, for instance to a new version of the same world. The host:

1. replays the log on the new world, action by action as §5.2 says, but **does not stop** at an action that does not apply: it leaves that action out and goes on, and reports each one it left out, with its **index** (from 0, in the old log) and the reason. Actions that depended on one left out may fail in turn (a `take` of an object that no longer exists, an `open` in a party that was never formed): they are left out and reported in the same way;
2. writes the new `world` header (`title`, `version` and `sha256` of the new file) and the log of the actions that applied, in their order. The header's `characters` are added to the new game as in §7; one that cannot be added is left out and reported, without a log index. `start` is kept. The moved play's `play` is the host's own version of this document (§11);
3. **refuses a play of a higher minor version than the host reads** (§11): what follows an action it does not know cannot be trusted, so it moves nothing; and
4. **never moves silently**: the GM sees what was left out, before or as the new play is written.

The new world's `title` MAY differ from the old one, **when the GM asks for it**: the host cannot know that a renamed world is the same one, and the GM can. Without that request, a different `title` is refused as above. A consumer that is not such a host, or that has no request from the GM, keeps the rule: no replay on another world.

**One exception to `sha256` being REQUIRED.** A converter that has neither the bytes of the world nor their hash (§10) leaves `world.sha256` out. Such a play is **incomplete** and does not pass the schema. The host MUST add `sha256` before it writes the play or passes it on. Everywhere else the key is required.

### 3.2 Characters

A **character** is `{ id, name, ext? }`:

- `id` is an id (SPEC §4.1), unique among the characters and parties of the file. (The ids of play and the ids of the world are separate: a character and a place may share one. The ids of objects that actions add, §6.4, are world ids.)
- `ext` is where a host links its own record of the character, as the `catalog` hint of a mob links a stat block (SPEC §4.6). Its keys are namespaces and its values are objects of any shape (SPEC §4.7): `{ "my-host": { "sheet": "c-17" } }`. Play carries it and reads none of it.

**Play agrees on no characteristics.** What a character can do (how far it travels in a day, what it sees in the dark, how it fights) depends on the game system and is the host's, as the statistics of a creature are: the world names the creature, a catalog says what it is. Play does not keep them. The host gives what a computation needs **with the action or the call that needs it**: the pace of a party with the `travel` of a `go` (§6.2), and the lights its party carries and what its characters can see in the dark when it works out the light of a place (§8.4).

*Deprecated in 0.4.0.* `characteristics` (on a character and in `add-character`) and the action `set-characteristics` are still read, so that a play file of 0.3 stays valid: a minor version only adds. A host no longer writes them, and a tool ignores them: no computation uses them, and it MUST NOT take a pace or a darkvision from them. **Ignoring is not dropping**: a replay keeps `characteristics` on the characters that an `add-character` or a `set-characteristics` gave them, carried unread, as play always carried the keys it does not know. There is no action to set `ext` after the character is added. A host that stored its own link there (a character id of its own, say) moves it to `ext`.

**Characters do not die in play.** Play keeps no life or death for a character: no action says that one died, and none brings one back. A character who dies stays in the game, in its party; the host keeps death on its side (a character sheet), as it keeps hit points. `remove-character` (§6.1) is for a character who **leaves for good**: retired, deleted, the player gone. A character who comes back after leaving (a player returns, a retired character is taken up again) is added again with `add-character` under a **new id**, since an id is never reused.

## 4. Parties

A game has **parties**. A party is a group of characters that act, move and know together: all together, or after a `split` (§6.1), one party here and another there. A party is never written as a whole: it **derives from the log** (§7), and has:

| Part | Meaning |
| --- | --- |
| `id` | Its id (§3.2). |
| `characters` | Its characters: one or more. A character is in at most one party. A character that left the game (`remove-character`, §6.1) is in none. |
| `place` | The location it is in now. |
| `clock` | Minutes since the game started, for this party: a real number, never rounded. Each party has its own, and two parties' clocks need not agree. Only actions move it (§6.2). |
| `visited` | The locations it has been in, in the order it first was. |
| `found` | What it has found: ids of hidden objects and of traps whose `detect` it has passed, and `<passage>:a` or `<passage>:b` for the hidden side of a passage found from that end (§6.5). |
| `seen` | The ids of clues and places it has seen (§6.5). |
| `given` | The ids of documents it was given (§6.5). |
| `held` | The loot it took and still holds: a loot joins on its `take`, and leaves when any `place` moves it, when a `remove` takes it away, or when **another party** takes it: a `take` moves the loot from the `held` of the party that held it to the taker's. For an **effect**, a `take` of a loot another party holds is impossible (§6.6); a `take` the GM writes (§6.3 allows it) moves it. It is what the condition `has` asks (SPEC §10.12). |
| `first` | The locations it is on its **first visit** to: one joins when the party comes to be in it, or within it, and none of the party's `visited` (before this action) was in it or within it; it leaves when the party's place is outside it. Derived at replay, like the rest. It is what the condition `first_visit` asks (SPEC §10.12). |
| `leftover` | What remains of the progress towards the next encounter roll when its last journey ended: a number, 0 ≤ r < 1 (§8.2). 0 at first. |

Knowing is not changing: what a party found is **not** found for the next one. What a party knows can be taken back (`forget`, §6.5), for a mistake of the GM's. Opening a door is the world's (the copy); knowing that there is a secret door behind the tapestry is the party's.

**Night** for a party follows from its clock and the world's dawn and dusk (§8.3). The **player view** of a party is derived from all of this (§9).

## 5. The log

### 5.1 Actions

The `log` is a list of **actions**, in order. Each is a JSON object with:

| Key | Value | Meaning |
| --- | --- | --- |
| `do` | string | REQUIRED. What the action is (§6). |
| `party` | id | REQUIRED, except in `set-characteristics` and `remove-character`, where it is forbidden, and in `add-character`, where it is OPTIONAL (§6.1). The party that acts: the one the action is **about**. In `form` it is the id of the new party. |
| *others* | | The fields of the action (§6). |
| `note` | string | OPTIONAL. For people. No tool reads it, and a tool that rewrites a log SHOULD keep it. |
| `cause` | `{ chain, by }` | OPTIONAL. Why the action was written, when a reaction of the world wrote it (§6.6): `chain` is an id shared by all the actions one chain of reactions wrote, made by the host and unique in the log; `by` is a string saying what started it, such as `event:alarm`, `fixture:lever:Pull the lever`, `trap:bone-snare`, `npc:brother-alder:Give the iron key`, `on:search:hall`. A replay ignores it entirely (§7). It is meant for the actions a reaction wrote, but **any action may carry it** (a GM may tag one). `by` is free text for people and tools: the forms above are examples, not a grammar. It is for a host that shows why an action is there, or undoes a whole chain. |

No other key is allowed. Each action is a **fact**: it says what is now so, not what was tried. A log has no "failed to open"; the host writes `open` when the door opened.

Time moves only through `go` and `wait` (§6.2), and for the party named in them. Every other action happens at the clock of its party, and does not move it.

### 5.2 When an action does not apply

An action **does not apply** when: its `do` is not one this version defines; a field is missing, unknown or of the wrong kind; an id it names does not exist in the game (the world, plus what earlier actions added) or is of the wrong type; the party it names has not been formed, or has ended (in a `join`, or because its last character left); or the precondition written with it in §6 does not hold.

A consumer replaying a log (§7) MUST (except a move, §3.1) **stop at the first action that does not apply**, keep the game as it stood before it, and report the **index** of the action (from 0) and the reason. It MUST NOT (except a move, §3.1) skip it and go on, ignore it, or guess what was meant: what follows would rest on something that did not happen. It MAY offer the actions after it, unapplied.

A host that writes an action SHOULD apply it first and write only what applies, so that a log always replays.

An action that **sets a state that is already so** is not an error: killing what is dead, opening what is open, taking what is taken, setting an attitude it already has. It changes nothing. (An action that cannot be true, such as disarming a trap that is not set, is an error: its precondition says so.)

## 6. Actions

Each action below gives its fields, what it changes, and when it does not apply (§5.2, beyond the common causes). "The copy" is the game's copy. "Object" means an object of the world, as SPEC §6 defines it, or one added in the game.

### 6.1 Characters and parties

| Action | Fields | What it does | Does not apply when |
| --- | --- | --- | --- |
| `add-character` | `character` (id), `name`, `ext`?, `party`?, and `characteristics`? (deprecated, §3.2) | Adds a character to the game. Without `party`, in no party; with it, the character joins that party (its `characters` gain it) at once, with what the party knows. | The id is already a character's or a party's, even of a character who left; `party` is not formed or has ended. |
| `remove-character` | `character` | The character leaves its party and the game **for good** (retired, deleted, the player gone; not because it died, §3.2). Its id is never reused, and it can no longer be named: a character that comes back is added again under a new id. When it was the party's **last** character, the party **ends**, as in a `join` (below). `party` is forbidden: the character says which. | The character is unknown or has already left. |
| `set-characteristics` | `character`, `set`? (map), `unset`? (list of keys); at least one | *Deprecated in 0.4.0 (§3.2): a host no longer writes it, a tool ignores what it sets.* Changes the character's characteristics: each key of `set` takes its value (replacing the old whole), each key of `unset` is removed. | The character is unknown. |
| `form` | `party` (the new id), `characters` (one or more), `place`, `clock`? (default 0) | Forms a party of those characters, in `place`, with that clock; its `visited` is `[place]`; the rest is empty. | The id is a character's or a party's, even of one that ended; a character is unknown or already in a party; `place` is not a location a party can be in (§6.2). |
| `split` | `party`, `new` (id), `characters` (one or more) | These characters leave `party` and form the party `new`: same place, clock, leftover and knowledge (`visited`, `found`, `seen`, `given` and `first`, copied; `held` stays with `party`, which keeps the id: the host writes a `take` for `new` when its characters carry something). | `new` is taken; a character is not in `party`; all of them are (a party keeps one character at least). |
| `join` | `party`, `with` | The party `with` ends and its characters join `party`. The knowledge is merged (the union of `visited`, `found`, `seen`, `given`, `first` and `held`; `visited` in the order of `party`'s, then `with`'s new ones). The clock is the **later** of the two, and so is the leftover of the party with the later clock (`party`'s when equal). The id `with` is never reused. | The two are the same, or not in the same place. |

A party that ended, in a `join` or because its last character left, can no longer be named, and its id is never reused. A character that left can no longer be named in `form`, `split`, `set-characteristics` or `add-character` either; the characters of a `join` or a `split` are those still in the game. A party that ended has no player view (§9).

### 6.2 Moving and time

A **place a party can be in** is a location that is not a template, not a group (SPEC §7.7) and not a **`passages` shell**: a location with `access: passages` that has child locations (SPEC §7.2; a leaf with that access is a room, and a place). That includes a root that is such a shell. The host works out which place the party ends in (SPEC §13.4, the entry room) and writes that one.

| Action | Fields | What it does | Does not apply when |
| --- | --- | --- | --- |
| `go` | `to`, `minutes`? or `travel`?, `rolls`? | The party is now in `to`: its `place` is `to`, `to` is added to `visited` (with `travel`, after the locations of the route, below), the clock moves, and with `travel` the leftover is the one the journey ends with. | `to` is not a place a party can be in; `minutes` and `travel` are both given; `rolls` is given without `travel`; with `travel`, there is no route (§8.1), its time is unknown (§8.1), or `rolls` does not match what the journey rolls (below). |
| `wait` | `minutes` (above 0) | The clock moves by `minutes`: a rest, a night's sleep, an hour of search. | |

**`go` without `travel`** is a move between places that needs no route: through a passage, to a neighbour, up or down the hierarchy, or whatever the GM decides. The clock moves by `minutes` (default 0, a real number, never rounded). The leftover stays. `go` does not check that `to` can be reached from where the party is: it is a fact, and may be a jump.

**`go` with `travel`** is a journey along the quickest route of a map (§8.1) from the party's place to `to`. The locations of the cells of the route are visited: take the cells of the route in order, **the start cell included**, and for each the location that holds it (§8.1, "Ends"); each is added to `visited` unless it is already there or was already added by this journey; then `to`. The start cell is in the party's place, which the party has visited, so it never adds anything. Without `travel`, only `to` is added. `travel` is `{ pace, day, slow?, swim? }`:

| Key | Value | Meaning |
| --- | --- | --- |
| `pace` | `{ size, unit }` | The party's pace, as the host worked it out from its characters: a distance per day on open ground. |
| `day` | number above 0, up to 24 | Hours of travel in a day: 8, 10, 12… |
| `slow` | number ≥ 1, default 1 | How many times slower on `difficult` and `wade` ground (the game system's rules, SPEC §7.6). |
| `swim` | boolean, default `false` | Whether the party can cross `swim` ground. |

The clock moves by the **hours of travel** of the route (§8.1) times 60, in minutes: the hours the party actually travelled, not the hours of the days that passed. A journey of three days of eight hours moves the clock by twenty-four hours, and the nights between are the host's to write as `wait` (§8.3 says why it matters).

The journey rolls for encounters on the way (§8.2). `rolls` holds **what the dice said**, one object for each roll the journey makes, in the order along the route:

| Key | Value | Meaning |
| --- | --- | --- |
| `table` | id | The encounter table rolled on. |
| `chance` | integer ≥ 1 | The result of the die of m sides of the table's `chance`, when it has one. |
| `die` | integer ≥ 1 | The result of the table's `die`, in `roll` mode, when the chance (if any) brought an encounter. |

A consumer computes the rolls the journey makes (§8.2) and takes the results from `rolls` in order; the action **does not apply** when `rolls` has fewer or more objects than the journey makes, when `table` is not the table of that roll, when a `chance` or `die` is missing where it is needed (or given where it is not), or when a result is outside its die. What a roll brought is **derived** (the entry whose `range` holds `die`; the next unused entry of a `sequence` table) and reported by the consumer to the host; the host then writes an `encounter` action (§6.3) for each one that happens. `go` itself changes only the party.

A host that does not know yet which rolls the journey makes asks a consumer first (§7, `journey`), rolls what it is told to, and writes the action.

### 6.3 Doors, light, traps, loot, events and tables

| Action | Fields | What it does | Does not apply when |
| --- | --- | --- | --- |
| `open` | `passage` | `closure` becomes `open`. | `closure` is `locked` or `barred`. |
| `close` | `passage` | `closure` becomes `closed`. | `closure` is `locked` or `barred`; the passage's `nature` is `opening` (SPEC §9.4). |
| `lock` | `passage` | `closure` becomes `locked`. | `closure` is `open` or `barred`; the passage's `nature` is `opening`. |
| `unlock` | `passage` | `closure` becomes `closed`: a lock opened, a bar lifted. When `closure` is not `locked` or `barred` it changes nothing (a state already so): it never closes an open door. | |
| `light` | `source` | `light.lit` becomes `true`. | The object has no `light`, or it is `fixed` (SPEC §10.11). |
| `put-out` | `source` | `light.lit` becomes `false`. | The same. |
| `take` | `loot` | `taken` becomes `true`: the loot stays where it lay, in the copy, and the host puts it in an inventory. | The object is not a loot. |
| `trigger` | `trap` | The trap went off: `armed` becomes `false`, unless the trap `resets` (SPEC §10.5), which stays `true`. | The trap is not `armed`. |
| `arm` | `trap` | `armed` becomes `true`. | |
| `disarm` | `trap` | `armed` becomes `false`. | The trap is not `armed`. |
| `happen` | `event` | `happened` becomes `true` for an event with `repeat: once`. An event with `repeat: each` does not change: it can happen again, and the log says that it did. | The object is not an event. |
| `encounter` | `table`, `entry`, `add`?, `parent`? | An entry of an encounter table happened: the one at index `entry` (from 0). In `sequence` mode the index joins the table's `used`; in `roll` mode nothing changes in the table. If the entry has a `mob`: when it is a template (SPEC §11), `add` (a new id, REQUIRED) names the instance made, with `from` the template and as `parent` the `parent` of the action, or else the party's place; when it is not, it is the mob itself, which is **placed** in `parent` (or the party's place), as `place` (§6.4) does, and `add` MUST be absent. When the entry brings no mob, `parent` is ignored. | The object is not a table; `entry` is not an index of its `entries` (resolved through `from`); `add` is missing, taken, or given where the entry brings no template. |

These changes follow SPEC: for `closure`, §9.1; the traps, §10.5; the sources of light, §10.11. A door's `lock` and `key` are the host's: whether the party had the key is for it to say before it writes `unlock`.

### 6.4 Creatures and objects

| Action | Fields | What it does | Does not apply when |
| --- | --- | --- | --- |
| `kill` | `target` | `alive` becomes `false`. The mob or npc stays where it fell, with what it carries (SPEC §6.3), which, for a mob, is reachable now: it is **defeated** (SPEC §10.1). | The object is not a mob or an npc. |
| `revive` | `target` | `alive` becomes `true`. | The same. |
| `knock-out` | `target` | `conscious` becomes `false`: knocked out and left behind, neither dead nor captured. It is **defeated** (SPEC §10.1): a mob's loot is reachable. | The same. |
| `wake` | `target` | `conscious` becomes `true`. | The same. |
| `set-attitude` | `target`, `attitude` | `attitude` takes the value: `hostile`, `wary`, `neutral`, `friendly` or `allied`. | The same. |
| `capture` | `target` | `captured` becomes `true`. | The same. |
| `release` | `target` | `captured` becomes `false`. | The same. |
| `split-group` | `group`, `new` (id), `entries`, `away`? | Some members of a group part ways and become a new object (below). | See below; `away: true` on a loot. |
| `add` | `object` | Adds a new object to the copy. | See below. |
| `place` | `object`, `parent` | `parent` of the object becomes `parent`. A loot that was taken is no longer: `taken` becomes `false`. | The object is a location, a passage or a template; `parent` is not an allowed parent for it (SPEC §6.3), or would make a cycle. |
| `remove` | `object` | The object has no `parent` now: a mob or an npc is nowhere, its whereabouts unknown; a loot is **gone** (sold, lost, given away, used up) and leaves every party's `held`. What sits in it goes with it. | The object is not a mob, an npc or a loot. |

**One object is one group in one condition.** A mob has one `alive`, one `conscious`, one `attitude`, one `captured`, whatever its `creatures` are. So when the members of a group part ways, play splits it. `split-group` takes `group` (a mob, or a loot), `new` (the id of the new object) and `entries`: a list of `{ name, n }`, each naming an entry of the group's `creatures` (or `items`) by its `name`, and how many of it (`n` ≥ 1, at most its `count` or `quantity`) leave.

- The new object is a copy of the group, apart from `id`, and from `creatures` (or `items`), which hold only what left, each with its `count` (or `quantity`) set to `n`. It has the group's `parent`, or none when `away` is `true`, which only a mob may have (a loot that is gone is `remove`d, which leaves it without a parent, SPEC §5.3). It keeps the group's `alive`, `conscious`, `attitude` and `captured`. It has no `from`: the group is resolved first (SPEC §11), and both objects then say their `creatures` (or `items`) themselves. A new loot gets no `coins` and no `light`: they stay with the original. When the original is `taken`, the new loot is `taken` too and joins the `held` of the party that holds the original.
- The group keeps the rest: its entries are reduced by `n`, and an entry that no one is left of is removed. It keeps its own `from`, if it has one, and now says its `creatures` (or `items`) itself, which replace the template's whole (SPEC §11).
- What sits in the group (its loot, its clues) stays with it.
- It does not apply when the object is not a mob or a loot, `new` is taken, an `entries` name is not in the group or is named twice, an `n` is above what there is, or the split would leave the group empty (nothing to keep, or nothing to part: someone must stay, someone must go).

Then the host says what became of each, with ordinary actions: `kill` the one, `place` or `remove` the other. A group can be split again, and a loot likewise (a hoard whose parts go different ways). Appendix A shows four goblins.

**`count` and `quantity` are never 0.** A group with no member left is not a group of 0: it is dead (`alive: false`, with its `count` kept: the number of the dead) or gone from the place (`remove`). A loot all taken is `taken`. So SPEC's `count ≥ 1` and `quantity ≥ 1` stand, in the copy as in the world as prepared.

**`add`** puts an object that did not exist in the copy, such as a mob an encounter brought that is not an instance of a template, or an NPC the GM improvises. `object` is an object as SPEC §6 defines it, complete, with its own `id` and attributes, which MUST follow the world schema, SPEC §15.2, and be a contained object (SPEC §6.1): not a location, not a passage, not a template. It may have `from`. Its `parent`, when it has one, follows SPEC §6.3; an `npc` or a `mob` MAY have none. It does not apply when the id is taken, the object breaks one of those rules, or its `parent` or `from` does not exist. What sits in it is added by the actions after: `add` again, with this object as `parent`.

**`place` and `remove`** move what moves. A mob that fled has no `parent`: it is listed for the GM, not drawn, not a root, not a template; a later `place` puts it in a location again, when the GM decides it comes back. The same goes for an NPC who has gone nobody knows where. A loot with no `parent` is gone: it is not drawn, gives no light and is in no `held`; a later `place` brings it back, no longer `taken`.

### 6.5 Knowledge

| Action | Fields | What it does | Does not apply when |
| --- | --- | --- | --- |
| `find` | `target`, `side`? (`a` or `b`) | The party finds `target`, a hidden object, a trap with `detect`, or a passage that is itself `visibility: hidden`: its id joins `found`. With `side`, `target` is a passage, and `<passage>:<side>` joins `found`: the hidden side found from that end (SPEC §9.2). | `side` is given and `target` is not a passage; `side` is missing and `target` is a passage that is not itself `hidden`; `target` is a location. |
| `see` | `target` | The party has seen a clue or a place: its id joins `seen`. | `target` is neither a clue nor a location. |
| `give` | `document` | The party was given the document, handed over by the GM: its id joins `given` (which holds documents only), and every clue whose parent is the document joins `seen` (SPEC §10.10): the party has seen what reading teaches. | The object is not a document. |
| `forget` | `target`, `side`? (`a` or `b`) | The party forgets `target`: its id (or `<passage>:<side>` with `side`, as in `find`) leaves whichever of `visited`, `found`, `seen` and `given` hold it. | `side` is given and `target` is not a passage; the party knows none of it (the id is in none of the four); `target` is the party's current place. |

**`forget` removes only that id**, from the acting party only. Forgetting a document does not un-see the clues it taught (they stay in `seen` unless forgotten one by one), and forgetting a place does not forget what was found there. It exists for the GM's mistakes older than the last action, which an undo of the host cannot reach: the party was marked as having visited a place, seen a clue or found a secret it did not. It **never changes the game's copy**: a loot taken stays taken, an open door stays open, a trap that went off stays off; the player view (§9) changes only through what the party knows. It is not an error to forget what is in one list and not in another; it does not apply only when the party knows none of it. It does not apply to the party's current place: a party is always in a place it has visited.

A hidden thing found by one party is still hidden for the next (§4). A hidden side that the party **opens from the other end** (SPEC §9.2, `revealed_by: other-side`) is found by it: the host writes `find` with the side. A hidden side whose `revealed_by` is an event is revealed when the event `happened` (§6.3), for everyone, which is why such an event SHOULD be `repeat: once`.

### 6.6 Running the reactions of the world

*Since 0.4.0, with SPEC 0.19.* A world MAY say, beside its prose, what happens when something is done in it: conditions, effects, triggers (SPEC §10.12 to §10.19). A **host** runs them. They are not actions and have no place in the log: **what they cause is written as the actions of §6**, by the host, for the party, and a replay applies those like any other (§7) and runs no reaction, rolls no check and asks nothing. So the log stays the truth and a replay stays the same.

**A happening** is one of:

- **an action** the host has just written, and that applied. A `go` is first the action itself, then the `enter` of each location it brings the party into, then the `clock`, in that order;
- **`enter`**: after a `form`, or a `go` (also one that an effect wrote), that gives the party a place, for each location the party has come to be in, or within, that it was not in or within before, from the outermost in. A `go` with `travel` enters only its destination (the places along the route are visited, not entered);
- **`blocked`**: the party tries a passage and cannot pass it (below). Nothing is written;
- **`clock`**: after a `go` or `wait`, for each `clock` trigger whose `after` is above the party's old clock and at most its new clock, from the least `after` up;
- **a choice**: the players choose a generic action of a place (SPEC §10.16), a fixture action (§10.17), or the host has an npc do one of its `may` (§10.19).

**Which reactions answer.** For an action, `enter`, `blocked` or `clock`: every event and trap whose `when` matches (SPEC §10.14), in the order of the objects of the world, once `from` is resolved (SPEC §11) and templates left out. For a choice: the reactions of the thing chosen. A search or a rest first has the host write the `wait` it took, and a search the `find`s it made (SPEC §10.16): the reactions that answer those actions go first, in the order they were written, then those of `on`.

**The queue.** One happening or choice starts a **chain**, with one queue of reactions, first in, first out:

1. The reactions that answer it join the queue, in the order above.
2. The host takes the first and **tests its `if` then**, against the state at that moment, not before. It runs it.
3. Each action that a run writes is a happening. The reactions that answer it join the **end** of the queue, behind those already waiting: when a reaction R1 writes an action that sets off R3 while R2 waits, R2 runs before R3.
4. A reaction that has already run in the chain, or is already waiting, does not join again. So events that make each other happen end.
5. The chain ends when the queue is empty.

**Running a reaction**, for the party the happening is about:

1. Test its `if`. When it does not hold, stop. An event with `repeat: once` that `happened`, and a trap that is not `armed`, stop too.
2. An event starts by writing `happen`, a trap by writing `trigger`.
3. Take the branch. Without a `check`, it is `then`. With one, the **check** (SPEC §10.15): a condition is tested; an object `{ skill, dc }` is rolled by the host, by the rules of its game system, for the character or the party as the host sees fit; a text is put to the player or the DM. Passed is `then`, failed is `fail`. A trap's check is its `save`, when it has one. A branch that is missing does nothing.
4. **Skipped, or impossible.** The host takes the action of step 2 and the play actions of the branch, in order, and sorts each, against the state the ones before it would leave, as one of three: it **applies** (it changes something); it **changes nothing** (it would leave things as they already are); or it is **impossible**. For an effect, the table below decides which is which. A skipped effect is never written, so the refusal of `trigger` or `disarm` on a trap that is not armed (§6.3) never arises from an effect. An effect that changes nothing is **skipped**: no action is written, and the rest go on. When one is impossible, **none is written and nothing is shown**: the reaction does nothing, `fail` is not run in its place, and the host SHOULD tell the DM or the author. Otherwise it writes the actions that apply, in order, shows each `show` at its place in the list, and makes each `roll`. **A `roll` is rolled during the check**, before anything is written: the roll of §8.2 on the table (its `chance` too, if it has one), and the `encounter` that the result brings, if any (§6.3), counts as one of the actions checked. An `encounter` that cannot be placed is impossible, and the dice are not used again.

| Effect | Changes nothing when | Impossible when |
| --- | --- | --- |
| `open` | `closure` is `open` | `closure` is `locked` or `barred` |
| `close` | `closure` is `closed` | `closure` is `locked` or `barred`; the passage is an `opening` |
| `lock` | `closure` is `locked` | `closure` is `open` or `barred`; the passage is an `opening` |
| `unlock` | `closure` is neither `locked` nor `barred` | |
| `light`, `put-out` | it is already lit, or already out | it has no `light`, or is `fixed` |
| `take` | the party already holds the loot (`held`, §4) | another party holds it |
| `trigger` | the trap is not `armed` | |
| `arm`, `disarm` | the trap is already so | |
| `happen` | the event has `repeat: once` and `happened` | |
| `kill`, `revive`, `knock-out`, `wake`, `capture`, `release`, `set-attitude` | it is already so | the object is not a mob or an npc |
| `remove` | the object has no `parent` | the object is not a mob, an npc or a loot |
| `place` | its `parent` is already that, and it is not a loot that is `taken` or in a party's `held` (putting a taken key back where it lay makes it untaken and takes it out of `held`: that applies) | the `parent` is not allowed for it (SPEC §6.3), it would make a cycle, or the object is a location, a passage or a template |
| `find` | the id is already in `found` | the target is a location, or, without `side`, a passage that is not itself hidden (§6.5) |
| `see` | the id is already in `seen` | the target is neither a clue nor a location |
| `give` | the id is already in `given` | |
| `go` | `to` is the party's place and the clock does not move | `to` is not a place a party can be in (§6.2) |
| `wait`, `show` | never | |
| `roll` | never | the entry's `encounter` cannot be placed |

An id that does not exist, or that is of the wrong type for the effect, is impossible for every effect. A trap that is not armed, triggered by a lever together with the door it opens, is therefore not an error: the door opens and the needle does not fire.

**`happen` and `trigger` that start a run.** The `happen` or `trigger` that a run writes in step 2 does not run that reaction again. A `happen` or `trigger` that **anything else** writes, an effect of another reaction or the GM, makes the event or the trap run, from step 3, with **no `if` test**: whoever wrote it decided. It joins the queue as step 3 of **The queue** above says (the list that begins "The reactions that answer it join the queue", not step 3 of running a reaction); a reaction already waiting keeps its place and takes this mark. A `happen` of an event with `repeat: once` that `happened`, and a `trigger` of a trap that is not `armed`, change nothing (step 4): they are skipped and run nothing.

**Trying a passage.** When the party tries to open or cross a passage, the host does this, and raises `blocked` only when nothing lets the party pass:

- `closed`: it writes `open`, and the party goes.
- `locked`: if the party `has` (SPEC §10.12) a loot of the passage's `key`, it writes `unlock` and `open`. Else, if the passage has a `lock`, it runs that check as step 3 does: passed, it writes `unlock` and `open`; failed, `blocked`. With neither, `blocked`.
- `barred`, or `flow` the other way: `blocked`.

**Disarming.** The players may try to disarm a trap that is `armed` and that the party has found. The host runs its `disarm` check as step 3 does; without one, the party cannot. Passed, it writes `disarm`. Failed, nothing is written: whether a failure sets the trap off is the game's, and if it does the host writes `trigger`, which runs the trap.

**Searching.** The host works out a search as SPEC §10.16 says, rolling the `discovery` and `detect` checks as step 3 does.

**The npc.** The conversation is not the log's (SPEC §10.19). The host MAY write `set-attitude` for an npc **on that npc's own attitude** as the conversation goes, on the word of the DM or the program that plays it; any other change comes only through its `may`, which runs as a reaction.

**`cause`.** A host SHOULD write `cause` (§5.1) on every action a reaction writes, with one `chain` for the whole chain (the queue above) and, in `by`, what started it. A replay does not read it, so it never changes a game.

**Not in the log.** The texts shown, the rolls of checks, and what is said to an npc. A host MAY keep them elsewhere, as a transcript.

## 7. Replaying

*The reference implementation is `openworld-core/play`. What follows is what a consumer does.*

**Replay.** From the world as prepared `W` and a play file `P`:

1. Check that `P.world` is `W` (§3.1). If not, stop.
2. Start a **copy** of `W`, with `game: { of: { title, version, sha256 }, applied: 0 }` in its world info (`of` is `P.world`) and the version raised to `"0.19"` when it was earlier. **Before raising it, every attribute whose default differs between the world's version and 0.18 is written explicitly in the copy**, so that nothing changes meaning: a door's `closure` in a world before 0.4 (`open` by default then, `closed` since), for instance. Resolve nothing else: the copy holds the objects as `W` does, templates included.
3. Add the characters of `P.characters` as `add-character` actions, then apply each action of `P.log` in order (§6), counting `applied`.
4. The result is the **game**: the copy, the characters, the parties (§4) and, when an action did not apply, the index and reason of the first one that did not (§5.2). The copy and the parties are those after the last action that applied.

Replaying is deterministic: the same world and the same log give the same copy and the same parties, bit for bit, since no action asks for chance (§6.2) and the clock is added in the order of the log, as IEEE 754 double-precision numbers. A replay runs **no reaction** of the world (§6.6): what they caused is already in the log. It reads neither `cause` nor `note`.

**What a consumer offers a host**, beyond replay:

- **Apply one action** to a game that is up to date: it checks that it applies, makes the change, and says what follows. An action that does not apply is reported as an **error value**, not thrown, with a **code** and a reason; the game is left as it was. The codes are `action` (unknown or malformed action), `field` (a field missing, unknown or of the wrong kind), `unknown-id`, `wrong-type`, `party` (not formed, or ended), `exists` (an id already taken), `precondition`, `no-route` (a journey with no route or no time), `rolls` (results that do not match the journey), `object` (an `add` that breaks the rules of the world) and `format`/`world` (a play file that is malformed, or made for another world). What follows: the new clock of the party; the **encounters** the journey brought (§6.2); whether the party's night changed (§8.3).
- **Journey**: the rolls a `go` with `travel` would make (§8.2), without dice: for each, the table, the die of its chance (m sides), and its own die, in order, so that the host rolls them and writes the action.
- The computations of §8: a route, the encounters of a journey, the time of day of a party, the light of a plan.
- **The player view** of a party (§9).
- **The reactions** a happening sets off (§6.6): which reactions answer, and in which order. A consumer that computes them reports them; the host rolls, asks and writes the actions.
- **Converting** old play state (§10).

A consumer that saves the copy writes the `.owf` file with `game.applied` set, and keeps the log: the log is the truth.

## 8. Computations

These are computed from a game's copy and the parties of a game; a world as prepared is a copy that no one has played in, with no party.

### 8.1 Measuring a route

The world gives ground and distances; **who travels** is play's and the host's. The quickest way between two places on a hex map, with its distance and time, is measured as follows, so that tools agree. A `go` with `travel` (§6.2) uses it, and so SHOULD any consumer that shows a route. Nothing here is written in the world.

- **The traveller** is given by the `travel` of the `go` (§6.2), or by the host that shows a route: a **pace** (a distance per day on open ground, above 0), a **slow factor** (how many times slower on `difficult` and `wade` ground; a number of 1 or more; its rules are the game system's, SPEC §7.6) and whether they **can swim**: cross `swim` ground. The pace of a party is the host's to make from its characters' records (§3.2); it comes with the action that needs it, and play does not combine them.
- **The map** is one assembled level (SPEC §13.6) of one location, with the neighbours SPEC §8.10 gives if it has a `surface`. Cells exist where a location holds them (SPEC §8.2, a site's `origin` or `footprint`, the parts of groups, SPEC §7.7). A route lies on one level and never changes it. When both ends are on several maps (a place within a placed place is on its ancestors' maps too), it lies on the **nearest** map: going up from the start through the places that hold it, itself first, the first map on which both ends have a cell on a common level. An end with cells on several levels (a group; the map's own location, whose shape is part of every level) uses the level of the other end; when both have several, the first level, in the order `levels` declares, on which both have a cell. A cell held by a child placed on the map is the child's, even when the map's own shape covers it too (SPEC §8.6); that shape holds only the cells no child covers, and between a cell of it and a cell of a child there is a wall unless a passage joins them (the map's location is not a neighbour of its children, SPEC §7.5).
- **How a cell moves** and **the cost of a step**, by the kind of ground of the cell entered, are those of SPEC §13.10: `open` 1; `difficult` and `wade` the slow factor; `swim` 1 for a traveller who can swim and not possible for one who cannot; `impassable` not possible. The cell the route starts on costs nothing, whatever it is.
- **A step** goes from a cell to a neighbour, across one side. It is possible when the cell entered exists, moves in a way the traveller can enter, and the side is not a wall (SPEC §8.3): both cells are in one location; or in two unbounded neighbours (SPEC §7.5); or the side holds a passage (SPEC §8.7) with one end in the first location or in a place within it, and the other in the second or in a place within it (SPEC §7.4, "to it or into it"; for the map's own location, in it itself), that can be crossed from the first (`flow`, SPEC §13.2) and that has no hidden side (SPEC §9.2) and no `length` (its ends are not side by side, SPEC §8.9). A passage with `up` or `down` as the direction of either of its sides is never used, even one drawn in a wall (stairs that go `down` from one end and leave `e` at the other) or between two rooms of one level. Closed, locked or barred doors count as passable: a route measures distance, not the state of the doors.
- **The quickest route** has the lowest total cost (costs differing by less than 10⁻⁹ are equal); between equal ones, the fewest steps. Routes that still tie have the same distance and time, and consumers MAY draw any of them. Where there is none, there is no route.
- **Distance** is the number of steps times `grid.size` (SPEC §8.4), without the slow factor. **Time**, in days, is the total cost times `grid.size`, divided by the pace; in **hours of travel**, that times the hours of travel in a day (`travel.day` of the action, §6.2). Without a `grid` (SPEC §8.5) there are only steps and cost, in cells. `ft`, `mi`, `m` and `km` convert into one another (1 mi = 5280 ft, 1 ft = 0.3048 m, 1 km = 1000 m); the time of any other unit is known only if the pace is in the unit of the grid. Where the time is unknown, a `go` with `travel` is an error (§6.2).
- **Ends.** A place is a location placed on the map or within one that is (a room: the building it is in), or the map's own location, with the cells of its shape that no child covers; a group is all the cells of its parts. A place on one cell starts and ends the route on that cell. A place of several cells uses its **middle cell**: of its cells that the traveller can enter (by how the cell moves: `open`, `difficult`, `wade`, and `swim` for one who can swim), or of all of them when there is none, the one whose centre is nearest to the mean of the centres of that same set, much as a site's name is drawn on the covered cell nearest the middle of its footprint (SPEC §7.4). Centres are points, and distances straight lines, so that nothing depends on the join. On a flat map, the centre of a cell is SPEC Appendix B's `(cx, cy)`. On a cylinder it is the point `(r·sin(2π·cx/width), −cy, r·cos(2π·cx/width))` of a tube of radius `r = width / 2π`, `(cx, cy)` being the same. On a sphere it is in space, as the informative paragraph of SPEC §8.10 gives it, on a sphere of radius 1. Distances that differ by less than 10⁻⁹ of the width of a cell (1 on a flat map and a cylinder; `√(8π / (√3·(10n² + 2)))` on a sphere of radius 1 with `n` divisions) are equal; ties go to the lowest row, then the lowest column, as written on the map (SPEC §8.10). It is always one of the place's own cells, and it is the same for the start and for the end. Whether it can then be reached is not considered: a place cut off by a river has no route on foot. A place on no cell of the map has no route.

*Example.* An unbounded map with `grid: { size: 6, unit: mi }`: the villages Ash at `(0, 0)` and Birch at `(3, 0)`, each one cell; a forest on `(1, 0)` and `(2, 0)`; grassland on `(0, 1)`, `(1, 1)` and `(2, 1)` (row 1 is shifted: its `up-right` is `(x + 1, y − 1)`). From Ash to Birch, for a traveller of pace 24 mi per day:

| Slow factor | Route | Steps | Cost | Distance | Time |
| --- | --- | --- | --- | --- | --- |
| 2 | `(0,1)`, `(1,1)`, `(2,1)`, `(3,0)`: round the forest | 4 | 1 + 1 + 1 + 1 = 4 | 24 mi | 1 day |
| 1.5 | `(1,0)`, `(2,0)`, `(3,0)`: through it, as long as round, with fewer steps | 3 | 1.5 + 1.5 + 1 = 4 | 18 mi | 1 day |

(Through the forest, factor 2, costs 2 + 2 + 1 = 5.)

### 8.2 Encounters on a journey

A party that travels along a route (`go` with `travel`, §6.2) rolls for encounters on the way as follows, so that tools agree. The tables say how often and how likely (`travel`, SPEC §10.8); the traveller's pace and the length of a day of travel come with the action. The leftover below belongs to the party (§4); the entries used up in `sequence` mode belong to the game's copy (`used`, SPEC §10.8). Dice are the host's: the results are written in the action (§6.2), so that a replay gives the same game.

- **Which table.** For a cell, the table with `travel` (after SPEC §11) of the location that holds it (SPEC §8.6; for a part, SPEC §7.7); else of its group; else of the nearest location above that has one, up to the root. A location's tables are those whose `parent` it is; when it has several with `travel`, the first in the order of `objects` counts. When there is none, no rolls are made in that cell.
- **One clock.** The journey keeps one number, its **progress**, which starts at the **leftover** of the party's last journey (0 at first, and always 0 ≤ leftover < 1). Each step of the route takes time, in hours: its cost (§8.1) times `grid.size`, divided by the pace, times the hours of travel in a day (`travel.day`). That time is spent in the cell entered, and adds time / `hours` to the progress, `hours` being the one of that cell's table. A cell with no table adds nothing. The cell the route starts on costs nothing and adds nothing.
- **Rolls.** Each time the progress reaches a whole number, one roll is made, on the table of the cell being entered, at that moment: several can fall in one step, when it is long and the table's `hours` are short. Take the progress back by 1 after each roll. Rolls are made in the order along the route.
- **Rounding.** A progress less than 10⁻⁹ below a whole number counts as having reached it. In practice: add the step's share to the progress; while the progress is at least 1 − 10⁻⁹, make a roll and subtract 1; at the end of the journey the leftover is the progress, taken as 0 if it came out below 0. So 8 hours of travel on a table of 4 hours make exactly 2 rolls, however the steps add up (ten steps of 0.8 hours that sum to 8 do not fall short of the second roll through a rounding error).
- **A roll.** First the chance, if the table has one: roll a die of m sides; there is an encounter on a result of n or less, none otherwise. Then the table. In `roll` mode: roll its `die`; the entry whose `range` holds the result happens; if no entry's range holds it, nothing happens. In `sequence` mode: the next entry not yet used by this table happens: the first whose index in `entries` (from 0) is not in the table's `used` in the game's copy, nor taken by an earlier roll of this same journey; when all are used, nothing happens. An entry happens as SPEC §10.8 says: its `text` and its `mob` (SPEC §11).
- **Where the time is unknown** (§8.1: no `grid`, or a pace that cannot be converted to the unit of the grid) a `go` with `travel` is an error (§6.2): the host writes the move with `minutes`, with no rolls, and the leftover stays as it was.
- **A limit.** A consumer MAY limit the number of rolls it makes in one journey (1,000, say).
- **The host** chooses how many hours of travel make a day (8, 10, 12…) and writes it in each action. A roll happens when the progress says so; **what the dice said** is written in the action, in the order of the rolls (§6.2). That an entry happened, and what it brings, is then written by the host as an `encounter` action (§6.3): a journey only says what was rolled.

*Example.* Pace 24 mi per day, 8 hours of travel in a day, so 3 mi an hour; `grid.size` 6 mi: an open cell takes 2 hours. Slow factor 2. The leftover is 0.25. The route enters four cells: two of the road (open; its table has `travel: { hours: 4, chance: "1 in 6" }`), one of a forest (difficult; its table has `travel: { hours: 2 }`, which is always an encounter) and one of grassland with no table above it.

| Cell entered | Time | Table | Added | Progress | Rolls |
| --- | --- | --- | --- | --- | --- |
| 1, road | 2 h | `hours: 4` | 0.5 | 0.25 + 0.5 = 0.75 | none |
| 2, road | 2 h | `hours: 4` | 0.5 | 1.25 | one, on the road table: a d6, an encounter on 1; then the table. Progress 0.25. |
| 3, forest | 4 h | `hours: 2` | 2 | 2.25 | two, on the forest table, each an encounter. Progress 0.25. |
| 4, grassland | 2 h | none | 0 | 0.25 | none |

Three rolls, two of them in the forest; the leftover of the party for its next journey is 0.25.

### 8.3 Time of day

A party's **time of day** is `(start + clock) mod 1440`, in minutes since midnight, where `start` is the `start` of the play file (§3.1), else the world's `dawn` (SPEC §5.2, default `06:00`), and `clock` the party's clock, in minutes. It is **night** for the party when its time of day is before the world's `dawn` or at or after its `dusk`; **day** otherwise. The `light` of a location (SPEC §7.8) has a half for the day and a half for the night, and the half that applies to a party is the one of its time: `daylight` is `bright` by day and `dark` by night, `{ night: dim }` is dim by night and what the places above give by day. A consumer that shows how lit a place is does so **per party**: two parties of one game may be one in the day and the other in the night.

Because the clock moves by the hours a party actually travelled (§6.2) and by `wait`, a host that wants nights to fall must write the rests: a `wait` of eight hours for a night's sleep. Play does not invent them.

### 8.4 Light on a plan

A consumer that shows how lit the cells of a plan are SHOULD compute it as follows, so that tools agree. It works on a game's copy (SPEC §5.3), where which sources burn and which doors are open are written (`lit`, `closure`, `taken`), and for one party: what that party has found, whether it is day for it (§8.3) and the lights it carries, which the host gives. Without a party (a world as prepared) the party's inputs are left out.

- **Levels of light**, darkest first: `dark`, `dim`, `bright`.
- **A cell's own level** is the `light` (SPEC §7.8) of the location that holds it (§8.1: a cell of a child placed on the map belongs to the child; the map's own shape holds the others). The location's `light` is first resolved to one level by the **half** for the time of day of the party (SPEC §7.8, §8.3), each half inherited on its own; without a party, a place whose two halves differ is shown as unstated. A cell whose light is **unstated** stays unstated, whatever burns near it. Light set on a place does not spill into its neighbours: only sources spread.
- **A source** is a fixture or loot with a `light` (SPEC §10.11) that burns (its `lit`, in the game's copy, default true) and, for a loot, has not been taken (`taken`). It raises cells to `bright` within its `bright` reach and to `dim` within its `dim` reach, and never lowers any: the level of a cell is the highest of its own and of all that reach it. On a plan, a cell with an unstated light is never raised (a rule for drawing it). The reaches are those of SPEC §10.11, converted to the unit of the grid.
- **Where a source is.** On the cells of every character whose legend value is it or a list that contains it (SPEC §8.2); every such cell is a source of its own, with the reaches of the object. An object not drawn is at the **middle cell** of its location (SPEC §13.1), found as §8.1 finds the middle cell of a place, with every cell counting as one the traveller can enter. A group (SPEC §7.7) covers the cells of its parts, so an object of the group that is not drawn is at the middle cell of those cells; when its parts lie on several levels, of its cells on the first level, in the order `levels` declares, that has any. A source drawn on the map's own shape, on a cell that a placed child covers, is on that cell, where its character is drawn; whose cell it is matters only for the cell's own level of light. An object whose parent is another object (a lantern in a chest, a torch an npc carries) is where its nearest ancestor object that is drawn is, else as above. Nothing else is asked of containers and carriers: a closed chest does not hide the lantern in it (give it `lit: false`). A source whose location has no cell is nowhere, and lights nothing.
- **Lights the party carries.** The host gives, with the party, the lights that burn on it: a list of objects `{ source?, bright?, dim?, unit? }` as SPEC §10.11 says them (`lit` and `fixed` are not asked: what is given burns). Each is a source at the **middle cell** of the party's place, found as for an object that is not drawn. A party with no place has none. What they are made of (a torch, a spell) and when they run out are the host's.
- **What the party sees.** The condition `can_see` (SPEC §10.12) asks whether at least one character of the party can see at its place. **The host decides it**, from the light at the place (above, at its middle cell), the lights the party carries and the rules of its game system: darkvision (the host gives how far its characters see in the dark, as it gives the lights, and a viewer asks its page), blindness, magical darkness. A host with no rules on sight falls back on the light (a place or cell whose light is unstated, where the party carries lights, counts as at least the level of those lights): the party sees when the light at its place is `dim` or `bright`, the lights it carries counted. That light is the level at the middle cell of the place, when it has cells; a place with no cells has its own `light` (SPEC §7.8), raised by the carried lights the host gives, as SPEC §10.12 says. A host that runs a `light` or a `can_see` condition MUST count the lights its party carries, or ask the player or the DM.
- **One level.** A source lights the level (SPEC §13.6) its cells are on: for a location with an `origin`, its parent's level it is on; for the location whose own shape is the map, each of that map's levels in turn. It lights no other.
- **Distance** is from the centre of the cell of the source to the centre of the other cell, in the grid's unit, with the centres of SPEC Appendix B (`(cx, cy)` times `grid.size`). A cell is **within** a reach when its distance is at most the reach; for `bright`, only a reach above 0 lights.
- **What stops it.** A side of a cell on the assembled level is **open to light**, or **closed**. It is open when the cells on both of its sides exist (they are part of a location, not `#`, not beyond the drawing) and:
  - they are in one location; or
  - they are neighbours (SPEC §13.2); or
  - the side holds a passage as §8.1 describes for a step across it (an end in the first location or in a place within it, the other in the second or in a place within it; no `length`; not `up` or `down`), whatever its `flow`, that is **open** (its `closure` in the game's copy, taken as SPEC §9.1 says: an `opening` is always open) and that is not hidden **for the party**: it has no hidden side (SPEC §9.2), or the party has found it from either end (`<passage>:a` or `<passage>:b` in its `found`, §4), or either of its hidden sides has been revealed (SPEC §9.2, `revealed_by` an event that has `happened`).
  
  Every other side is closed: a wall (SPEC §8.3), a door that is closed, locked or barred, a passage not found yet, the edge of the plan. An open door or a plain opening lets light through.
- **The straight line.** Light goes from one cell to another when the **line** between their centres is clear. The line is the segment `s` from one centre to the other; let `s⁺` and `s⁻` be copies of it shifted a tiny distance δ to its two sides, perpendicular to it. A copy is clear when it has no point in common with a closed side. The line is clear when `s` does not run along a closed side (it has more than one point in common with it) and at least one of `s⁺` and `s⁻` is clear. So light passes a corner where cells meet unless both ways round it are closed, and a line that runs along a side is stopped when that side is closed and passes when it is open. It is symmetrical: from B to A the two copies are the same. δ tends to 0: a shift of 10⁻⁶ of the width of a cell does for lines of up to 1000 cells. The ends are inside their cells, so a copy never leaves them. Everything it needs is already derived: the cells and walls of a level (SPEC §8.3, §13.6), the neighbours (SPEC §13.2) and the passages on a side (SPEC §8.7).
- **Large scales.** A source whose `dim` reach is less than half the width of a cell (`grid.size`) lights nothing on that map: a campfire does not light a hex of 6 miles.
- **A limit.** A consumer MAY limit how much light it works out on one plan. It then leaves out whole sources (each drawn cell being one), never part of one, and SHOULD say so.
- **When there is no distance.** Without a `grid` (SPEC §8.5), with a unit of the grid that does not convert to `ft`, `m` (SPEC §13.10 gives the conversions), or on a cylinder or a sphere (SPEC §8.10), sources do not spread: the cells show the levels of their places alone.

*Example.* A square grid of 5 ft. The guard room has the cells 0 to 3 of one row and the passage beyond it the cells 4 to 9; both are `light: dark`. A door in the wall between cells 3 and 4. A brazier (`source: brazier`: 20 ft bright, 40 ft dim) is drawn on cell 0. Distances from the brazier are 0, 5, 10… ft.

| Cell | 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Distance (ft) | 0 | 5 | 10 | 15 | 20 | 25 | 30 | 35 | 40 | 45 |
| Door open | bright | bright | bright | bright | bright | dim | dim | dim | dim | dark |
| Door closed | bright | bright | bright | bright | dark | dark | dark | dark | dark | dark |

With the door closed the line from cell 0 to cell 4 meets the door's side, which is closed; the brazier lights only the guard room. Put out (`lit: false` in the game's copy), it lights nothing: all ten cells are `dark`.

## 9. The player view

The **player view** of a party is what the players of that party see: one per party, since each knows what it found and saw. It is **derived** from the game's copy and the party, and nothing is stored for it.

A consumer that builds one MUST NOT show the players:

- an object with `visibility: dm-only`, or one that is `hidden` and not in the party's `found` (a hidden clue that is in its `seen` is shown) (a child of such an object, or of one that is not shown, is not shown either);
- a passage that is `hidden` and not in `found` (a hidden side, below, is another matter), and a side of a passage that is `hidden` from that end, until the party has found it from there (`<passage>:a` or `<passage>:b` in `found`) or the event that reveals it has `happened` (SPEC §9.2), or a passage with no side it can see;
- `notes`, `discovery` and `lock`, and the `detect`, `disarm`, `save`, `effect` and `trigger` of a trap that is not in `found`;
- the structure a program runs (SPEC §10.12 to §10.19), which tells how the world works: the `when`, `if`, `check`, `then` and `fail` of events and traps, `on`, the `knows` and `may` of an npc, and the conditions and effects of the `actions` of a fixture. The players see the `name` and `about` of the actions offered to them (SPEC §10.17), not what they do or when they are offered. They see the **resolved text** of a place or a side for their party (SPEC §10.18), never the `variants`, nor the `description` it replaces;
- the text of a `show`, which is shown only when it runs;
- a clue that is not in `seen`, and a document that is not in `given`, unless it lies in plain view (its `visibility`, `parent` and `presence` as the world gives them);
- an `npc`, a `mob` or a `loot` that has no `parent`, and what sits in it: their whereabouts are unknown, or the loot is gone.

It SHOULD show the places the party has `visited` and the exits of the place it is in, and it MAY show how things are now in them (the doors open, the creatures dead, the loot taken), since the copy says so. What the players know of the world beyond what they have visited is the host's to decide.

In detail: a **trap** is shown only once it is in `found`. A document or clue that is not `hidden` and has no `presence` is shown where it lies; a document's `text` only once the document is in `given`. A **defeated** mob or npc (SPEC §10.1: dead, unconscious or captured) stays in the view, **where it is**, like a dead one, and its state is shown (`alive`, `conscious`, `captured`, and its `attitude`): a living creature knocked out or tied up is still there, and the players can see that it is. A defeated **mob's** loot appears under that place once the party has found it, or when it is not `hidden`. A loot is never shown only because it is `taken`: that never reveals a hidden loot to a party that did not find it. A party that has **ended** (§6.1) has no player view. When a `variants` text uses `can_see` or `light` (SPEC §10.18), a consumer that builds the view takes the carried lights, and what the characters can see, from the host, as §8.4 does; without them it uses the fallback of §8.4 (the light at the place is `dim` or `bright`, no carried lights). The view gives the party's **`night`** (a boolean, §8.3) and **no clock** and no count of days: how long the game has gone on is not for the players to read.

One **share** of a player view is one party's: a link, or a screen, for the players of that party. A game with two parties has two.

## 10. Converting the play state of 0.16 and earlier

*Informative.* Up to 0.16 the viewer, the site's shares and the hosts that used them kept play state under the keys of SPEC's Appendix A. Such a state is converted **once** into a log: one action for each key, at clock 0, into **one party**. A converter writes the play file as follows.

- **The world** is the one the state was kept for; `world` takes its title, version and hash. A converter that has neither the bytes nor the hash leaves `sha256` out, and the host adds it before writing the play (§3.1).
- **The characters.** The old state has none: one character, `{ id: "the-party", name: "The party" }`, for the host to rename, and one party, `{ id: "party" }` (characters and parties share one pool of ids, §3.2, so they differ).
- **`start`.** The old `night` key said whether it was night: `true` gives `start` = the world's `dusk`, `false` (or absent) its `dawn` (the default: `start` is left out).
- **The actions**, in this order:

| Old state | Action |
| --- | --- |
| the list of visited places, in its order | `form` the party in the first one (or, when the list is empty, in the place SPEC §13.4's arrival rule gives for the root: its entry room when the root is a `passages` shell, §6.2), then `go` with `minutes: 0` to each of the others in turn. Then a `go` to the place the party is in now, when it is not the last. |
| `<id>:found`, for a hidden object, a trap, or a passage that is itself `hidden` | `find` it, with no `side` |
| `<id>:found`, for a clue | `see` the clue |
| `<passage>:a:found`, `<passage>:b:found` | `find` the passage with `side` `a` or `b` |
| `<id>:done`, for a trap | `trigger` the trap, unless `<id>:disarmed` is also so, when only `disarm` is written |
| `<id>:done`, for a clue | `see` it |
| `<id>:done`, for a loot | `take` it |
| `<id>:done`, for a document | `give` it |
| `<id>:done`, for a mob or an npc | `kill` it (the old state knew only defeated, and kept no reason: it stays `kill`) |
| `<id>:done`, for an event | `happen` it |
| `<id>:disarmed` | `disarm` the trap |
| `<id>:shown` = `true`, for a clue or a location | `see` it |
| `<passage>:open` = `true` | `unlock` when the passage's `closure` is `locked` or `barred`, then `open` |
| `<passage>:open` = `false` | `close`, when the passage's `closure` is `open` (a closed door stays closed) |
| `<id>:lit` | `light` or `put-out` the source, unless it is `fixed` (the old state ignored it) |
| `<table>:seq:<i>` | `encounter` with `table` and `entry` `<i>`, without `add`. PLAY has no action that only marks an entry used: when the entry brings a mob that is not a template, the conversion **places** that mob in the party's place, as `encounter` does (§6.3) |
| `leftover` | none: the leftover of a journey is derived from the journeys of the log now, and what the old state kept of one is lost (less than one roll's worth of travel) |
| `night` | `start`, above |

A place that is a `passages` shell (§6.2) is replaced by the one SPEC §13.4 gives (its entry room). Four things are **not converted** and are reported: a `<table>:seq:<i>` whose entry brings a template mob (the instance's id would have to be invented); `<id>:lit` of a `fixed` light; `<id>:shown` = `true` on any other type than a clue or a location; and every `<id>:shown` = `false`. For these the host decides, until play has a `show` action. Where an old key names an id the world no longer has, or one whose type the table does not cover, the converter leaves the key out and says so. An old state is **never** converted into a log that does not replay: the converter applies each action as it writes it (§5.2) and leaves out what does not apply, saying which.

## 11. Versioning

Play has its own version, `<major>.<minor>.<patch>`, in the header of this document; it is **0.4.0**. It is not the version of the format (SPEC §16.1). A play file says `"play": "<major>.<minor>"`.

- A **patch** version only clarifies. A **minor** version only adds: new optional keys, new actions, new named characteristics. A log valid in `x.y` is valid in `x.(y+1)`. Before 1.0 this is not guaranteed: a `0.y` version MAY change or remove anything, and says so in [CHANGELOG-PLAY.md](CHANGELOG-PLAY.md).
- A consumer MUST read a file of the version it implements. It SHOULD read one of the same major version and a higher minor, and then **stops at the first action it does not know** (§5.2): what an unknown action changes cannot be guessed, and what follows would rest on it. It MAY refuse a different major version, and SHOULD say why.
- A play file applies to a world of any version this document's consumers read: a world of an earlier version is raised to 0.19 in the copy (§7), which is how a play of a 0.16 world is made (§10).

---

## Appendix A. An example: the goblins

*Informative.* A party enters the guard room, and four goblins are there. The party kills two; two flee.

The mob in the world as prepared:

```yaml
id: goblins
type: mob
name: Goblins
parent: guard-room
creatures:
  - { name: Goblin, count: 4, catalog: "srd-5.2:goblin" }
```

The log, after the party has gone into the guard room:

```json
{ "do": "split-group", "party": "company", "group": "goblins", "new": "goblins-2", "entries": [{ "name": "Goblin", "n": 2 }], "away": true },
{ "do": "kill", "party": "company", "target": "goblins" }
```

The game's copy has, now:

```yaml
- id: goblins            # two lie dead where they fell
  type: mob
  name: Goblins
  parent: guard-room
  alive: false
  creatures:
    - { name: Goblin, count: 2, catalog: "srd-5.2:goblin" }
- id: goblins-2          # two ran: nobody knows where
  type: mob
  name: Goblins
  alive: true
  creatures:
    - { name: Goblin, count: 2, catalog: "srd-5.2:goblin" }
```

`goblins-2` has no `parent`: it is listed for the GM, not drawn, and no player view shows it. A day later, the GM decides the two have gone to the old mill:

```json
{ "do": "place", "party": "company", "object": "goblins-2", "parent": "old-mill" }
```

If a goblin had been taken prisoner rather than killed, one more split and `{ "do": "capture", … }` would say it, and `set-attitude` how it feels about that: a captured goblin that is still `hostile` is `alive: true`, `captured: true`, `attitude: hostile`.

The example [`examples/brackenford.play.json`](examples/brackenford.play.json) plays a few actions on the example world Brackenford, with a group split in two.
