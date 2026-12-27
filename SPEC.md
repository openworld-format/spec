# OpenWorld Format — specification

Version 0.18 (draft) · [changes](CHANGELOG.md) · [play](PLAY.md) · [openworld.observer](https://openworld.observer) · machine-readable schemas in [`schema/`](schema/) · reference validator [openworld-validator](https://github.com/openworld-format/validator) · reference reading and geometry in [openworld-core](https://github.com/openworld-format/core) · reference viewer [openworld-viewer](https://github.com/openworld-format/viewer)

## Contents

1. [Introduction](#1-introduction)
2. [Conformance](#2-conformance)
3. [The model at a glance](#3-the-model-at-a-glance)
4. [Value types](#4-value-types)
5. [The world document](#5-the-world-document)
6. [Objects and containment](#6-objects-and-containment)
7. [Locations](#7-locations)
8. [Floor plans: shape, scale, orientation](#8-floor-plans-shape-scale-orientation)
9. [Passages](#9-passages)
10. [Contained objects](#10-contained-objects)
11. [Templates and instances](#11-templates-and-instances)
12. [Scenario (removed)](#12-scenario-removed)
13. [Derived information](#13-derived-information)
14. [Serialization](#14-serialization)
15. [Validation](#15-validation)
16. [Versioning and extension](#16-versioning-and-extension)
17. [Open questions](#17-open-questions)
- [Appendix A. Play state (moved to PLAY.md)](#appendix-a-play-state-moved-to-playmd)
- [Appendix B. Hex grid reference](#appendix-b-hex-grid-reference)
- [Appendix C. A complete example](#appendix-c-a-complete-example)
- [Appendix D. Glossary](#appendix-d-glossary)

---

## 1. Introduction

### 1.1 What it is

The OpenWorld Format (OWF) is an open, text-based format for the **worlds of tabletop role-playing games**, as a game master prepares them. It describes the world: what is where.

- **The map.** **Locations** nest inside each other: a region holds a village, which holds an inn, which holds a common room. **Passages** connect locations at any level, with a separate description seen from each end. Locations hold **contained objects**: creatures, loot, clues, traps, NPCs, fixtures, events, encounter tables, services, and **documents** handed to the players. A location MAY carry a text **floor plan**, drawn with one character per cell on a square or hex grid.
- **Not the story.** Quests, scenes and how clues lead from one to the next belong to a separate scenario file, which refers to the world by its ids (§12). A world needs no scenario, and one world can serve several.

A world is written as a **folder of YAML files**, one file per place, passage or character, so that people can write it by hand and keep it in Git. It is exchanged as a single **`.owf`** file, in JSON, that applications import.

### 1.2 What it does

A world document lets a consuming application, without any other input:

- show each location with its description, read-aloud text, DM notes and contents;
- list the exits of a location, each in its compass direction, with how it looks and how it is found from that side;
- navigate the world up and down its hierarchy (breadcrumb) and across it through passages;
- draw floor plans with their walls and doors, and assemble the rooms of one level into a single plan;
- follow clues to the places and people they point to;
- show the DM the documents to hand to the players, and know which clues the players learn from them;
- say how things are now in a game's copy of the world (a door opened, a trap disarmed, a creature defeated or knocked out), against stable ids (§5.3); what a game's parties did and know is play (PLAY.md).

### 1.3 Design goals

1. **Stable ids.** Every object has an `id`, unique in the world, that never changes, even when the object is renamed. Every reference is an id.
2. **One parent.** Every object has exactly one parent, except passages (which sit between two locations), templates and the root location. Containment is the `parent` field of the child, never a list on the container.
3. **Relations become objects only when they must.** A relation gets its own object when it links things many-to-many or carries attributes that belong to neither end. Passages qualify; containment does not.
4. **Object or field.** Something is an object when it has identity (it is referenced or reused), state in play, or can move. Otherwise it is a field.
5. **Names, not rules.** Creatures and items are referenced by name, with an optional catalog hint. The format never contains stat blocks or item rules, so a world carries no copyrighted game content. The structure a program runs (§10.12 to §10.20) keeps to it: it names places, passages, creatures and items, and no statistic.
6. **System-agnostic core.** Game-system details go in a namespaced `ext` block (`ext.dnd5e`).
7. **The world, now.** The format describes the world: as prepared by its author, and, in a game's copy, as it is now (§5.3). What happened, and what each party knows, is play, which has its own document ([PLAY.md](PLAY.md)). The game system's rules belong to the consuming application.
8. **Derive, don't repeat.** Anything that can be computed from the data (exits of a location, the direction of a door drawn on a plan) is not written, or is written only to state what cannot be derived.

### 1.4 Out of scope

- Map images, tiles and vector drawings. A text floor plan (§8) is the only geometry.
- Play: the parties and their characters, the log of what they did, what each party has visited, found and seen, the clock. They are defined in [PLAY.md](PLAY.md), with the computations that need them (routes, encounters on a journey, light). Current hit points, inventories and the rules of the game system belong to the consuming application (the host).
- Stat blocks, spells and item rules, which are referenced by name only (§4.6). So are damage, healing and hit points: no condition or effect (§10.12) speaks of them.
- Goals, endings, and winning or losing a game; and dialogue: a conversation with an npc is held by a person or a program, and the format says only what the npc knows and may do (§10.19).
- Files of any kind: images, scans, PDFs. A handout the players receive is a **document** (§10.10), which MAY carry its text; any file that goes with it is kept by the consuming application and linked to the document's id. Text meant to be read aloud is Markdown with a read-aloud callout (§4.2).

### 1.5 Notation

The key words MUST, MUST NOT, REQUIRED, SHOULD, SHOULD NOT, RECOMMENDED and MAY are used as in RFC 2119 and RFC 8174 when they appear in capitals.

Sections and appendices are normative unless marked *informative*. Examples are informative. Keys are English. Values are in the author's language.

## 2. Conformance

This specification defines requirements for four kinds of things.

| Class | What it is | Must |
| --- | --- | --- |
| **World document** | An `.owf` exchange file, or a YAML folder | Pass the JSON Schemas (§14) and every error rule of §15.2. |
| **Producer** (encoder) | Anything that writes a world: an editor, a converter, an import from another tool | Write only conforming world documents. Never write play into a world as prepared: a game's copy (§5.3) is written only by applying a log (PLAY.md). Keep ids stable across saves (§4.1). Keep unknown `ext` namespaces it read (§16.2). |
| **Consumer** (decoder) | Anything that reads a world: a viewer, a virtual tabletop import, a printer | Accept every conforming world document. Apply defaults for absent attributes (§6.4). Resolve templates (§11), derive what §13 derives, and ignore unknown `ext` namespaces. Follow the version rules of §16.1. |
| **Linter** | A validator | Report every error and warning of §15. |

An **editor** is both a consumer and a producer: it MUST read every conforming world and MUST be able to save any world it read without losing information, apart from the layout of the YAML folder (§14.4).

A consumer MAY support only part of the model (for instance, only the map, or only locations and passages). It MUST then still read the whole document and MUST ignore, without failing, the objects and attributes it does not support.

## 3. The model at a glance

*Informative.*

```
world
├── location (root)                    access: open
│   ├── location                       e.g. a village
│   │   ├── location                   e.g. an inn, access: passages
│   │   │   ├── location ── shape      e.g. the common room, with a floor plan
│   │   │   │   ├── npc
│   │   │   │   ├── fixture
│   │   │   │   │   └── clue ──targets──▶ location, npc…
│   │   │   │   ├── loot
│   │   │   │   └── document
│   │   │   │       └── clue           what reading it teaches
│   │   │   └── location
│   │   └── …
│   └── …
├── passage  a ◀──────▶ b              between any two locations, at any level
└── template (mob, loot…)             reused through `from`
```

Every object is one entry of a flat list. The tree above is drawn from the `parent` fields.

## 4. Value types

### 4.1 Id

An id matches `^[a-z0-9]+(-[a-z0-9]+)*$`: lowercase ASCII letters, digits and single hyphens, neither at the start nor at the end. Example: `inn-common-room`.

- Ids are unique across the whole world, whatever the object type.
- Ids are written by authors and SHOULD be readable. A producer that generates them SHOULD derive them from the name (lowercased, accents removed, other characters turned into hyphens) and add a numeric suffix on collision.
- An id MUST NOT change when the object is renamed or moved. A producer MUST NOT reuse the id of a deleted object for a different object in the same world.
- Ids contain no colon, slash, dot or space, so consumers MAY build keys such as `<id>:found` or `#<id>` without escaping.

### 4.2 Markdown

Attributes typed **Markdown** hold CommonMark text.

- A blockquote whose first line is `[!read]` is a **read-aloud callout**: text meant to be read to the players. Consumers SHOULD show it apart from the rest. The callout syntax follows GitHub's alerts:

  ```markdown
  > [!read]
  > A fire crackles in the hearth. A dozen patrons drink in silence.
  ```

- Other callouts (`[!note]`, `[!warning]`…) are allowed. Consumers MAY show them as plain blockquotes.
- Consumers SHOULD NOT render raw HTML found in Markdown as HTML. A consumer MAY support only a subset of CommonMark (paragraphs, line breaks, emphasis, code, blockquotes), as long as the text stays readable.
- A world is not a place for links between objects inside Markdown. References between objects are id fields.

### 4.3 Check

A **check** says how something is found, opened, avoided or resisted. It is either:

- an object `{ skill, dc, note? }`: `skill` is a non-empty string in the author's language, `dc` an integer ≥ 0, `note` a string. Example: `{ skill: Investigation, dc: 15 }`;
- or a non-empty string when the structure does not fit. Example: `"automatic if the party carries a light"`;
- or, from 0.19, a **condition** (§10.12), which is passed when it holds and failed when it does not, with no roll. Example: `{ can_see: true }`, which is the runnable form of the text example above.

A program can run the object form and the condition form, and not the text (§10.15).

### 4.4 Visibility

| Value | Meaning |
| --- | --- |
| `visible` | Default. The players can see it when they are there. |
| `hidden` | The players can discover it, usually through `discovery`. |
| `dm-only` | Never shown to the players: background, a secret that cannot be discovered as such. |

Visibility is the authored starting point. Being found is play, per party (PLAY.md): the next party still has to find it.

### 4.5 Direction

One of `n`, `ne`, `e`, `se`, `s`, `sw`, `w`, `nw` (true compass directions), `up`, `down`, `in`, `out`. Used on passage sides (§9.2).

### 4.6 Catalog hint

Creatures, NPCs, items and offers carry a `name` and MAY carry a `catalog` hint of the form `<catalog>:<entry>`, matching `^[a-z0-9][a-z0-9.-]*:.+$`. Example: `srd-5.1:dire-wolf`.

Consumers resolve names and hints against whatever catalogs they have. A consumer SHOULD try the hint first, then the name, and SHOULD report names it cannot resolve. A world MUST stay readable without any catalog.

### 4.7 Extensions

`ext` is an object whose keys are namespaces matching `^[a-z][a-z0-9-]*$` and whose values are objects of any shape. It is allowed on every object and on creature, item and offer entries. See §16.2.

### 4.8 Grid and orientation

- `grid: { size, unit }`: the size of one cell of a floor plan. `size` is a number > 0, `unit` a non-empty string (`ft`, `m`, `mi`, `km`…). Both are REQUIRED in the object.
- `orientation: { up }`: which compass direction is at the top of the drawings, one of `n`, `e`, `s`, `w`. Default `n`.

Both are set on the world or on a location and inherited (§7.3).

### 4.9 Other values

- **Strings** are UTF-8 with no length limit. Leading and trailing white space carries no meaning, except in `shape`.
- **Booleans** are JSON `true`/`false`.
- **Lists** keep their order. An absent list and an empty list mean the same thing.

## 5. The world document

### 5.1 Top level

```json
{
  "format": "openworld",
  "version": "0.18",
  "world": {
    "title": "The Misty Vale",
    "system": "dnd5e",
    "description": "A small example of the format.",
    "grid": { "size": 5, "unit": "ft" },
    "orientation": { "up": "n" }
  },
  "objects": [ { "id": "misty-vale", "type": "location" } ]
}
```

| Key | Value | Meaning |
| --- | --- | --- |
| `$schema` | string | OPTIONAL. Path or URL of the schema, for editors. Carries no meaning. |
| `format` | `"openworld"` | REQUIRED. Identifies the format. |
| `version` | string `"<major>.<minor>"` | REQUIRED. The version of this specification the document follows (§16.1). |
| `world` | world info | REQUIRED. |
| `objects` | list of objects | REQUIRED. Every object of the world, in one flat list (§6). |

No other key is allowed.

### 5.2 World info

| Key | Value | Meaning |
| --- | --- | --- |
| `title` | string | REQUIRED. The world's title. |
| `system` | string | The game system it is written for. Free text; RECOMMENDED to match an `ext` namespace. Known values: `dnd5e` (Dungeons & Dragons 5th edition, 2014 rules), `dnd5e-2024` (the 2024 rules, sometimes called 5.5). |
| `description` | Markdown | What the world is. |
| `grid` | grid (§4.8) | Default cell size for every floor plan. |
| `orientation` | orientation (§4.8) | Default orientation for every floor plan. |
| `kinds` | map of name → kind of ground | The world's own kinds of ground, and changes to the built-in ones (§7.6). Since 0.11. |
| `day` | `{ dawn?, dusk? }` | When the day begins and ends, as times of day `"HH:MM"` on 24 hours: `dawn` (default `"06:00"`) and `dusk` (default `"18:00"`). `dawn` MUST be before `dusk`. Night is from dusk to the next dawn; which time it is for a party comes from its clock (PLAY.md §8.3). Set on the world only, not on locations. Since 0.17. |
| `game` | `{ of, applied? }` | Present only in a **game's copy** (§5.3): `of` is `{ title, version, sha256 }`, the world as prepared the copy was made from; `applied` an integer ≥ 0, how many actions of the log the copy has applied. Since 0.17. |

`day` is written as times, not minutes, so that a person who writes `dusk: "21:30"` for a northern summer can read it back. A world at the poles, where the sun does not rise or set, has no way to say so: it leaves `day` out, or makes the day as long as it needs.

### 5.3 A world as prepared and a game's copy

*Since 0.17.* A **world as prepared** is what an author publishes: places, passages and what is in them, before anyone plays. A game never changes it. A **game's copy** is the same world, in the same format, made for one game: it says how things are **now**, as the parties of that game have acted in it (PLAY.md). Two games in one world are two copies. A game's copy is a cache: the log of the game is the truth, and the copy is always the world as prepared with the log replayed on it (PLAY.md §7).

- A game's copy has `game` in its world info (§5.2); a world without it is a world as prepared.
- The attributes that tell a state say how the object is **now**: `closure` (§9.1), `armed` (§10.5), `lit` in a light source (§10.11), `count` (§10.1), `quantity` (§10.2), `parent` (§6.2), and the attributes added in 0.17: `taken` (§10.2), `alive` (§10.1, §10.4), `happened` (§10.7), `used` (§10.8), `attitude` (§10.1, §10.4), `captured` (§10.1, §10.4) and, from 0.18, `conscious` (§10.1, §10.4). In a world as prepared, now is the start, so a file written before 0.17 means what it meant.
- A game's copy says nothing of the past: a trap that went off and was set again is armed, and that is all the copy says; the log says the rest. One attribute, one meaning: no attribute is a history.
- Only in a game's copy, an `npc`, a `mob` or (from 0.19) a `loot` MAY have no `parent`: the npc or mob's whereabouts are unknown, to the GM too, perhaps because it fled; a loot is gone (sold, lost, given away, used up). It is not drawn, not shown in any location, not a root and not a template; consumers list it for the GM, and a `place` action (PLAY.md §6.4) may put it somewhere again (a loot that comes back is no longer `taken`). What sits in it (§6.3) goes with it. A world as prepared MUST NOT have one (§15.2, rule 3).
- A game's copy has the objects of the world as prepared and the ones play has added (a group split in two, a creature an encounter brought, an NPC the GM made up); none is removed. It follows every rule of §15.
- What a party has visited, found and seen, where it is and its clock are not in the copy: they are play, per party.

## 6. Objects and containment

### 6.1 Object types

| `type` | What it is | Section |
| --- | --- | --- |
| `location` | A place that can be visited: region, town, building, room | §7 |
| `passage` | A connection between two locations | §9 |
| `mob` | One creature, or several that act together | §10.1 |
| `loot` | One item, or several found together | §10.2 |
| `clue` | Information the players can learn | §10.3 |
| `npc` | One named, unique individual | §10.4 |
| `trap` | A hazard with a trigger | §10.5 |
| `fixture` | Something you interact with but don't take: altar, mirror, chest | §10.6 |
| `event` | Something that happens | §10.7 |
| `encounter-table` | A table to roll on, or a sequence of happenings | §10.8 |
| `service` | What can be bought, sold or done here | §10.9 |
| `document` | Something handed to the players, which they can keep: a letter, a map, a journal | §10.10 |

The ten types from `mob` to `document` are the **contained objects**.

### 6.2 Shared attributes

Every object MAY carry these attributes. `id` and `type` are REQUIRED.

| Attribute | Value | Meaning |
| --- | --- | --- |
| `id` | id | Stable unique id (§4.1) |
| `type` | one of §6.1 | What the object is |
| `name` | string | Display name. When absent, consumers show a stand-in (§13.9). |
| `parent` | id | The one object it sits in (§6.3). In a game's copy it is where the object is **now**, and an `npc`, a `mob` or a `loot` MAY have none (§5.3) |
| `description` | Markdown | What it is like, as the players would perceive it |
| `notes` | Markdown | For the DM only: tactics, reminders, background |
| `tags` | list of strings | Free grouping and search |
| `visibility` | visibility (§4.4) | Default `visible` |
| `discovery` | check | How a hidden object is found |
| `presence` | string | When it is there: "only at night", "after the festival" |
| `where` | string | Where it is inside its parent: "south alcove", "near the square" |
| `template` | boolean | This object is a template (§11) |
| `from` | id | This object is an instance of that template (§11) |
| `ext` | extensions (§4.7) | Game-system data |

Each type adds its own attributes (§7 to §11). An object MUST NOT carry an attribute that neither this table nor its type defines; everything else goes in `ext`.

### 6.3 Allowed parents

| Object | `parent` MUST be |
| --- | --- |
| `location` | a location; absent for the one root location |
| `passage` | absent |
| `npc` | a location or a passage; absent only in a game's copy (§5.3) |
| `mob`, `trap`, `fixture`, `event`, `encounter-table`, `service` | a location, a passage, an npc, a fixture, a loot or an event; a `mob` also absent in a game's copy (§5.3) |
| `loot`, `document` | the same, or a mob |
| `clue` | the same, or a mob or a document |
| any template | absent |

Rules:

- A world has **exactly one root location**: one non-template location without `parent`.
- Following `parent` from any object MUST end at the root location, without a cycle. Passages and templates have no parent and are exempt, and so are, in a game's copy, the `npc`, `mob` and `loot` that have none (§5.3).
- **Inside means child.** A clue in a chest is a child of the chest (a fixture or a loot), not a field of it. A guard at a door is a child of the passage.
- An object whose parent is an **event** appears when the event happens: the creatures it summons, the item it leaves behind.
- An object whose parent is an **npc** is something the NPC carries or knows: a key in their pocket, a rumour they tell.
- An object whose parent is a **mob** is something the band carries or knows: the coins in their purses, a letter on their leader, the name of whoever hired them. It is reachable only once the mob is **defeated** (§10.1). Only loot, documents and clues sit in a mob.
- A clue whose parent is a **document** is something reading the document teaches (§10.10).

### 6.4 Defaults and absent attributes

Producers MAY omit an attribute whose value is its default, and SHOULD do so. Consumers MUST treat an absent attribute as its default, or as "not stated" when it has none. An absent list means an empty list. `null` is not a valid value for any attribute.

## 7. Locations

### 7.1 Attributes

A location is any place that can be visited.

| Attribute | Value | Meaning |
| --- | --- | --- |
| `access` | `open` (default), `passages` | How its children are reached (§7.2) |
| `conditions` | list of strings | Fog, magical silence, bitter cold… Free text. How hard the ground is to cross is its `ground` and `terrain`, and (from 0.15) how lit it is is its `light`, not conditions. |
| `light` | `bright`, `dim`, `dark`, `daylight`, or (from 0.19) `{ day?, night? }` | How lit the place is (§7.8). Inherited in its own way (§7.8). Since 0.15. |
| `shape` | string | Text floor plan (§8) |
| `legend` | map of one character → id, or (from 0.16) → list of ids | What the non-built-in characters of `shape` stand for (§8.2) |
| `terrain` | map of one character → kind of ground | Cells of `shape` of another kind than the location's ground: rubble, water, a cliff (§8.8). Since 0.4. |
| `origin` | `{ x, y }`, integers ≥ 0 | Where `shape` sits on the parent's grid (§8.6) |
| `levels` | list of `{ key, name }` | The levels its placed children are on, from the bottom up (§8.6). Since 0.8. |
| `level` | string | The `key` of the parent's level this location is on (§8.6). Since 0.8. |
| `entry` | id | The location within this one where a party arriving without a passage is put (§7.2). Since 0.9. |
| `site` | site (§7.4) | What kind of place it is, for an icon on maps. Since 0.9. |
| `bounded` | boolean, default `true` | Whether leaving it takes a passage (§7.5). Inherited (§7.3). Since 0.10. |
| `ground` | kind of ground (§7.6) | What its ground is: forest, hills, marsh… How it is drawn and, from 0.11, how the party moves on it. A part of a group without one has its group's (§7.7). Since 0.10. |
| `group` | boolean, default `false` | Its places are parts of it, laid on its parent's map, and it is never stood in (§7.7). Since 0.12. |
| `footprint` | string | The cells a site covers on its parent's map, from `origin`, drawn as a shape (§7.4). Since 0.12. |
| `surface` | surface (§8.10) | How the hex map its places are drawn on joins up with itself: a cylinder, or a sphere. Without one, the map is flat. Since 0.14. |
| `grid` | grid (§4.8) | Cell size. Inherited (§7.3). |
| `orientation` | orientation (§4.8) | Which way is up in the drawings. Inherited (§7.3). |
| `variants` | list of `{ if, text, append? }` | Text that depends on state, in place of the `description` (§10.18). Since 0.19. |
| `on` | map: `search`, `listen`, `rest`, `look` → list of reactions | What the place does when the players do a generic action there (§10.16). Since 0.19. |

`legend` MUST NOT appear without `shape`, `origin` without `shape` or (from 0.9) `site` (§7.4), `level` without `origin`, and `footprint` without `site` and `origin`, or with `shape`. A group (§7.7) has no `shape` and no `origin`.

### 7.2 Access

- **`open`** (default): the location is a place in itself that also contains other places: a region, a town, a district, a market square. The party can stand in it, and each child location is directly reachable from it with no declared passage ("you walk to the inn").
- **`passages`**: the location is a shell. The party is always in one of its children, never in the shell itself: a building, a castle, a dungeon. Its children are entered only through declared passages, and consumers SHOULD NOT offer to move into a child without one.

A location with no child locations is a room; `access` makes no difference to it.

**Entry** (from 0.9). When the party goes to a `passages` location without taking a passage (the DM clicks the inn on the map of the village), it has to be put in one of its rooms. `entry` names that room: a location within this one, at any depth. Without it, consumers SHOULD choose (§13.4):

1. the room at the inner end of a passage between where the party is and this location (the common room, from the street outside its door); when there are several, consumers SHOULD ask which;
2. else a room at the inner end of one of its entrances (§13.3);
3. else its first child location, in document order, and so on down.

### 7.3 Inherited attributes

`grid`, `orientation` and (from 0.10) `bounded` are inherited. The value for a location is its own, else its nearest ancestor's, else the world's (`world.grid`, `world.orientation`), else none for `grid`, `{ up: n }` for `orientation` and `true` for `bounded`. The whole object is inherited, not its keys one by one.

`light` (from 0.15) is inherited too, but as a single value: see §7.8.

### 7.4 Sites

`site` (from 0.9) says what kind of place a location is, so that maps can show it with an icon rather than as an outline: the village on the hex map of its region. It is one of:

`village`, `town`, `city`, `castle`, `tower`, `temple`, `ruin`, `cave`, `mine`, `camp`, `farm`, `port`.

When a location with a `site` is drawn on its parent's plan, consumers SHOULD draw the icon over its cells, and the passages that join it to its neighbours on its edges, not over it. `site` changes nothing else: what the place holds and how it is entered are as without it.

**A site on one cell.** A location with a `site` MAY have an `origin` and no `shape`: it then stands on the one cell at `origin` of its parent's grid, of that grid's kind, like a shape of one cell. This is how a village sits on one hex of the map of its region while its streets keep a grid of their own: such a location is exempt from the same-grid rule (§15.2, rule 10), since it has no shape on its own grid. It counts as that one cell for overlap, and its neighbours' passages to it or into it are drawn on the shared edge (§8.7, §8.9).

**A site on several cells** (from 0.12). A town covers more than one hex of its region; a capital may cover thirty. Its `footprint` says which: the cells it covers on its parent's map, written as a shape (§8.1, §8.4) whose cell `(0, 0)` is at `origin`, with `.` for a covered cell and a space for one that is not. On a hex map its rows are marked as a placed shape's are, so that its shifted rows fall on odd rows of the map (§8.6).

```yaml
id: brackenford
type: location
site: village
origin: { x: 13, y: 8 }
footprint: |2
   .
  >..
```

- A footprint MUST hold only `.`, spaces and the `>` marks, and its covered cells MUST be in one piece, each joined to the next by an edge.
- It counts as the site's cells, as a shape would: for overlap (§8.6), neighbours (§13.2) and the passages to it (§8.7). What is inside the site keeps its own grid, as for a site on one cell.
- Consumers SHOULD draw the icon and the name at the footprint's centre, the middle of its covered cells: where the three hexes of a small town meet (from 0.13). When that point is not on a covered cell, as in an L or a crescent, they SHOULD draw them on the covered cell nearest to it.

### 7.5 Bounded and unbounded

`bounded` (from 0.10) says how the party leaves a location placed on its parent's grid (§8.6).

- **Bounded** (`true`, the default): a room, a building, a walled garden. Its outline is a wall, and the party leaves it only by a passage (§9).
- **Unbounded** (`false`): open ground, such as the fields of a hexcrawl, a village street or a paddock, or the caverns of a natural cave, which open into one another. The party may cross from it into any **neighbour**: an unbounded location placed on the same grid and level that shares at least one edge with it (§13.2). No passage is needed, and the edge between them is a **boundary**, not a wall (§8.3).

Both sides must be unbounded: from the street into the paddock is free, but from the street into the inn still takes its door, because the inn is bounded. Terrain still applies on open ground: a cell or a location of a kind that moves `impassable` (§7.6) cannot be entered, wherever its boundaries are.

`bounded` is inherited (§7.3): written once on the map of a region, it covers every place on it. A place on that map that is closed, such as a walled village, says `bounded: true`, and its own places inherit that in turn. A site on one cell (§7.4) counts as that cell. A location with no `origin` has no neighbours, whatever its `bounded`.

The outer edges that an unbounded location shares with no unbounded neighbour are still walls (§8.3). So a cave of several caverns is drawn with `bounded: false` on the location that holds them: rock all around, and nothing between one cavern and the next, however wide the opening. A cavern behind a door, or reached by a crawl with a check of its own, says `bounded: true` and takes a passage.

A passage MAY still join two unbounded neighbours, to say something about where they meet: a bridge, a gate in a hedge, a ford with a check. It adds to the free crossing and does not replace it.

### 7.6 Kinds of ground

`ground` (from 0.10) says what a location's ground is, and `terrain` (§8.8) what single cells of its plan are. Both name a **kind of ground**. Each kind **moves** in one of five ways, fixed by this specification, which is all a consumer needs to know to move a party over it:

| Moves | Meaning | Suggested drawing |
| --- | --- | --- |
| `open` | Normal movement | the kind's colour |
| `difficult` | Moving through it is slowed | hatched |
| `wade` | Water the characters wade through | light blue |
| `swim` | Water they have to swim, or cross by boat | deep blue |
| `impassable` | No one enters it | dark, cross-hatched |

How much slower, and with which checks, are the game system's rules; a traveller brings the factor (§13.10).

**Built-in kinds.** These are defined in every world:

| Kind | Moves | Meaning | Suggested colour |
| --- | --- | --- | --- |
| `grassland` | `open` | Pasture, meadow, a green, open grass | light green |
| `farmland` | `open` | Fields, crops, orchards, gardens | yellow-green |
| `heath` | `difficult` | Bracken, heather, moor | brown-green |
| `scrub` | `difficult` | Brush, thickets, low trees | olive |
| `forest` | `difficult` | Woodland | dark green |
| `hills` | `open` | Rolling high ground | tan |
| `mountains` | `difficult` | Steep, rocky high ground | grey-brown |
| `marsh` | `difficult` | Bog, fen, swamp | grey-green |
| `desert` | `open` | Sand, dry waste | sand |
| `snow` | `difficult` | Snowfields, ice | white |
| `water` | `swim` | A lake, a pond, the sea | blue |
| `paved` | `open` | A street, a yard, a square | grey |
| `difficult` | `difficult` | Rubble, undergrowth, mud, a steep slope | none: drawn hatched over its location's ground |
| `shallow-water` | `wade` | Water the characters can wade through | light blue |
| `deep-water` | `swim` | Water they have to swim, or cross by boat | deep blue |
| `impassable` | `impassable` | A cliff, a rock face, a thicket no blade gets through | none: dark, cross-hatched |

**Kinds of the world** (from 0.11). `world.kinds` (§5.2) declares more kinds, or changes built-in ones, so that a world has the ground it needs: an ice shelf, a lava field, a coral reef.

```yaml
world:
  title: The White Waste
  kinds:
    ice-shelf:
      name: Ice shelf
      moves: difficult
      color: "#dfeef5"
      notes: Slippery. A creature that dashes on it makes a DC 10 Dexterity (Acrobatics) check or falls prone.
    iceberg: { name: Iceberg, moves: impassable, color: "#b8dcea" }
    thin-ice: { name: Thin ice, moves: open, color: "#cfe6f0", notes: Breaks under more than 200 lb. }
    forest: { moves: impassable }
```

Each key is the kind's name as `ground` and `terrain` use it: lowercase letters, digits and single hyphens. Its value:

| Key | Value | Meaning |
| --- | --- | --- |
| `name` | string | How it is shown. Default: the key, for a new kind. |
| `moves` | `open`, `difficult`, `wade`, `swim` or `impassable` | REQUIRED for a new kind. For a built-in kind, default: its own. |
| `color` | string `#rrggbb` | How maps colour it. Default: the built-in kind's suggested colour, else none (drawn by `moves` alone). |
| `description` | Markdown | What it is. |
| `notes` | Markdown | For the DM only: its rules in the game system. |

Declaring a built-in kind changes it in this world only, key by key: above, every forest of the White Waste is impenetrable. Kinds are declared once, for the whole world; a location does not declare its own. A world built of several documents, such as a campaign whose regions are separate files, has the kinds of each document in that document.

**Ground.** `ground` on a location is the kind of its whole area. From 0.11 it also says how the party moves there: a location whose ground is `forest` is difficult ground throughout, and one whose ground moves `impassable` cannot be entered. In 0.10, `ground` changed only the drawing. `ground` is not inherited.

**Terrain.** A cell given a kind by `terrain` (§8.8) moves as that kind, whatever its location's ground: a ford of `shallow-water` through a forest, a cliff of `impassable` on the hills.

Consumers SHOULD show a kind's `name` and `description`, and its `notes` to the DM, with a location of that kind or a cell of it.

### 7.7 Groups and their parts

People name a forest, not every patch of it; a town names a market square, not every row of stalls. A **group** (from 0.12), a location with `group: true`, is such a named whole, made of **parts** drawn on the map of its parent: the Greywood on the map of the vale, made of parts of a few hexes each.

```yaml
id: greywood
type: location
name: The Greywood
parent: vale
group: true
ground: forest
---
id: greywood-3
type: location
parent: greywood
shape: |
  ...
  >..
origin: { x: 12, y: 9 }
```

- A group has no `shape` and no `origin` of its own: it covers the cells of its parts. Its child locations with an `origin` are placed on its parent's grid, as if they were its siblings (§8.6), and so on through a group within a group: they are on its **map**.
- Its parts need no `name`. A part without one is shown by its group's name (§13.9). A part MAY have a name of its own, for a place of note in it (Wolf Hollow, in the Greywood), and a `ground` of its own (a marsh in the forest); without one, its ground is its group's.
- A group is never stood in, like a `passages` location (§7.2): the party is always in one of its parts. Its `access` changes nothing. Moving the party to the group itself puts it in a part (§13.4).
- Its parts are neighbours of whatever they share an edge with on the map, in the group or not (§13.2). `bounded` and the other inherited attributes come down through the group as through any location (§7.3).
- Anything else in the group, such as an encounter table or a description of the whole, is in the group, not in each part.

**Drawing** (informative). Consumers SHOULD draw a group's name once over each stretch of its parts that have no name of their own, and the edges between two parts of one group fainter than other boundaries, or not at all: the map reads as one Greywood, with its named places in it. A group is outlined by the edges of its parts with the rest of the map.

### 7.8 Light

`light` (from 0.15) says how lit a place is, whatever the party brings:

| Value | Meaning |
| --- | --- |
| `bright` | Lit well: a hall of torches, a lit street |
| `dim` | Twilight, a few embers, moonlight |
| `dark` | No light at all |
| `daylight` | Lit by the sun: the same as `{ day: bright, night: dark }` |
| `{ day?, night? }` (from 0.19) | How lit it is by day and by night: each half is `bright`, `dim` or `dark` |

- A plain value (`bright`, `dim`, `dark`) sets both halves.
- A half left out is that of the **nearest location above it that gives that half** (its group included, §7.7). The two halves are inherited each on its own: a vale that is `daylight`, a tavern in it with `{ night: dim }` (bright by day, from the vale), a cave in it that is `dark` (both halves). When no location above gives a half, that half is **unstated**: the world says nothing about it, and consumers show the place as they always did.
- A place is **affected by the time of day** when its two halves, once resolved, differ. Which half applies to a party follows from its clock and the world's `day` (§5.2, PLAY.md §8.3). A consumer with no party shows a place whose halves differ as unstated.
- What a party brings (the light it carries, its darkvision) belongs to the host. So do the rules of the game system on what one can see in each kind of light (the condition `can_see`, §10.12).
- Lamps, candles, fireplaces and the like are objects, not values of `light` (§10.11). How a source adds to the light of a place on a plan is told in PLAY.md §8.4 (§13.12).

## 8. Floor plans: shape, scale, orientation

A location MAY carry a **shape**: its floor plan drawn as a grid of characters, one character per cell. Shapes are optional; a world MAY mix locations with and without them.

```yaml
id: guards-corridor
type: location
grid: { size: 5, unit: ft }
shape: |
  .A...
  ..t.B
  .....
  .C...
legend:
  A: armoury-door
  B: courtyard-door
  C: cellar-stairs
  t: trapped-flagstone
```

### 8.1 Parsing

1. Remove every carriage return (U+000D). Remove trailing line feeds. Split on line feeds into **rows**, numbered from 0 at the top.
2. A row whose first character is `>` is a **marked** row: remove that one `>` (§8.4). If any row is marked, the shape is **hex**; otherwise it is **square**.
3. Remove trailing white space from each row.
4. Column `x` of row `y` is the `x`-th character (counting from 0, by Unicode code point) of the row. A cell beyond the end of its row, or outside the rows, holds a space.

Tabs MUST NOT appear in a shape. Lines MAY differ in length.

### 8.2 Characters

| Character | Meaning | Part of the location? |
| --- | --- | --- |
| `.` | Floor | yes |
| `#` | Solid: a pillar, a thick wall, a block of rock, when its size matters | no |
| `_` | Road: floor that is a road, a street or a beaten track (since 0.5) | yes |
| space | Not part of the location | no |
| `>` | Only as the first character of a row: the row is shifted (§8.4). Not a cell. | — |
| any other character | Defined by `legend` (the cell is floor with something on it) or by `terrain` (the cell is floor of that kind, §8.8). | yes |

- `legend` maps a single character other than `.`, `#`, `_`, `>`, space, tab, CR and LF to one id, or (from 0.16) to a **list** of ids when several things share the cells that character is drawn on: `X: [door-north, door-west, pit]`. A list holds at least two ids, all different. A world declaring a version before 0.16 MUST NOT use a list. (`_` is reserved since 0.5: a world declaring an earlier version MAY still use it as a key, and then it is not a road.)
- A character MUST NOT be a key of both `legend` and `terrain`.
- Every non-built-in character drawn in `shape` MUST be a key of `legend` or of `terrain`, and every key of either MUST be drawn.
- Two keys that map to a plain id MUST NOT map to the same one. From 0.16, an id MAY be named by several keys when at least one of those values is a list: its cells are then the cells of every character that names it. An id appears at most once within one list. So a pit across three cells keeps its own character `P: pit`, and the cell it shares with a door is drawn with another, `X: [pit, door]`:

  ```yaml
  shape: |
    ..PPX
  legend:
    P: pit
    X: [pit, door]
  ```

- A legend id (each id of a list, from 0.16) is either a **passage** with this location as one of its ends, or an **object whose `parent` chain reaches this location** (a trap, a fixture, a mob…). It MUST NOT be a location.
- A character MAY fill several cells: a pit, a trap across a corridor, a wide gate.
- A cell holds one character, and from 0.16 that character MAY name several things (the list above): a trap in a door's cell, two exits in one corner. Every object it names is in the cells it is drawn on, and every passage it names is on that cell's plan. Before 0.16, a second thing in the cell was placed with `where` or in its description, and still MAY be when it is not drawn.
- Consumers SHOULD draw every thing a cell's character names, for example side by side within the cell, each passage on its own side (§8.7). Producers and editors SHOULD write a list rather than leave one of the things out.
- A location with a shape SHOULD have every one of its passages in its legend.

In YAML, a shape is a literal block scalar (`|`). A block whose first line starts with a space needs an indentation indicator (`|2`).

### 8.3 Walls are borders

A shape holds only the location's own cells. A **wall** runs along every edge between a cell that is part of the location and a cell that is not (a space, a `#`, or beyond the drawing). Two rooms side by side touch directly: the wall between them has no thickness on the grid. Curves and diagonal walls are drawn as steps.

The **outer edges** of a cell are its edges whose neighbour is not part of the location.

**Boundaries** (from 0.10). An outer edge shared with a neighbour (§7.5), both of them unbounded, is a boundary, not a wall: the party may cross it anywhere. Consumers SHOULD draw every boundary alike, as a thin line much lighter than a wall, so that the map reads as one stretch of open ground divided into named parts.

### 8.4 Square and hex grids

**Square grid.** Each cell has four sides: `up`, `right`, `down`, `left`. Cell `(x, y)` covers the square from `(x, y)` to `(x+1, y+1)` in cell units, `y` downwards. Its neighbours are `(x, y−1)`, `(x+1, y)`, `(x, y+1)`, `(x−1, y)`.

**Hex grid.** Hexagons are pointy side up. Each cell has six sides: `up-right`, `right`, `down-right`, `down-left`, `left`, `up-left`.

- Rows are either **plain** or **shifted**: a shifted row sits half a cell to the right.
- Shifted and plain rows MUST alternate, starting from the first row that holds a non-space character (call it `y0`). That row is shifted if it is marked, plain otherwise. Row `y` is shifted when `(y − y0)` is even and `y0` is marked, or odd and `y0` is plain.
- Every shifted row that holds a character MUST be marked with `>`, and every plain row that holds a character MUST NOT be.
- Neighbours and geometry are given in Appendix B.
- `grid.size` is the distance between two opposite flat sides of a hex.
- A flat-top hex map is copied turned a quarter turn, so its points are at the top and bottom, and `orientation` says which way is up.

```yaml
id: hanged-mens-wood
type: location
grid: { size: 1, unit: mi }
shape: |
  ......
  >........l
  ........r
  >..p......
```

### 8.5 Scale and orientation

**Scale.** The inherited `grid` (§7.3) gives the size of one cell. Consumers MAY use it to show distances and sizes. A shape without any `grid` in effect is drawn without a scale.

**Orientation.** The inherited `orientation` says which compass direction is at the top of the shape *as drawn*, which is the way the author copied it from the source map. A map with north on the left has `orientation: { up: e }`. Shapes are always written as printed; all directions in the data stay true compass directions. Viewers SHOULD use `orientation` as the starting rotation of their map views, and MAY let the user turn the view.

To turn a grid side into a true compass direction (used in §8.7):

1. Take the side's **screen angle**, counter-clockwise from the right: `right` 0°, `up-right` 60°, `up` 90°, `up-left` 120°, `left` 180°, `down-left` 240°, `down` 270°, `down-right` 300°.
2. Its **bearing** on the drawing, clockwise from the top, is `90° − angle`.
3. Add `90° × q`, where `q` is 0, 1, 2 or 3 for `up` = `n`, `e`, `s`, `w`.
4. Divide by 45°, round to the nearest integer, take it modulo 8, and index `n, ne, e, se, s, sw, w, nw`.

With `up: n`, the `up-right` side of a hex is `ne`, its `right` side `e`. With `up: e`, a square's `up` side is `e` and its `left` side is `n`. The rounding never meets a tie.

### 8.6 Placing shapes: origin and levels

`origin: { x, y }` places cell `(0, 0)` of a location's shape on its **parent's grid**: cell `(x', y')` of the child is cell `(origin.x + x', origin.y + y')` of the parent's grid. When the parent is a group (§7.7, from 0.12), it is the grid of the group's own map, its nearest ancestor that is not a group: in this section and in §13, "parent" and "siblings" then mean that map and the other locations placed on it.

- The parent's grid is the parent's own shape grid, placed at `(0, 0)`, if it has one; otherwise an unbounded grid of the same scale.
- A location with `origin` MUST have a parent, and the same inherited `grid` and `orientation` as that parent.
- The rooms placed under one parent are a **level**, or several when the parent declares `levels` (below). Consumers MAY assemble the plan of a level from its rooms (§13.6).
- Placed siblings on the same level MUST NOT share a cell of the parent's grid: their cells that are part of their locations (§8.2), that is. In a world of a version before 0.8, all placed siblings are on one level.
- All shapes placed under one parent, and the parent's own shape, MUST use the same kind of grid (square or hex).
- On a hex parent grid, the odd rows (1, 3, …) are the shifted ones. A placed hex shape's `origin.y` MUST put its shifted rows on odd rows: row 0 of the child is shifted exactly when `origin.y` is odd. A parent's own hex shape SHOULD have its odd rows shifted too.

**Levels stacked on one grid** (from 0.8). A building's floors can be placed under the building itself, one above the other on its grid. The building then lists them in `levels`, from the bottom up, and each placed room says which one it is on with `level`:

```yaml
id: manor
type: location
access: passages
levels:
  - { key: cellar, name: Cellars }
  - { key: ground, name: Ground floor }
  - { key: upper, name: Upper floor }
```

- Each entry has a `key`, written like an id (§4.1) and unique in the list, and a `name`.
- All the levels share the parent's grid: a cell of one level is right above the same cell of the level below. Stairs drawn on the same cell of two levels arrive where they leave.
- A location MUST declare `levels` when two of its placed children are joined by a passage whose side, at either end, has the direction `up` or `down`. Without them, rooms one above the other cannot be told apart. A location whose placed children are all on one floor, or that puts each floor under a parent of its own, needs no `levels`.
- When a location has `levels`, each of its children with `origin` MUST have a `level` that is one of its keys. A location whose parent has no `levels` MUST NOT have a `level`.
- A passage between two placed children of one location, whose side at one end says `up`, MUST NOT lead to a lower level than that end's; one whose side says `down` MUST NOT lead to a higher level. A few steps between two rooms of one level are allowed. Any other passage, such as a `portal`, MAY join any two levels.
- The parent's own shape, if it has one, is part of every level: the ground the building stands on, or its outer walls.

### 8.7 Passages on a plan

A passage in a location's legend is drawn on that location's plan.

- A passage character on a cell with an outer edge is **in the wall** on that edge: a door, a gate, an arch, or an opening with nothing in it (§9.4).
- A passage character on a cell with no outer edge is in the floor or ceiling: a trapdoor, stairs, a ladder.
- From version 0.6, a passage whose `nature` is `stairs`, `ladder`, `trapdoor`, `dumbwaiter`, `lift` or `shaft` is in the floor or ceiling at an end whose side has the `direction` `up` or `down`, wherever its cells are: stairs along a wall, a ladder in a corner. Nothing is derived for that end. A doorway in a wall that opens onto stairs is a `door` (or an `opening`) whose side says `down`. In a world of an earlier version, such a passage on a cell with an outer edge stays in the wall.

The **direction of a side** can then be derived, and the side's `direction` MAY be omitted (§9.3). To derive it for the end of passage `P` in location `L`:

1. Let `C` be the cells of `L`'s shape that hold a character whose legend value is `P` or (from 0.16) a list that contains `P` (the cells of every such character together, when several name it). If there are none, nothing is derived (`absent`).
2. Let `E` be the outer edges (grid sides) shared by **every** cell of `C`.
3. If `E` has more than one side and the other end `L2` of `P` is placed on the same grid as `L` (both have `origin`, the same `parent`, the same `level` if any, and `L2` has a shape with `P` in its legend), keep only the sides of `E` across which some cell of `C` faces a cell of `L2` whose character in `L2`'s legend is `P` or a list that contains `P`. Neighbours are computed with `L`'s own row parity (Appendix B) and translated through both origins.
4. If exactly one side is left, the side's direction is that side turned into a compass direction (§8.5).
5. Otherwise nothing is derived: `ambiguous` if some cell of `C` has an outer edge (a corner, the end of a corridor), `floor` if none does (a trapdoor in the middle of the room).

**A written direction picks the side** (from 0.12). When nothing is derived (`ambiguous` or `floor`) and the side has a compass `direction` that is one of the sides of its cells turned into a compass direction (§8.5), the passage is in that side of its cells, whether or not it is an outer edge: a cave mouth in the south-west side of a hex of mountain, where the hill and the slope below it are one place. A passage going `up` or `down` stays in the floor or ceiling (above).

**Several passages in one cell** (from 0.16). Each passage of a list finds its side as above, on its own; the other things the character names do not matter. At a corner cell that holds two doors, one to a neighbour on the east and one to a neighbour on the south, step 3 keeps for each door the side that faces its own neighbour. When a neighbour is not placed on the grid, the side is written (`direction`, from 0.12, above):

```yaml
shape: |
  ...
  ..X
legend:
  X: [east-door, south-door]
```

Here `X` is the south-east corner: its outer edges are the south and the east. Each door has both sides in `E`, so each needs step 3 (its other end placed beside it, east or south) or a written `direction`, `e` for `east-door` and `s` for `south-door`; each is then in its own side of the cell. A trap or a mob named by the same list is in the cell, and in no side.

Two passages of one list SHOULD NOT be on the same side of the same cell (§15.3, warning 10); consumers that meet it draw both, side by side along that edge.

**Geometry of a passage.** When both ends' cells sit on one assembled level and face each other across an edge, the passage is in that wall and has no length. Otherwise consumers MAY draw it between its cells; the route of a longer passage stays in its description. A hallway whose shape matters is a location with its own shape, not a passage.

### 8.8 Terrain

`terrain` maps a single character, with the same restrictions as a `legend` key (§8.2), to a **kind of ground** (§7.6): a built-in one, or from 0.11 one of the world's own. Roads have their own built-in character, `_` (§8.2): on a hex map they show where the road runs, and consumers SHOULD draw them so. A cell holding that character is floor, part of the location, and of that kind. Before 0.11, `terrain` takes only `difficult`, `shallow-water`, `deep-water` and (from 0.10) `impassable`.

```yaml
id: flooded-crypt
type: location
shape: |
  ..~~~..
  .~~==~.
  ..~~~.A
  ::.....
terrain:
  "~": shallow-water
  "=": deep-water
  ":": difficult
legend:
  A: crypt-door
```

- A cell holds one character: a passage, an object (or, from 0.16, several of them, §8.2) or a terrain. Something standing in water is placed with `where` or in its description.
- How each kind moves is said by §7.6; its rules (movement cost, swimming checks) are the game system's. A kind that covers the whole location is its `ground` (§7.6).

### 8.9 Drawing passages

*Informative.* How the reference viewer draws a passage in the wall (§8.7), by its nature (§9.4); other consumers SHOULD draw them so that the three cases can be told apart:

- An **opening** is drawn as nothing at all: no wall and no mark on that edge. The two places read as one open space.
- A **door** (§9.4) is drawn as a door, **closed** or **opened**. It starts as its `closure` says (§9.1); the DM MAY open or close it during play (PLAY.md §6.3).
- Any other passage in a wall (a tunnel mouth, a window, a portal) keeps a gap in the wall with a mark of its nature.

On a boundary (§8.3), an opening draws nothing more than the boundary itself, and any other passage keeps its mark on the boundary line: crossing there is free anyway, and the passage only says what is there.

**Ends that are apart** (from 0.13). When both ends of a passage are drawn on one plan and are not side by side (a tunnel that runs a mile under the hills from one gallery to another), consumers SHOULD draw an **ellipsis** between them: three dots spaced evenly on the straight line between its two ends, with its `length` (§9.1), if it has one, beside the middle dot. The dots say only that the two ends are joined, not where the passage goes: it may wind or turn back.

A passage with a hidden side (§9.2) is drawn **shaded** on the DM's plan until it has been found from either end, or revealed; it is then drawn as its nature says. A plan shown to the players SHOULD NOT draw it at all until then.

### 8.10 Maps that join up with themselves

From 0.14. A hex map is flat unless the location whose map it is says otherwise with `surface`: a world where sailing west for long enough brings the party back from the east, or a whole globe.

```yaml
id: the-earth
type: location
bounded: false
surface: { form: cylinder, width: 80 }
```

| Key | Value | Meaning |
| --- | --- | --- |
| `form` | `cylinder` or `sphere` | REQUIRED. |
| `width` | integer, 3 to 1000 | REQUIRED for a cylinder, and only there: how many cells go round it. |
| `divisions` | integer, 1 to 100 | REQUIRED for a sphere, and only there: in how many steps each edge of the icosahedron is cut. |

- `surface` is about the map of the location that has it: the grid its children are placed on (§8.6), and its own `shape` if it has one. It is not inherited.
- It is for hex maps only. A location with a `surface` MUST NOT be a group, and MUST NOT have both a `shape` and an `origin`: its map would be part of another one.
- Everything is still written as a flat map, with `shape` and `origin`. Only what lies across a side changes: wherever this specification speaks of the neighbour of a cell, of cells that share an edge, or of the cell on the other side of a wall (§7.5, §8.3, §8.7, §13.2), it means the cell this section gives.

**Cylinder.** Cells `(x, y)` and `(x + width, y)` are the same cell, on every row: the right side of column `width − 1` is the left side of column 0. A cylinder has no top or bottom but the last rows drawn on it; it suits a world without its poles.

**Sphere.** Hexagons alone cannot close a sphere. The map is an icosahedron, whose 20 triangles are cut into hexagons: with `n` divisions it has `10n² + 2` cells, of which exactly 12 are **pentagons**, one on each of its corners. A pentagon is a cell like any other: it can belong to a location and hold anything a hexagon can. It has five sides.

| `divisions` | Cells | Across a cell, on a world the size of the Earth |
| --- | --- | --- |
| 4 | 162 | 1,900 km |
| 8 | 642 | 960 km |
| 16 | 2,562 | 480 km |
| 32 | 10,242 | 240 km |

The sphere is written unfolded, with one corner at the north pole and one at the south. It has `5n` columns and the rows `0` to `3n`, and each row is a ring round the poles. Columns are counted modulo `5n`. In what follows, every division by 2 comes out whole.

- **The middle**, rows `n` to `2n`, has every column from 0 to `5n − 1`, and joins its left side to its right one, like a cylinder.
- **The north cap**, rows `0` to `n − 1`, has five teeth, numbered `k` from 0 to 4. On row `y`, tooth `k` has `y` cells, starting at column `k·n + (n mod 2 + n − y − y mod 2) / 2`. Row 0 has one cell, the pole, where tooth 0 would start.
- **The south cap**, rows `2n + 1` to `3n`, has five teeth too. On row `y`, tooth `k` has `3n − y` cells, starting at column `k·n + (n + n mod 2) / 2 + (y − 2n − y mod 2) / 2`. Row `3n` has one cell, the pole, where tooth 0 would start.
- The rest of the two caps are **gaps**: there is no cell there.

With 2 divisions, 42 cells:

```
 .
>. . . . .
..........
>..........
..........
> . . . . .
  .
```

The gaps close up: the right edge of each tooth is the left edge of the next one. Between cells of the map a side leads where it does on a flat one (Appendix B). Where it would lead into a gap, or off the map:

- **From the last cell of a row of a tooth**, `right` leads to the first cell of the same row of the next tooth, and the other side that faces the gap to the first cell of the row nearer the pole, in the next tooth (or to the pole).
- **From the first cell of a row of a tooth**, two sides face the gap on its left. In the north cap, `up-left` leads to the last cell of the same row of the tooth before, and `left` to the last cell of the row below, in the tooth before. In the south cap, `down-left` leads to the last cell of the same row of the tooth before, and `left` to the last cell of the row above, in the tooth before. When the row below (in the north) or above (in the south) is part of the middle, the cell meant is the one just left of the cell that `down-left` (or `up-left`) leads to.
- **Five corners on row `n`**, in columns `0`, `n`, `2n`, `3n` and `4n`, have no `up-left` side. **Five on row `2n`**, in columns `k·n + (n + n mod 2) / 2`, have no `down-left` side.
- **The poles** have no `left` side. From the north pole, `down-left`, `down-right`, `right`, `up-right` and `up-left` lead to the first cells of teeth 0 to 4 on the next row, in that order; from the south pole, `up-left`, `up-right`, `right`, `down-right` and `down-left` do.

Every side leads back: if `B` is across a side of `A`, then `A` is across one side of `B`, not always the opposite one.

**Directions on a sphere.** Rows are rings, so the compass directions of §8.5 hold but in two cases. On the first cell of a row of a tooth, the two sides facing the gap turn with the map: in the north cap `up-left` has the direction of `left`, and `left` that of `down-left`; in the south cap `down-left` has that of `left`, and `left` that of `up-left`. And every side of the north pole is `s`, every side of the south pole `n`. The `orientation` of a sphere is `n`.

**What is drawn on it.**

- Every cell of a placed location MUST exist on the map. Columns past the last one wrap round, so a place across the join MAY be written in one piece, from an `origin` near the right side.
- No cell of the map is drawn twice, by one location or by two on one level, whatever columns they are written in.

*Informative.* A consumer SHOULD let the reader go round a cylinder without meeting an edge, and SHOULD draw a sphere as a globe or around the place shown, not only unfolded. The centre of a cell of a sphere, in the triangle of corners `A`, `B` and `C`, is the point `aA + bB + cC` pushed out to the sphere, where `a`, `b` and `c` are its distances in cells from the sides facing those corners, divided by `n`. The corners between the poles are at latitudes 26.57° north and south, 72° of longitude apart, the southern ones 36° further east than the northern ones. A consumer that does not know `surface` reads such a world as a flat map with a cut in it.

## 9. Passages

### 9.1 Attributes

A passage connects two locations, `a` and `b`, at any level of the hierarchy, and is described once. It has no `parent`.

| Attribute | Value | Meaning |
| --- | --- | --- |
| `a`, `b` | location ids | The two ends. REQUIRED. MUST differ. |
| `nature` | string | What it is (§9.4). Free text. |
| `flow` | `both` (default), `a-to-b`, `b-to-a` | Which way it can be crossed: one way for a drop or a slide |
| `closure` | `open`, `closed`, `locked`, `barred` | How it is now (in a world as prepared, at the start, §5.3). Default: `closed` for a door (§9.4) in a world of version 0.4 or later, `open` otherwise |
| `lock` | check | How to open it when locked |
| `key` | list of ids | What opens the lock, usually the loot holding the key |
| `side_a`, `side_b` | side | How it is seen and used from each end |
| `length` | string | How long it is, in the world's words: `"1½ miles"`, `"an hour bent double"`. Free text. Since 0.13. |

The passage's `description` says what it is ("a narrow, damp tunnel"). A side's `description` says how it goes from that end. Traps, guards or clues on a passage are contained objects whose `parent` is the passage.

### 9.2 Sides

| Attribute | Value | Meaning |
| --- | --- | --- |
| `direction` | direction (§4.5) | Where it leaves this end's location |
| `label` | string | Detail or non-compass wording: "north wall, behind the tapestry", "following the river" |
| `description` | Markdown | What you see and experience starting from this end |
| `visibility` | `visible` (default), `hidden` | Hidden from this end only |
| `discovery` | check | How it is found from this end |
| `revealed_by` | `other-side`, or the id of an event | What reveals a hidden side: opening it from the other end, or the event |
| `variants` | list of `{ if, text, append? }` | Text that depends on state, in place of this side's `description` (§10.18). Since 0.19. |

- Use a compass direction when the exit is in a wall or an edge (a door in the south wall), `up`/`down` for stairs, ladders and trapdoors, and `in`/`out` only when no compass direction applies.
- Each side has its own direction. The two are often opposite but need not be: a corridor that bends, stairs that go `down` from one end and leave `e` at the other.
- A hidden side with `revealed_by` and no `discovery` cannot be found by searching from that end: the trapdoor that shows only once opened from below.

### 9.3 When `direction` is required

A side MAY omit `direction` when one can be derived from the shape of its location (§8.7). A compass direction written anyway MUST equal the derived one. `up` and `down` MAY always be written and take precedence over a derived one (a door in the west wall that opens onto stairs going down). Stairs, a ladder, a trapdoor, a dumbwaiter, a lift or a shaft whose side says `up` or `down` are then in the floor or ceiling, not in the wall (§8.7, from 0.6).

`direction` is REQUIRED:
- for `up`, `down`, `in` and `out`, which a flat grid cannot show;
- when the side's location has no shape, or the passage is not in its legend;
- when no direction can be derived (§8.7, steps 1 and 5).

### 9.4 Nature

Suggested values: `opening`, `door`, `gate`, `stairs`, `ladder`, `trapdoor`, `dumbwaiter`, `lift`, `shaft`, `tunnel`, `corridor`, `street`, `road`, `path`, `bridge`, `window`, `portal`. Other values are allowed. Consumers MAY pick an icon from it.

- **`opening`**: two places that are open to each other, with nothing in between: the end of a wide hall where it becomes another room, a cave that widens, a square that opens onto a street. Someone walking through sees nothing to cross. A passage with a length of its own, even a short one, is a `tunnel` or a `corridor`; a hallway whose shape matters is a location (§8.7). An opening is `open` and has no `lock` or `key`.
- **Doors**: `door`, `gate` and `trapdoor` are the natures that open and close. Without a `closure`, a door starts `closed` in a world of version 0.4 or later (§9.1). Consumers SHOULD let the DM open and close a door during play (§8.9, PLAY.md §6.3).

*Version 0.3 and earlier*: a passage without `closure` is `open`, whatever its nature. A file keeps the meaning of the version it declares.

### 9.5 More than two ends

A passage always has two ends. Something that links three or more places (a crossroads, a hall of doors) is a small location with one passage to each place.

Floors stacked on one grid are levels of one location (§8.6). When the places are stacked one above the other (a dumbwaiter serving three floors, a lift, a well), use one small location per stop: a passage from each place to its stop, and `up`/`down` passages from stop to stop. A single location for the whole shaft cannot say at which stop the party is, so its exits would point the wrong way.

## 10. Contained objects

Each type below takes the shared attributes (§6.2) and adds its own.

### 10.1 mob

| Attribute | Value | Meaning |
| --- | --- | --- |
| `creatures` | list of creature entries, at least one | REQUIRED unless `from` is set. One entry for a lone creature, several for a mixed group. |
| `behavior` | Markdown | Patrols, flees at half strength… |
| `alive` | boolean, default `true` | Whether it is alive: `false` for a dead group, which stays where it fell. Since 0.17. |
| `conscious` | boolean, default `true` | Whether it is awake: `false` for a group knocked out and left behind, neither dead nor captured. Since 0.18. |
| `attitude` | `hostile`, `wary`, `neutral`, `friendly`, `allied` | How it stands toward the players now: one value for the whole mob. Not stated when absent. Since 0.17 (§10.4). |
| `captured` | boolean, default `false` | Whether the players hold it prisoner, apart from its attitude: a captured goblin may still be hostile. Since 0.17. |

A **creature entry** is:

| Key | Value | Meaning |
| --- | --- | --- |
| `name` | string | REQUIRED. As found in the catalog. |
| `count` | integer ≥ 1 | Default 1. In a game's copy, how many there are now (§5.3). |
| `catalog` | catalog hint | §4.6 |
| `ext` | extensions | e.g. `ext.dnd5e.hp` to override the stat block |

Statistics come from the stat block the consumer resolves. Current hit points are the host's.

**One object is one group in one condition.** A mob's `alive`, `conscious`, `attitude` and `captured` are those of all its creatures. When the members of a group part ways (four goblins, two killed, two fled), play splits it into two objects, the new one with an id the action gives, so that each says its own condition (PLAY.md §6.4). The ones that are dead stay a mob with `alive: false`; the count is kept, so `count: 2, alive: false` says that two lie dead.

A mob MAY hold the loot, documents and clues it carries, as its children (§6.3). The players get them once the mob is defeated.

**Defeated** (from 0.18) is a term of its own, for a mob or an npc: it is defeated when `alive` is `false`, or `conscious` is `false`, or `captured` is `true`. A defeated creature is out of the fight, wherever it lies. What a **mob** carries is reachable once it is defeated (§6.3). Defeated is derived, never written: the three attributes say why, and a creature that is dead and captured is defeated twice.

### 10.2 loot

| Attribute | Value | Meaning |
| --- | --- | --- |
| `items` | list of item entries | One entry for a single item, several for a hoard |
| `coins` | `{ pp?, gp?, ep?, sp?, cp? }`, integers ≥ 0 | Platinum, gold, electrum, silver, copper |
| `container` | string | Chest, corpse, under the floorboards |
| `light` | light source (§10.11) | It gives light: a lantern, a torch. Since 0.15. |
| `taken` | boolean, default `false` | Whether the players have taken it. It stays in the world, where it lay, so that a host can match it with its inventory. Since 0.17. |

An **item entry** is:

| Key | Value | Meaning |
| --- | --- | --- |
| `name` | string | REQUIRED |
| `quantity` | integer ≥ 1 | Default 1. In a game's copy, how many there are now (§5.3). |
| `catalog` | catalog hint | §4.6 |
| `rarity` | `common`, `uncommon`, `rare`, `very-rare`, `legendary`, `artifact` | |
| `value` | string | Free text: "50 gp" |
| `notes` | Markdown | For the DM |
| `ext` | extensions | |

A container that matters in itself (it is locked, trapped, holds a clue) is a fixture or a loot with children.

Loot is taken whole. A hoard whose parts go different ways is split like a group (PLAY.md §6.4), each part an object of its own.

### 10.3 clue

| Attribute | Value | Meaning |
| --- | --- | --- |
| `content` | Markdown | What is learned. REQUIRED unless `from` is set. |
| `targets` | list of ids | What it points to on the map: locations, NPCs, objects, events |

`targets` makes a graph beside the graph of passages: reasons to go somewhere on the map. Which scenes of a story a clue leads to is said by the scenario, not the world (§12).

### 10.4 npc

| Attribute | Value | Meaning |
| --- | --- | --- |
| `catalog` | catalog hint | Stat block to use |
| `role` | string | Innkeeper, burgomaster, spy |
| `goals` | Markdown | What they want |
| `personality` | Markdown | How to play them |
| `attitude` | `hostile`, `wary`, `neutral` (default), `friendly`, `allied` | How they stand toward the players. In a game's copy, now (§5.3). `wary` and `allied` since 0.17. |
| `alive` | boolean, default `true` | Whether they are alive. Since 0.17. |
| `conscious` | boolean, default `true` | Whether they are awake: `false` when knocked out. Since 0.18. |
| `captured` | boolean, default `false` | Whether the players hold them prisoner, apart from their attitude. Since 0.17. |
| `knows` | list of `{ fact or clue, if? }` | What they can reveal (§10.19). Since 0.19. |
| `may` | list of named reactions | What they are allowed to cause (§10.19). Since 0.19. |

An NPC is one unique, named individual. An unnamed guard, or several identical guards, is a mob.

### 10.5 trap

| Attribute | Value | Meaning |
| --- | --- | --- |
| `trigger` | string | What sets it off |
| `detect` | check | How to spot it |
| `disarm` | check | How to disable it |
| `save` | check | How to resist it |
| `effect` | Markdown | What happens |
| `armed` | boolean, default `true` | Whether it is set: now (§5.3). That it went off once is for the log. |
| `resets` | boolean, default `false` | Re-arms after triggering |
| `when` | trigger (§10.14) | What sets it off, for a program. Since 0.19. |
| `if` | condition (§10.12) | It goes off only when this holds. Since 0.19. |
| `then` | list of effects (§10.13) | What happens when it goes off and its `save`, if any, is passed. Since 0.19. |
| `fail` | list of effects | What happens when its `save` is failed. Only with a `save`. Since 0.19. |

Damage dice and types go in `ext` (e.g. `ext.dnd5e.damage: "4d10 bludgeoning"`).

### 10.6 fixture

| Attribute | Value | Meaning |
| --- | --- | --- |
| `interactions` | Markdown | What happens when it is used |
| `light` | light source (§10.11) | It gives light: a brazier, a fireplace, a lamp on a wall. Since 0.15. |
| `actions` | list of named reactions | What the players can do with it, for a program (§10.17). `interactions` stays for people. Since 0.19. |

Fixtures are often the parent of clues, traps and loot.

### 10.7 event

| Attribute | Value | Meaning |
| --- | --- | --- |
| `trigger` | string | Time, action or condition. REQUIRED unless `from` or (from 0.19) `when` is set. |
| `effect` | Markdown | What happens |
| `repeat` | `once` (default), `each` | Whether it can happen again |
| `happened` | boolean, default `false` | Whether it has happened. Only an event with `repeat: once` says it: one that can happen again is never done. Since 0.17. |
| `when` | trigger (§10.14) | What makes it happen, for a program. Without it, it happens only when an effect or the GM makes it. Since 0.19. |
| `if` | condition (§10.12) | It happens only when this holds. Since 0.19. |
| `check` | check (§10.15) | A check that picks `then` or `fail`. Since 0.19. |
| `then` | list of effects (§10.13) | What happens, for a program. `effect` stays for people. Since 0.19. |
| `fail` | list of effects | What happens when the `check` is failed. Only with a `check`. Since 0.19. |

The children of an event appear when it happens.

### 10.8 encounter-table

| Attribute | Value | Meaning |
| --- | --- | --- |
| `mode` | `roll` (default), `sequence` | `roll`: roll the die. `sequence`: the entries happen in order, one each time, with no die. |
| `die` | `d<N>`, e.g. `d12` | REQUIRED when `mode` is `roll` |
| `when` | string | When to roll, or when the next entry happens, in words: "when the party camps". What `travel` can say, it says. |
| `travel` | `{ hours, chance? }` | From 0.15. How often and how likely a journey brings the table up: see below and §13.11. |
| `entries` | list of entries, at least one | REQUIRED unless `from` is set |
| `used` | list of integers ≥ 0, no repeats | In `sequence` mode, the indexes (from 0, in `entries`) of the entries that have happened. Each below the number of entries. Only in `sequence` mode. Since 0.17. |

`travel` (from 0.15) lets tools roll on the table while the party travels. How often and how likely belong to the world; the pace belongs to the traveller and is not written here.

- `hours`: REQUIRED in `travel`; a number above 0. One roll per that many hours of travel.
- `chance`: OPTIONAL; a string `"<n> in <m>"` of two integers with 1 ≤ n ≤ m, e.g. `"1 in 6"`. Each roll brings an encounter with that chance; without `chance` it always does. When it does, the table is rolled on, or, in `sequence` mode, the next entry happens.
- `travel` works in both modes, and, like any attribute, comes through `from` (§11). A table without `travel` is never rolled on by travelling; its `when`, if any, is for the DM.
- A place SHOULD have at most one table with `travel` (§15.3, warning 9). If it has several, the first, in the order the world gives them, counts. A consumer MAY limit the number of rolls it makes in one journey (PLAY.md §8.2, §13.11).

An **entry** is `{ range?, text?, mob? }`:

- `range`: an integer ≥ 1, or a string `"<from>-<to>"`. REQUIRED on every entry when `mode` is `roll`. The ranges of a roll table SHOULD cover the die without overlapping.
- `text`: Markdown, what happens.
- `mob`: the id of a mob, usually a template, that the entry brings.

An entry SHOULD have `text`, `mob` or both. In `sequence` mode the list order is the order of the happenings, and the next one is the first whose index is not in `used`.

### 10.9 service

| Attribute | Value | Meaning |
| --- | --- | --- |
| `offers` | list of `{ name, price?, catalog?, ext? }` | `name` REQUIRED; `price` free text ("2 sp") |
| `hours` | string | When it is available |

### 10.10 document

A document is something the DM hands to the players, or may choose to: a letter, a map, a page of a journal, a wanted poster. The players can keep it and read it again. A painting on a wall or an inscription carved in stone is not a document but a fixture, which may hold clues.

| Attribute | Value | Meaning |
| --- | --- | --- |
| `form` | string | What it is: letter, map, journal, scroll, poster… Free text. |
| `text` | Markdown | Its content, as the players read it |

- `description` says what it looks like (yellowed paper, a broken wax seal); `text` is what is written on it. `text` is OPTIONAL: a map or a drawing may have no text worth transcribing.
- A document is not necessarily a clue. What reading it teaches is given by **clues whose parent is the document**, one clue per thing learned. Several documents that teach the same thing each hold their own clue.
- When the players receive a document, they have seen every clue it holds. Play counts those clues as seen by the party that was given the document (PLAY.md §6.5).
- A document is found and taken like anything else: `visibility` and `discovery` for a letter hidden in a drawer, its parent for where it lies or who hands it over (an npc, a mob that carries it).
- The format holds no files. An application that has a file for a document (a scan of the handout, a PDF) keeps it and links it to the document's id, which never changes (§4.1).

```yaml
id: smugglers-letter
type: document
name: The smuggler's letter
parent: captains-cabin
form: letter
description: A damp letter, its wax seal broken, tucked under the captain's pillow.
visibility: hidden
discovery: { skill: Investigation, dc: 12 }
text: |
  Tide's in on the third night. Same cove, same lantern.
  Bring the crates to the chapel; the priest has the key. — M.
contents:
  - id: letter-names-the-cove
    type: clue
    content: The smugglers land at the cove on the third night.
    targets: [smugglers-cove]
  - id: letter-names-the-priest
    type: clue
    content: The village priest is in league with the smugglers.
    targets: [father-anselm]
```

### 10.11 Light sources

A fixture or a loot with a `light` (from 0.15) is a **light source**: a candle, a lamp, a lantern, a torch, a brazier, a fireplace, a campfire. `light` is an object `{ source?, bright?, dim?, unit?, lit?, fixed? }` and allows no other key.

| Key | Value | Meaning |
| --- | --- | --- |
| `source` | `candle`, `torch`, `lamp`, `lantern`, `brazier`, `fireplace`, `campfire` | What it is: it gives the usual reaches below |
| `bright` | number ≥ 0 | How far from the source the light is bright. Replaces the usual reach. |
| `dim` | number ≥ 0 | How far from the source the light is dim (bright light included). Replaces the usual reach. |
| `unit` | `ft` (default), `m` | The unit of `bright` and `dim` |
| `lit` | boolean, default `true` | Whether it burns: now, in a game's copy (§5.3) |
| `fixed` | boolean, default `false` | It cannot be lit or put out in play: the cold blue lamps of a hall, a sun-crystal |

**Usual reaches**, in feet:

| `source` | `bright` | `dim` |
| --- | --- | --- |
| `candle` | 5 | 10 |
| `lamp` | 15 | 45 |
| `lantern` | 30 | 60 |
| `torch`, `brazier`, `fireplace`, `campfire` | 20 | 40 |

- Both reaches are measured **from the source**, so `dim` is at least `bright`. Without a `source`, at least one of `bright` and `dim` is REQUIRED. A reach that is not given is the usual one of the `source`; without a `source`, `bright` is 0 and `dim` is `bright`. Once these are applied, `dim` MUST be at least `bright` (§15.2, rule 21).
- Usual reaches are in feet; on a plan whose grid is in metres they are converted (§13.10).
- `lit` says whether it burns, now, like the `closure` of a door (§5.3): in a world as prepared, at the start. A consumer SHOULD let the DM light and put out a source that is not `fixed` (PLAY.md §6.3); a `fixed` source always burns as its `lit` says.
- A `light` object is inherited through `from` like any attribute (§11): replaced whole. An instance that only wants to be unlit writes its `source` again.
- A source that has been put out, a loot that has been taken (`taken`, §10.2), and a loot that is gone (no `parent`, §5.3), give no light.

```yaml
id: guard-brazier
type: fixture
name: Brazier
parent: guard-room
description: A basin of coals on three legs.
light: { source: brazier }
```

### 10.12 Conditions

*Since 0.19.* The prose fields of this section (`trigger`, `effect`, `interactions`, `behavior`, a check written as text) are for a person: a DM who reads them and decides. An author MAY write, **beside** the prose, a structured version that a program can run without a DM: conditions (this section), effects and reactions (§10.13), triggers (§10.14), checks (§10.15), the generic actions of a place (§10.16), the actions of a fixture (§10.17), text that depends on state (§10.18), and what an npc knows and may do (§10.19). How a host runs them is in PLAY.md §6.6 (§10.20).

- **The prose stays.** When both are there, the structured version is what a program runs and the prose is what a person reads. They SHOULD say the same thing. A program never reads the prose to decide anything. A world with none of this means what it meant before, and a consumer that does not know it ignores it (§16.1) and shows the prose.
- **Names, not rules** (§1.3, goal 5). Conditions and effects speak only of what the format already names: places, passages, loot, creatures, traps, events, light, and what the party knows. None speaks of hit points, damage, armour or any other statistic, so a world for a game that tracks sanity instead is written the same way. What the game system decides stays with the host and the system: how a check is rolled, what a failed save costs. The author names it in a check (`{ skill, dc }`, in the system's own words), in the text of a `show` effect, or in `ext` (§16.2), which an effect MAY carry for the host. A world is therefore fully runnable only by a host that knows the system whose data it carries (the skills of its checks, its `ext.<system>`); any other host runs the structure and asks a person for the rest.
- **Out of scope.** Stat blocks and item rules (§1.4), goals, endings and win or lose, and dialogue trees. Nothing here says that the game is won or lost.

A **condition** is an object with one key. (It has nothing to do with the `conditions` of a location, which are free text: fog, silence.)

| Key | Value | True when |
| --- | --- | --- |
| `all` | list of conditions | every one of them is true |
| `any` | list of conditions | at least one is true |
| `not` | condition | it is false |
| `object`, with attributes | an id, and one or more attributes of that object, each with a value or a list of values | the object has each attribute with that value, or one of those values (several attributes: all hold) |
| `has` | loot id | the party took the loot and still holds it |
| `known` | id | the party has visited, found, seen or been given it |
| `first_visit` | location id | the party is on its first visit there |
| `at` | location id | the party's place is that location or is within it |
| `light` | `dark`, `dim`, `bright`, or a list of them | the light at the party's place, at its time of day, is one of them |
| `can_see` | boolean | at least one character of the party can see at its place (`true`), or none can (`false`) |
| `night` | boolean | it is night for the party (`true`), or day (`false`) |

The attributes are the world's own, with the names and the kinds of value they have in the object's type. A list of values means one of them; it is for `closure` and `attitude`, the others are booleans.

| Object | Attributes |
| --- | --- |
| passage | `closure`: `open`, `closed`, `locked`, `barred` (§9.1) |
| mob, npc | `alive`, `conscious`, `captured` (§10.1, §10.4); `attitude`: `hostile`, `wary`, `neutral`, `friendly`, `allied`; and `defeated` (§10.1), the one derived term: `true` when `alive` is `false`, or `conscious` is `false`, or `captured` is `true` |
| trap | `armed` (§10.5) |
| fixture or loot with a `light` | `lit` (§10.11) |
| loot | `taken` (§10.2) |
| event | `happened`, only for an event with `repeat: once` (§10.7) |

Each is how the object is **now** (§5.3), for the whole game, with its default when absent (§6.4): an absent `alive` is `true`; an absent `attitude` is `neutral` for an npc, and for a mob matches no value. Examples: `{ object: ogre, alive: false }` (the ogre is dead), `{ object: innkeeper, attitude: [friendly, allied] }`, `{ object: vault-door, closure: [open, closed] }`, `{ object: ogre, alive: true, attitude: wary }` (both).

- **`has` and `taken`.** `{ object: key, taken: true }` is the world's flag: some party took it, and it says nothing of which. `{ has: key }` is the party's: **this party** took it (a `take` of its in the log) and **still holds** it (no later `place` of it moved it away). It is derived from the log, like the rest of what a party knows (PLAY.md §4, `held`), and names an id, never an item name. `has` is for a **unique** object only: a key to one room, a named artifact. An author SHOULD NOT use it for a kind of thing (a lantern, a torch, a rope): a party with another lantern would not pass. What a kind of thing does for the party is measured by the format (`light`, `can_see`), or stays prose. A loot that is gone (`remove`, PLAY.md §6.4) keeps `taken: true` until a `place` brings it back.
- `known` is true when the id is in the party's `visited`, `found`, `seen` or `given` (PLAY.md §4). For a passage, finding one of its hidden sides counts.
- `first_visit` is true from the time the party first comes to be in the location, or within it, until its place is outside it. It is a fact of the party's log, not of the world (PLAY.md §4, `first`).
- `light` is the level of **literal light** at the party's place: its own `light` (§7.8), the half for the party's time of day (PLAY.md §8.3), raised, on a plan, at the middle cell of the place by the sources that burn and by the lights the party carries (PLAY.md §8.4). A place with no cells has only its own `light`, raised by the lights the party carries. A host that runs a `light` or a `can_see` condition **MUST count the lights its party carries**, or ask the player or the DM. A place whose light is unstated matches none, unless the party carries lights: it is then at least the level of the carried lights. Use `light` for what light itself does (a creature that flees bright light).
- `can_see` is what the party can make out: **at least one of its characters can see at its place**. The host decides it from the light at the place, the lights the party carries and its game system (darkvision, blindness, magical darkness). A host with no rules on sight falls back on the light: the party sees when the light at its place is `dim` or `bright`, carried lights counted. `{ can_see: true }` is the runnable form of the text "automatic if the party carries a light" (§4.3).
- What needs a party (`has`, `known`, `first_visit`, `at`, `light`, `can_see`, `night`) is false for a consumer that has none, such as a viewer of a world as prepared.

```yaml
if:
  all:
    - { object: ogre, alive: false }
    - { can_see: false }
```

### 10.13 Effects and reactions

*Since 0.19.* An **effect** says one thing that happens. It is an object with `do` and the fields of that action, **as PLAY.md §6 defines the play action of the same name, without its `party`**: the party is the one that the effect happens for. Any effect MAY also carry `ext` (§4.7), data for the host with the game system.

| `do` | Fields | Is, in the log |
| --- | --- | --- |
| `open`, `close`, `lock`, `unlock` | `passage` | the action of that name |
| `light`, `put-out` | `source` | the action of that name |
| `take` | `loot` | `take`: the party takes it. A loot an npc gives is taken the same way |
| `trigger`, `arm`, `disarm` | `trap` | the action of that name |
| `happen` | `event` | `happen`; the event then runs (PLAY.md §6.6) |
| `kill`, `revive`, `knock-out`, `wake`, `capture`, `release` | `target` (a mob or an npc) | the action of that name |
| `set-attitude` | `target`, `attitude` | `set-attitude` |
| `remove` | `object` (a mob, an npc or a loot) | `remove`: a creature is gone, nobody knows where; a loot is gone (sold, lost, given away, used up) and is no longer held |
| `place` | `object` (a contained object), `parent` | `place`: it is moved, with what it carries. A loot moved away is no longer held |
| `find` | `target` (a hidden object, a trap or a passage), `side`? | `find`: reveal a hidden thing to the party |
| `see` | `target` (a clue or a location) | `see` |
| `give` | `document` | `give` |
| `go` | `to`, `minutes`? | `go`, with no `travel`: the party is moved (a pit, a portal) |
| `wait` | `minutes` | `wait`: time passes |
| `show` | `text` (Markdown) | nothing. The host shows the text to the party (§4.2) |
| `roll` | `table` | the roll of PLAY.md §8.2 on that table, with its `chance` if it has one, and the `encounter` action for the entry it gives, if any (PLAY.md §6.3) |

No other action is an effect: not those of characters and parties, nor `forget`, `split-group` and `add`, nor `encounter` (use `roll`). An effect never changes a number the format does not have: damage, healing and the like are said in a `show` and, for the host, in its `ext`.

A **reaction** is what holds effects. All of its keys are optional but one of `then` and `fail`:

| Key | Value | Meaning |
| --- | --- | --- |
| `if` | condition (§10.12) | It happens only when this holds. Absent: always. |
| `check` | check (§10.15) | A check that picks what follows. |
| `then` | list of effects | Run when `if` holds and the check, if any, is passed. |
| `fail` | list of effects | Run when `if` holds and the check is failed. Only with a `check`. |

The effects of a list run in order. **An effect that would change nothing is skipped, and the rest go on**: a trap that is not armed is not triggered, a door already open is not opened again. **An effect that is impossible voids the whole branch** (a lock on an opening, a loot another party holds, an id of the wrong type): the host checks every effect, each after the ones before it, before it writes any, and when one is impossible none is written, no `show` of the branch is shown, and nothing happens. `fail` is for a failed check and is not run in its place. PLAY.md §6.6 says which is which, effect by effect. So a lever can open the drawbridge and also trigger a needle trap that may have been disarmed. Where a reaction sits:

| Where | Fields | It runs when |
| --- | --- | --- |
| event (§10.7) | `when`, `if`, `check`, `then`, `fail` | its trigger happens (§10.14), or an effect or the GM makes it happen |
| trap (§10.5) | `when`, `if`, `then`, `fail` | its trigger happens, or an effect or the GM triggers it. Its `save` is the check. |
| location (§10.16) | `on` | the players do a generic action there |
| fixture (§10.17) | `actions` | the players choose that action |
| npc (§10.19) | `may` | the host has the npc do it |

An author SHOULD NOT name, in a `show` or a variant, a hidden thing that the players may not yet have found: the text is shown as written. The order in which reactions run across files follows the order of the objects of the world, which §14.3 gives (the code-point order of the paths, then the nesting). A `then` that shows the text of an outcome is how a door that will not open, a trap that goes off, and a search that finds something or nothing are told: no field of its own.

### 10.14 Triggers

*Since 0.19.* The `when` of an event or a trap says what makes it happen. It is an object with `do`, and what else it needs. **A key left out matches any value.**

| `do` | Other keys | Happens when |
| --- | --- | --- |
| a play action (PLAY.md §6), or a list of them | the fields of that action, as §10.13 gives them, each an id (`attitude` a value, `side` `a` or `b`); with a list, fields that belong to every action of it | that action is written, for any party, with those values |
| `enter` | `place` | the party comes to be in the location, or within it, when it was neither before. Also when a party is formed there. When it comes into a place within several that it was outside, each is entered, from the outermost in. A `go` with `travel` enters only its destination: the places along the way are visited, not entered. |
| `blocked` | `passage` | the party tries to open or cross the passage and cannot (PLAY.md §6.6): no way past is left once its `key` and `lock` have had their say, it is `barred`, or `flow` is the other way. No action is written. |
| `clock` | `after` (minutes above 0) | an action (`go`, `wait`) moves the party's clock from before `after` to `after` or later (PLAY.md §4). |

Examples: `{ do: take, loot: iron-key }`; `{ do: [kill, knock-out, capture], target: ogre }` (the ogre is defeated); `{ do: open, passage: vault-door }`; `{ do: enter, place: crypt }`. An event that tells the first visit is `when: { do: enter, place: crypt }` with `if: { first_visit: crypt }`. Its `repeat` and `happened` say whether it can happen again. A place that tells something each time is an event with `repeat: each`.

A trap that goes off on entering a room has `when: { do: enter, place: room }`. A trap on a chest is set off by an effect: `{ do: trigger, trap: chest-trap }`, in the action that opens the chest. The prose `trigger` of an event or a trap stays, for people.

### 10.15 Checks a program can run

*Since 0.19.* A check (§4.3) is now one of three forms:

1. a **text**, such as `"automatic if the party carries a light"`. A program cannot run it;
2. an **object** `{ skill, dc, note? }`. The host rolls it, by the rules of its game system. `skill` is the author's word, `dc` the difficulty, both as the system says them; this format has no list of skills and does not say how a roll is made, or who rolls it for a party: that is the host's. A host that does not know the skill treats it as a text;
3. a **condition** (§10.12), such as `{ can_see: true }`, the runnable form of the text above, or `{ has: iron-key }`. It needs no roll: it is passed when it holds and failed when it does not.

Forms 2 and 3 are **runnable**. For a check of form 1 the host asks the player, or the DM, whether it was passed, and goes on with the answer. It is not an error, and a world may keep all its checks as text.

Where checks are: `discovery`, `detect`, `disarm`, `save`, `lock`, and the `check` of a reaction. The result of a roll is not written in the log, only what follows from it: the effects of `then` or `fail`. A failed `discovery` or `detect` may be tried again by another search (§10.16), which takes time; for a check of a reaction, guard it with an event that happens once if it must not be tried again. How a locked passage and a trap's `disarm` are tried is in PLAY.md §6.6.

### 10.16 Generic actions of a place

*Since 0.19.* Some actions are always allowed, wherever the party is, whether or not the world says anything about them. A game offers them: that is the rules of the game, not of this format. The format names four so that a place can answer them:

| Action | The party… |
| --- | --- |
| `search` | looks carefully for what is hidden, in the place or at one thing in it |
| `listen` | listens, in the place or at one thing in it |
| `rest` | rests or camps. How long, and what it restores, is the host's (it writes `wait`) |
| `look` | takes the place in again: the host shows its text (§10.18) |

A location MAY have `on`, an object whose keys are these four. Each value is a list of **reactions** (§10.13), each with an optional `target`: the id of an object in the place, or of a passage that has the place as an end (§15.2, rule 8), which the party aims the action at: "listen at the north door", "search the altar". A reaction with a `target` answers only an action aimed at it; one without answers an action aimed at the place as a whole. `rest` has no `target`. Every reaction of the key whose `target` fits and whose `if` holds runs, in order. (What happens when the party **enters** a place is an event with `when: { do: enter, … }`, §10.14.)

**Search and the checks of what is hidden.** When the party searches, the host writes the `wait` that the search took (the game's, §10.15), then:

1. For each hidden thing the party has not found, in range, it runs its check: the `discovery` of an object or a side, the `detect` of a trap (§10.15). Passed: it writes `find` (with the `side`, for a side of a passage). A hidden thing with no check is not found by searching: it needs a `revealed_by` or an effect. A `dm-only` thing is never found. **In range** for a search of the place: the objects whose parent is the place, and what is inside them (but not in another location), and the hidden sides, from this place, of its passages. For a search with a `target`: the target itself, what is inside it, and, when it is a passage, the traps and objects whose parent is that passage and its hidden side from this place. A trap that sits on a passage is therefore found by searching that passage, and not by searching the room.
2. It runs the reactions of `on.search` that answer.
3. If nothing was found and no reaction ran (none whose `if` held), the host says that nothing was found, in its own words.

A place with nothing hidden and no `on.search` therefore needs nothing written. `listen`, `rest` and `look` run only their reactions: a `listen` that reveals the ogre behind a door is `{ target: north-door, then: [{ do: find, target: ogre }] }`. A search that failed may be tried again; each try is a new search, with its own `wait`.

### 10.17 Fixture actions

*Since 0.19.* A fixture MAY have `actions`: a list of things the players can do with it, such as "pull the lever" or "read the inscription". Each is a reaction (§10.13) with two more keys:

| Key | Value | Meaning |
| --- | --- | --- |
| `name` | string | REQUIRED. What the players see. Unique among the actions of the fixture. |
| `about` | Markdown | What it is, for people (and for a program that has to explain it). |

A host offers the actions of a fixture when the fixture is **in the party's place**, or **at a passage of it**: its `parent` is the place, or an object inside the place (not in another location), or a passage that has the place as an end; and the party can see it (it is not hidden and unfound, nor `dm-only`, nor in a creature that is not defeated; PLAY.md §9). It offers an action when its `if` holds, or has none. An action that is always allowed has no `if`. When the players choose one, the host runs it. The prose `interactions` stays, for people.

### 10.18 Text that depends on state

*Since 0.19.* A location, and a side of a passage, MAY have `variants`: a list of `{ if, text, append? }`, `if` a condition (§10.12), `text` Markdown (§4.2). They say what the players read when it depends on state: the first visit and the later ones, after the ogre is dead, with the chest opened, in the dark.

The text of a location is worked out each time the host shows it, for the party that sees it:

1. The **base** is the `text` of the first variant, in order, that has no `append` and whose `if` holds. When none does, it is the `description`.
2. Then each variant with `append: true` whose `if` holds follows, in order, after the base.

For a side, the same with the side's `description`. A variant SHOULD NOT name a hidden thing that the players may not yet have found: its text is shown as written. A variant replaces the `description` whole, read-aloud callout included, so it brings its own `> [!read]` (§4.2); the callout in a `text` is read aloud like any. `notes` do not change. Because a consumer from before 0.19 shows only the `description`, the `description` SHOULD be a text that stands alone.

```yaml
description: |
  > [!read]
  > A low crypt. Dust, and the smell of old stone.
variants:
  - if: { first_visit: crypt }
    text: |
      > [!read]
      > Your torches shiver as you step down. Something has scratched the walls from the inside.
  - if: { object: ogre, alive: false }
    append: true
    text: The ogre lies where it fell.
```

### 10.19 What an npc knows and may do

*Since 0.19.* Two attributes of an `npc` (§10.4) say what a program, or a DM who wants it said, may let the npc reveal and cause.

**`knows`** is a list of what the npc can reveal. Each entry has exactly one of `fact` (Markdown: something the npc can say, which is not an object) or `clue` (the id of a clue, usually one the npc carries, §6.3), and an optional `if` (condition): "only if friendly" is `{ object: innkeeper, attitude: [friendly, allied] }`. Without `if`, it can always be revealed. When the npc reveals a clue, the host writes `see`. A clue that is the child of the npc, and is in no entry, is something it can reveal with no condition.

**`may`** is a list of what the npc is allowed to cause, each a reaction (§10.13) with a `name` and an `about`, as a fixture action has (§10.17): "give the key" with `if` friendly and `then: [{ do: take, loot: cellar-key }]`; "turn hostile" with `then: [{ do: set-attitude, target: innkeeper, attitude: hostile }]`; "open the vault" (`unlock`); "raise the alarm" (`happen`). Each runs only when the host has the npc do it, and then as any reaction does (PLAY.md §6.6).

**The conversation itself is outside this format.** A human DM plays the npc, or a program does, such as a language model given the npc's `description`, `personality`, `goals`, `knows` and `may`. The format holds no dialogue, no tree of replies, no prompt, and does not say how a reply is chosen. It says only what the npc can reveal and what it may cause. What a model *says* is not in the log. What the conversation may change is limited:

- the npc's **own `attitude`**: the DM or the model may have the host write `set-attitude` for that npc as the conversation goes (it warms to the party, it takes offence), with no entry in `may`;
- anything else only through an entry of `may` (or a log action the host writes on its own authority, as the GM can).

A host that plays without a DM SHOULD NOT let the npc change the world in any other way.

### 10.20 Running reactions

*Since 0.19.* A **host** runs reactions: a consumer that plays a game (PLAY.md). How, exactly, is PLAY.md §6.6: what a happening is, which reactions answer, in what order they run, and how their effects become the actions of the log. A replay runs no reaction (PLAY.md §7), so a game replays the same each time.

## 11. Templates and instances

An object is **unique** by default: it exists once and can move during play.

- A **template** has `template: true` and no `parent`. It is not part of the world by itself: consumers MUST NOT show it in a location, count it, or treat it as a root.
- An **instance** has `from: <template id>`, its own `id`, its own `parent`, and the same `type` as its template. A template MUST NOT itself have `from`.
- **Resolution.** The resolved instance is the template's attributes without `template` and `id`, then the instance's own attributes, key by key: a key the instance sets replaces the template's value whole. Lists and objects are replaced, not merged.
- Children are not copied: an instance has only the children whose `parent` is the instance. A template SHOULD NOT have children.
- An encounter entry's `mob` MAY point straight at a template: each time the entry comes up, a new group of that kind appears.

Consumers MUST resolve every instance before anything else in §13. Required-attribute rules (`creatures`, `content`, `trigger`, `entries`) apply to the resolved instance.

## 12. Scenario (removed)

Up to version 0.6, a world could hold its adventure: `quest` and `node` objects, and a clue's `node` and `leads_to`. Since 0.7 they are not part of the format. The story of a world goes in a separate scenario file that refers to the world's objects by their ids; its format is not defined yet (§17). An application that reads a world of an earlier version MAY keep its quests and nodes aside for such a file.

## 13. Derived information

This section defines what consumers compute from the data. A consumer that shows any of these MUST compute them as defined here. Templates are resolved first (§11); templates themselves take no part in any of the following.

### 13.1 Indexes

- **Children** of an object: the objects whose `parent` is its id, in the order of `objects`.
- **Ancestors**: the chain of parents up to the root location. The **breadcrumb** of a location is its ancestors followed by itself.
- **Within**: object `X` is within `Y` when `Y` is `X` or one of its ancestors.
- **Location of an object**: the first location met following `parent` from the object itself; for a passage, or an object whose chain reaches a passage first, its `a` end.

### 13.2 Exits of a location

The **exits** of location `L` are the passages with `L` as one end. For each, from `L`:

- *here* is the end that is `L` (`a` or `b`), *there* the other end;
- the **side** is `side_<here>`, the other side `side_<there>`;
- it can be **crossed** from `L` when `flow` is `both` or `<here>-to-<there>`;
- its direction is the side's `direction`, or the one derived from `L`'s shape (§8.7).

A passage with `flow` set one way is still an exit at both ends; consumers SHOULD show it at the end it cannot be taken from as not crossable from there (the hole in the ceiling).

**Neighbours** (from 0.10). The **neighbours** of an unbounded location `L` with an `origin` are the unbounded locations placed under the same parent, on the same level, with a cell that shares an edge with one of `L`'s cells (§7.5). A site on one cell counts as that cell, and from 0.12 a site with a `footprint` as the cells it covers. From 0.12, the parts of groups are placed on their group's map (§7.7): the neighbours of a part, or of a place beside one, are found among everything placed on that map, in a group or not. Each neighbour is a way out of `L` with no passage: consumers that list exits SHOULD list the neighbours with them, in the direction of the edges they share, and MAY leave out a passage that only joins two neighbours as an `opening`.

### 13.3 Exits through descendants

The **exits through descendants** of `L` are the passages with exactly one end within `L` (and not `L` itself) and the other end outside it: the inn's front door is an exit of the inn even though its end is the common room.

- The **entrances** of a `passages` location `H` seen from location `L` are its exits through descendants whose outer end is within `L`: from the village square, the inn's front door and its cellar hatch on the street.
- When the party crosses from `X` to `Y`, it **leaves** the ancestors of `X` that are not ancestors of `Y`, and **enters** those of `Y` that are not ancestors of `X`. Consumers MAY announce them ("You leave the village · You enter the crypt").

### 13.4 Places reachable without passages

From an `open` location, each of its child locations is reachable directly (§7.2), and consumers MAY offer to go back up to an `open` parent from any of its children. A `passages` location is never stood in: a consumer asked to show one MAY show it as an overview of its children and its entrances, and one asked to move the party into it SHOULD put the party in its entry room (§7.2), not in the location itself.

From an unbounded location, each neighbour (§13.2) whose ground does not move `impassable` (§7.6) is reachable directly, with no passage; moving there puts the party in the neighbour itself, or in its entry room when it holds places of its own (§7.2).

A consumer asked to move the party to a group (§7.7, from 0.12) SHOULD put it in a part of the group that is a neighbour of where the party is; failing one, in the part nearest to it on the map; failing that (the party is on no map), in the group's `entry`, or its first part.

Moving to a location `Y` that is not within the same `passages` location as where the party is, and that a passage joins to it from there, SHOULD take that passage, and put the party at its end within `Y`; when several passages do, consumers SHOULD ask which.

### 13.5 Clue targets

The **clues pointing to** object `X` are the clues whose `targets` include `X`. Consumers SHOULD show, on a location, the clues pointing to it or to its children.

### 13.6 Assembled levels

The **levels** of a location `P` are, when `P` declares `levels`, one per entry from the bottom up, each holding the child locations whose `level` is its key; otherwise a single level holding all its child locations that have an `origin` (§8.6). Each level is placed on `P`'s grid, with `P`'s own shape at `(0, 0)` if it has one.

Consumers MAY draw a level as one plan, with walls between its rooms and the passages that join two of its rooms drawn as doors in the shared wall (§8.7). When there are several, consumers SHOULD draw one level at a time and MAY draw the others faded; going through a passage to a room of another level shows that level.

### 13.7 Scenario graph

Removed in 0.7 (§12).

### 13.8 Scenes of a location

Removed in 0.7 (§12).

### 13.9 Display names

When an object has no `name`, consumers SHOULD show a stand-in rather than its id:

- a passage: its nature and its two ends' names ("door Common room ↔ Cellar");
- a clue: the start of its `content`;
- a document: its `form`, or the start of its `text`;
- a part of a group (from 0.12, §7.7): its group's name. Where it has to be told apart from the other parts, as in a list of neighbours or search results, consumers SHOULD add where it lies in the group ("The Greywood · north-east");
- any other object: its type, in the consumer's language.

### 13.10 Cost of ground and units

Measuring a route moved to play in 0.17 (PLAY.md §8.1): who travels, and when, is not the world's. What the world gives it stays here.

- **How a cell moves** is its `terrain` kind (§8.8), else its location's `ground` (a part's is its group's, §7.7), else `open`; kinds are the built-in ones and the world's own (§7.6). A road (`_`) changes nothing.
- **Cost of a step**, in cells, by the cell entered: `open` 1; `difficult` and `wade` the traveller's **slow factor**, a number of 1 or more (its rules are the game system's, §7.6); `swim` 1 for a traveller who can swim and not possible for one who cannot; `impassable` not possible.
- **Units.** `ft`, `mi`, `m` and `km` convert into one another (1 mi = 5280 ft, 1 ft = 0.3048 m, 1 km = 1000 m). The distances of light (§10.11) and the pace of a traveller (PLAY.md §6.2) are converted with them to the unit of the grid (§4.8); any other unit is known only when it is the grid's own.

### 13.11 Encounters on a journey

Moved to play in 0.17: PLAY.md §8.2. The tables say how often and how likely a journey brings them up (`travel`, §10.8); rolling them along a route, the leftover and the entries used up belong to a game. The entries that have happened in a `sequence` table are `used` (§10.8).

### 13.12 Light on a plan

Moved to play in 0.17: PLAY.md §8.4. The levels of light of places (`light`, §7.8) and the sources (§10.11) are the world's; working out how lit each cell of a plan is, with the doors open now, the sources burning now and the lights a party carries, is play's.

## 14. Serialization

The model has two forms. Both are UTF-8 text.

| Form | Used for | Written by | Schema |
| --- | --- | --- | --- |
| Folder of YAML files | Authoring, Git history | People, or an editor | [`schema/file.schema.json`](schema/file.schema.json), one file at a time |
| `.owf` file (JSON) | Exchange: what applications import | A converter, or an editor. Not edited by hand. | [`schema/world.schema.json`](schema/world.schema.json) |

Both forms carry the same information. Converting one into the other and back MUST give the same set of objects with the same attributes.

### 14.1 The .owf exchange file

- One JSON document (RFC 8259) as described in §5.
- `objects` is one flat list. Every object that has a parent carries its `parent` id; there is no nesting and no `contents` key.
- Every object MUST validate against `world.schema.json`, which allows no attribute that this specification does not define.
- The order of `objects` carries no meaning for the model, except where this specification uses it to choose among several (the table with `travel` that counts, §10.8), but consumers SHOULD use it as the display order of siblings, and producers SHOULD keep the authored order.
- The file name MUST end in `.owf`. Its content is JSON; servers SHOULD send it as `application/json`.

### 14.2 YAML folder

- The folder holds YAML 1.2 files with the extension `.yaml`, in the folder itself or any subfolder. Files with other extensions are ignored.
- A file named `world.yaml` at the root of the folder holds `format`, `version` and `world`, as in the `.owf` file, without `objects`. There is exactly one.
- Every other file holds **one** YAML document, which is **one** object.
- An object MAY list, in a `contents` key, objects whose parent it is. A nested object takes its parent from the object it is nested in and MUST NOT have a `parent` key. Nesting is allowed at any depth.
- What may be nested is what §6.3 allows as a child: contained objects in locations, passages, NPCs, fixtures, loot and events; clues in documents. Locations, passages and templates are never nested.
- Any object MAY instead have its own file with a `parent` key.
- Folder and file names carry no meaning: the hierarchy comes from `parent` and `contents` alone.
- A file MAY start with `# yaml-language-server: $schema=<path to file.schema.json>`, so editors validate it.
- YAML anchors, aliases and tags other than the core schema's SHOULD NOT be used.

**Recommended layout.** One file per location, passage, NPC and template, named after its id. Other objects nested in their parent's `contents`. Subfolders by kind (`locations/`, `passages/`, `npcs/`, `templates/`) or by area.

### 14.3 From a folder to an .owf file

1. Read `world.yaml`; copy `format`, `version` and `world`.
2. Read every other `.yaml` file, in the code-point order of their paths relative to the folder.
3. For each file, **lift** its object: remove `contents` and `$schema`, add `parent` when the object was nested, append it to `objects`, then lift each object of its `contents` in order, with the current object as parent.
4. Validate the result against `world.schema.json` and the rules of §15.

### 14.4 From an .owf file to a folder

An editor that saves a folder chooses a layout. The layout carries no meaning, so any layout that lifts back (§14.3) to the same objects is correct. The RECOMMENDED way:

1. Write `world.yaml`.
2. Give a file of its own to each location, passage, NPC and template, and to any object whose parent is absent or would not otherwise be in a file.
3. Nest every other object in the `contents` of its parent, removing its `parent` key, keeping the order of `objects`.
4. Keep the existing file of an object when the folder already has one, so that a save changes as few files as possible and Git history stays useful.

When an editor writes YAML:
- It SHOULD write keys in the order of the tables of this specification: `id`, `type`, `name`, `parent`, then the type's own attributes, then the other shared attributes, then `contents`.
- It MUST write `shape` as a literal block scalar (`|`, with an indentation indicator when the first row starts with a space) so that rows and trailing characters survive.
- It MUST quote values that YAML would otherwise read as another type, such as `version: "0.5"`, `"srd-5.1:wolf"`, `"yes"`, `"no"`, `"on"`, `"off"`, numbers in strings, and values starting with `>`, `|`, `*`, `&`, `!`, `%`, `@`, `` ` ``.

## 15. Validation

### 15.1 Schema

The JSON Schemas check the shape of each object: required keys, value types, enumerations, patterns, and no unknown keys. `world.schema.json` checks an `.owf` file; `file.schema.json` checks one YAML file (either `world.yaml` or one object with its `contents`). They use JSON Schema 2020-12.

### 15.2 Errors

These rules need the whole world. A document that breaks one is not conforming.

1. Ids are unique.
2. Every referenced id exists: `parent`, `a`, `b`, `from`, `entry` (from 0.9), `targets`, `key`, encounter entry `mob`, `revealed_by` (unless `other-side`), every id of the `legend` values.
3. Exactly one non-template location has no parent (the root). Every other non-template object without a parent is a passage, or, in a game's copy (from 0.17, §5.3), an `npc` or a `mob`, or (from 0.19) a `loot`.
4. Parents follow §6.3, and no `parent` chain loops.
5. Passage ends are locations, and `a` ≠ `b`. A passage has no parent. `revealed_by`, when not `other-side`, is an event.
6. `from` points to a template of the same type. Templates have no `parent` and no `from`.
7. Every character in a `shape` is `.`, `#`, `_` (from 0.5), a space, or a key of `legend` or `terrain`; `>` appears only as the first character of a row; no tab. Every `legend` and `terrain` key is one character other than `.`, `#`, `>`, space and (from 0.5) `_`, is drawn in `shape`, and is not a key of both. No two `legend` keys map to the same id when both values are plain ids, and an id is named at most once within one list. From 0.16, an id MAY be named by several keys when at least one of the values is a list, and a list in `legend` has at least two ids, all different; before, no value is a list. `legend` and `terrain` appear only with `shape`, and `origin` only with `shape` or `site` (§7.4). From 0.12, a `footprint` only with `site` and `origin` and without `shape`, holding only `.`, spaces and `>` marks, its cells in one piece and its shifted rows on odd rows of the map (§7.4).
8. Every `legend` id, and from 0.16 each id of a list, is a passage with this location as one end, or a non-location object whose `parent` chain reaches this location.
9. A side has a `direction` when §9.3 requires one. A compass `direction` that can also be derived from a shape equals it.
10. A location with `origin` has a parent and, unless it is a site with no shape (§7.4), the same `grid` and `orientation` as that parent. Placed siblings on one level do not overlap (§8.6). From 0.12, through groups, "parent" is the map and "siblings" everything placed on it (§7.7).
11. An `encounter-table` in `roll` mode has a `die`, and a `range` on every entry.
12. In a hex shape, shifted and plain rows alternate and are marked accordingly. A placed hex shape puts its shifted rows on odd rows of its parent's grid. The shapes placed under one parent, and the parent's own shape, use one kind of grid.
13. No object has the type `quest` or `node`, and no clue has `node` or `leads_to` (from 0.7).
14. Levels (from 0.8, §8.6): `levels` keys are unique; a location has `levels` when two of its placed children are joined by a passage going `up` or `down`; when it has `levels`, each of its placed children has a `level` that is one of its keys, and no child of a location without `levels` has a `level`; a passage going `up` does not lead to a lower level, and one going `down` not to a higher one.
15. A location that no passage reaches (at it or within it) when its parent has `access: passages` (from 0.8; a warning before, §15.3). From 0.10, a location is also reached when it is a neighbour of one that is (§13.2), and so on from neighbour to neighbour.
16. `entry` names a location that is a descendant of this one and not a template (from 0.9).
17. Every `ground` and `terrain` value is a built-in kind or a key of `world.kinds`, and every kind the world declares that is not built-in has `moves` (from 0.11, §7.6).
18. A group (from 0.12, §7.7) has a parent, no `shape`, no `origin` and no `site`, and at least one part; a part is a location with an `origin`.
19. A location with a `surface` (from 0.14, §8.10) is not a group and does not have both a `shape` and an `origin`. What is drawn on its map is in hexes, every cell of it exists on that surface, and no cell of the surface is drawn twice. The `orientation` of a sphere is `n`.
20. The `travel` of an encounter table (from 0.15, §10.8) has `chance` as `"<n> in <m>"` with integers 1 ≤ n ≤ m. (The schema checks the form, and `hours` above 0; it cannot compare n with m.)
21. The `light` of a fixture or loot (from 0.15, §10.11) has, once the usual reaches of its `source` are applied, a `dim` at least its `bright`. (The schema checks that a `source`, a `bright` or a `dim` is there, and the types; it cannot compare the two reaches or know the usual ones.)
22. `day` (from 0.17, §5.2): `dawn` is before `dusk`, once the defaults are applied. (The schema checks the form `"HH:MM"`, hours 00 to 23 and minutes 00 to 59.)
23. `game` (from 0.17, §5.3) is on the world, not on a location, and a world as prepared (without `game`) has no `npc`, `mob` or `loot` without a `parent`. In a game's copy, `game.of.sha256` is 64 lowercase hexadecimal digits.
24. The attributes added in 0.17 (`taken`, `alive`, `captured`, `happened`, `used`, `day`, `game`, and `attitude` on a mob, or `wary` or `allied` as a value) are not used in a world that declares an earlier version. The `used` of an encounter table (§10.8) is only in `sequence` mode, has no index repeated and none at or above the number of its entries once `from` is resolved (§11).
25. `conscious` (from 0.18) is not used in a world that declares an earlier version.
26. The structure of §10.12 to §10.19 and the object form of `light` (§7.8) (from 0.19: `when`, `if`, `check`, `then` and `fail` on an event or a trap, `on`, `variants`, `actions`, `knows`, `may`, and a check that is a condition) is not used in a world that declares an earlier version.
27. Every id in a condition, an effect, a trigger, a `target` of a reaction and a `clue` of `knows` exists, and is of a type the key needs (from 0.19, once `from` is resolved): `passage` a passage; `source` a fixture or a loot with a `light`; `loot` and `has` a loot; `trap` a trap; `event` an event; `document` a document; `table` an encounter table; `place`, `first_visit`, `at` and `to` a location that is not a template; `clue` a clue; the `target` of `kill`, `revive`, `knock-out`, `wake`, `capture`, `release` and `set-attitude` a mob or an npc, that of `find` a hidden object, a trap or a passage, and that of `see` a clue or a location; the `object` of `remove` a mob, an npc or a loot, that of `place` a contained object, and the `parent` of `place` as PLAY.md §6.4 asks. In a trigger, each key belongs to the action named by `do`.
28. Each attribute of an `object` condition exists on the type of that object, with a value of its kind (§10.12, from 0.19); `happened` names an event with `repeat: once`, and `lit` an object with a `light`.
29. A `fail` is next to a `check`, and the `fail` of a trap next to a `save` (from 0.19). The `target` of a reaction in `on` (§10.16) is an object whose `parent` chain reaches the location, or a passage with the location as an end, and is not under `rest`. The `name` of an action of a fixture or of an npc's `may` is unique within that object. (The schema checks that `fail` has a `check` in an event or an action, that `on` is on a location, that a trigger's keys belong to its `do`, and that each effect has the fields of its `do`. It cannot see a trap's `save`.)

### 15.3 Warnings

A document with warnings is conforming. Linters SHOULD report them; editors SHOULD show them where the author works.

1. A location that no passage reaches (at it or within it) when its parent has `access: passages`, in a world of a version before 0.8. From 0.8 it is an error (§15.2, rule 15).
2. *(Removed in 0.7.)*
3. A creature, NPC or item name the consumer's catalog cannot resolve (checked by consumers).
4. A location with a `shape` that leaves one of its passages out of `legend`.
5. *(Removed in 0.7.)*
6. *(Removed in 0.7.)*
7. A passage of nature `opening` with a `closure` other than `open`, a `lock` or a `key` (§9.4).
8. A location with no `name` that is not a part of a named group (from 0.12, §7.7): it can only be shown as "Location".
9. Two or more encounter tables with `travel` (from 0.15, after §11) in one place, that is, with the same `parent` (§10.8). The first counts (§13.11).
10. Two passages named by one `legend` list (from 0.16, §8.7) on the same side of the same cell. Consumers draw both.
11. An effect that can never apply (from 0.19, §10.13): `lock` or `close` of a passage of nature `opening` (§9.4), `light` or `put-out` of a light source that is `fixed` (§10.11). Its branch would never be written (PLAY.md §6.6).

### 15.4 Reference tools

All MIT, on npm:

- [openworld-validator](https://github.com/openworld-format/validator): `npx openworld-validator <world.owf | yaml folder> [--out world.owf]` checks a world against both schemas and every rule above, and from a YAML folder can write its `.owf` file (§14). It is also a library (`validate(world)`), for editors and build steps.
- [openworld-core](https://github.com/openworld-format/core): reads a world as the spec means it: templates (§11), inherited attributes, where each passage leads and in which direction (§8.7), and floor plans (`openworld-core/shape`, §8); and plays a log on a world (`openworld-core/play`, PLAY.md). The validator, viewer and editor share it, so they read a world the same way.
- [openworld-viewer](https://github.com/openworld-format/viewer) and [openworld-editor](https://github.com/openworld-format/editor): show and edit `.owf` files.

## 16. Versioning and extension

### 16.1 Versions

`version` is `<major>.<minor>`. This document is version **0.18**. Play, which has its own version, is in [PLAY.md](PLAY.md). The changes from one version to the next are listed in [`CHANGELOG.md`](CHANGELOG.md).

- A **minor** version only adds: new optional attributes, new values for open-ended strings, new object types, new warnings. A document valid in `x.y` is valid in `x.(y+1)`. Before 1.0 this is not guaranteed: a `0.y` version MAY change or remove anything, and says so in the changelog.
- A **major** version MAY change or remove anything.
- While the major version is 0, the format is a draft and any version MAY change anything.

Consumers:
- MUST read a document whose version they implement;
- SHOULD read a document with the same major version and a higher minor version, ignoring the attributes and object types they don't know (an object of an unknown type is skipped along with its descendants);
- MAY refuse a document with a different major version, and SHOULD say why.

Producers MUST write the version whose rules the document follows, and MUST NOT write attributes from a later version under an earlier version number.

### 16.2 Extensions

Anything the core does not define goes in `ext`, under a namespace:

```yaml
- id: rolling-boulder
  type: trap
  trigger: the central flagstone
  save: { skill: Dexterity, dc: 15 }
  ext:
    dnd5e: { damage: "4d10 bludgeoning" }
    my-tool: { colour: "#a33" }
```

- Readers MUST ignore namespaces they don't know. Producers MUST keep, unchanged, the namespaces they read and don't know.
- `dnd5e` is reserved for Dungeons & Dragons 5th edition data under the 2014 rules, and `dnd5e-2024` for data under the 2024 rules. A world whose `system` is `dnd5e-2024` SHOULD put its game data under `ext.dnd5e-2024`. A namespace for a game system SHOULD match the world's `system`. A namespace for one tool SHOULD be the tool's name.
- *Informative.* The keys inside `ext.<system>` are not defined by this format. Whoever writes them documents them: a converter documents the `ext.dnd5e` keys it writes in its own guide, and a host that reads them follows that guide.
- An extension MUST NOT change the meaning of core attributes; a reader that ignores it MUST still read the world correctly.
- An extension that proves useful to several tools is a candidate for the core in a later minor version.

## 17. Open questions

- Catalog hints: which catalog prefixes to standardise (`srd-5.1`, `aidedd`…).
- The scenario file (§12): quests, scenes and the clues that lead from one to another, kept apart from the world and joined to it by ids.

---

## Appendix A. Play state (moved to PLAY.md)

*Informative.* Up to 0.16 this appendix listed keys (`<id>:found`, `<id>:done`, `<passage>:open`, `<id>:lit`, `<table>:seq:<i>`, `leftover`, `night`, a list of visited places) that applications could use to keep what happened at the table. From 0.17 play has its own document, [PLAY.md](PLAY.md): what a world says is now in the world itself (§5.3), what a party knows and did is a **log** of actions, and the old keys are converted into one (PLAY.md §10). Nothing here is required of a world document.

## Appendix B. Hex grid reference

Pointy-top hexes, one unit wide between flat sides. Row `y` is shifted or plain as defined in §8.4.

**Neighbours** of cell `(x, y)`, as `(dx, dy)`:

| Side | Plain row | Shifted row |
| --- | --- | --- |
| `up-right` | (0, −1) | (+1, −1) |
| `right` | (+1, 0) | (+1, 0) |
| `down-right` | (0, +1) | (+1, +1) |
| `down-left` | (−1, +1) | (0, +1) |
| `left` | (−1, 0) | (−1, 0) |
| `up-left` | (−1, −1) | (0, −1) |

**Geometry**, in units of the flat-to-flat width, `y` downwards. With `R = 1/√3` (centre to corner) and row height `h = √3/2`:

- centre of `(x, y)`: `(x + 0.5 + s/2, y·h + R)`, where `s` is 1 on a shifted row and 0 on a plain row;
- corners, from the top, clockwise: `(cx, cy−R)`, `(cx+½, cy−R/2)`, `(cx+½, cy+R/2)`, `(cx, cy+R)`, `(cx−½, cy+R/2)`, `(cx−½, cy−R/2)`;
- the side `up-right` joins corners 0 and 1, `right` 1–2, `down-right` 2–3, `down-left` 3–4, `left` 4–5, `up-left` 5–0.

For square grids, cell `(x, y)` has corners `(x, y)`, `(x+1, y)`, `(x+1, y+1)`, `(x, y+1)`; `up` joins corners 0–1, `right` 1–2, `down` 2–3, `left` 3–0.

A placed shape uses the same formulas with `(x + origin.x, y + origin.y)`. On a hex level the parity of the parent's grid decides which rows are shifted (§8.6).

## Appendix C. A complete example

*Informative.* A village, an inn with a trapdoor to its cellar, and a wolf pack template. As a YAML folder:

```yaml
# world.yaml
format: openworld
version: "0.18"
world:
  title: The Misty Vale
  system: dnd5e
  grid: { size: 5, unit: ft }
```

```yaml
# locations/village.yaml
id: village
type: location
name: Mistholm
description: A dozen houses huddled around a chapel.
```

```yaml
# locations/inn.yaml
id: inn
type: location
name: The Hanged Man Inn
parent: village
access: passages
```

```yaml
# locations/common-room.yaml
id: common-room
type: location
name: Common room
parent: inn
origin: { x: 0, y: 0 }
shape: |
  ..P..
  .....
  ...t.
legend:
  P: inn-door
  t: cellar-trapdoor
description: |
  > [!read]
  > A fire crackles in the hearth.
contents:
  - id: chapel-rumour
    type: clue
    content: A drunkard swears he saw light under the chapel.
    targets: [cellar]
    discovery: { skill: Insight, dc: 12 }
```

```yaml
# locations/cellar.yaml
id: cellar
type: location
name: Cellar
parent: inn
```

```yaml
# passages/porte-inn.yaml
id: inn-door
type: passage
nature: door
a: village
b: common-room
side_a: { direction: s, label: the low door under the sign }
# side_b.direction is derived: P is on the top edge, and up is north
```

```yaml
# passages/cellar-trapdoor.yaml
id: cellar-trapdoor
type: passage
nature: trapdoor
closure: closed
a: common-room
b: cellar
side_a:
  direction: down
  visibility: hidden
  discovery: { skill: Perception, dc: 15 }
side_b: { direction: up }
```

```yaml
# templates/wolf-pack.yaml
id: wolf-pack
type: mob
template: true
name: Wolf pack
creatures:
  - { name: Wolf, count: 4, catalog: "srd-5.1:wolf" }
```

Lifted into the exchange file (§14.3), the clue becomes:

```json
{ "id": "chapel-rumour", "type": "clue", "parent": "common-room",
  "content": "A drunkard swears he saw light under the chapel.",
  "targets": ["cellar"],
  "discovery": { "skill": "Insight", "dc": 12 } }
```

A full example world, *Brackenford*, written for this format, is in [`examples/brackenford/`](examples/brackenford/), with its exchange file [`brackenford.owf`](examples/brackenford.owf). A second one, adapted from *Morgansfort: The Western Lands Campaign*, is in [`examples/morgansfort/`](examples/morgansfort/). A small one, *The Ogre's Crypt*, in [`examples/crypt/`](examples/crypt/) with its exchange file [`crypt.owf`](examples/crypt.owf), shows the structure of §10.12 to §10.19: a trigger on entering, a door that a lever unlocks, text that depends on state, an npc with `knows` and `may`, and a place that answers `rest`, `listen` and `search`.

## Appendix D. Glossary

| Term | Meaning |
| --- | --- |
| **Ancestor** | Any object up the `parent` chain |
| **Boundary** | The edge between two unbounded neighbours: crossed anywhere, drawn as a thin line (§8.3) |
| **Condition** | A test on the state of the world and of the party, written as an object with one key (§10.12) |
| **Contained object** | A mob, loot, clue, npc, trap, fixture, event, encounter table, service or document |
| **Cylinder**, **sphere** | Hex maps that join up with themselves (§8.10) |
| **Defeated** | A mob or npc that is dead, unconscious or captured; what a mob carries is then reachable (§10.1) |
| **Document** | Something handed to the players, which they keep; the clues it holds are learned by reading it (§10.10) |
| **Door** | A passage drawn on a cell with an outer edge, other than stairs and the like going up or down (§8.7) |
| **Effect** | One thing that happens: a play action without its party, `show` or `roll` (§10.13) |
| **Light** | How lit a place is (`bright`, `dim`, `dark`, `daylight`, or by day and by night, §7.8), or what a source gives (§10.11, §13.12) |
| **Light source** | A fixture or loot with a `light`: a lamp, a brazier, a fireplace (§10.11) |
| **Leftover** | What remains of the progress towards the next roll when a journey ends; kept per party in play (PLAY.md §8.2) |
| **Entry room** | Where a party going to a `passages` location without a passage is put: its `entry`, or the room chosen as §7.2 says |
| **Exit** | A passage seen from one of its ends (§13.2) |
| **Footprint** | The cells a site covers on its parent's map, when it covers more than one (§7.4) |
| **Ground** | The kind of ground of a location's whole area (`forest`, `hills`…): how it is drawn and how the party moves there (§7.6) |
| **Kind of ground** | A name for ground, built in (`forest`, `deep-water`…) or declared by the world, with how it moves, its colour and notes for the DM (§7.6) |
| **Moves** | How a kind of ground is crossed: `open`, `difficult`, `wade`, `swim` or `impassable` (§7.6) |
| **Group** | A location made of parts drawn on its parent's map, never stood in; its unnamed parts are shown by its name (§7.7) |
| **Instance** | An object made from a template with `from` (§11) |
| **Level** | The rooms placed with `origin` under one parent, or those of them on one of the parent's `levels` (§8.6) |
| **Neighbour** | An unbounded location sharing an edge with another on one grid and level (§13.2) |
| **Map** | The grid a location with an `origin` is placed on: its parent's, or through groups that of the nearest ancestor that is not a group (§8.6) |
| **Outer edge** | A side of a cell whose neighbour is not part of the location (§8.3) |
| **Part** | A location placed in a group; it needs no name (§7.7) |
| **Game's copy** | A world, in the same format, made for one game, that says how things are now (§5.3) |
| **Log** | The ordered actions of a game; the truth, from which a game's copy and the parties derive (PLAY.md) |
| **Party** | Characters who act together, with a place, a clock and what they know (PLAY.md §4) |
| **Play** | What happens in a game: its characters, parties and log (PLAY.md) |
| **Reaction** | `if`, `check`, `then` and `fail`: what happens, under what condition, with what check (§10.13) |
| **World as prepared** | A world as its author published it, before anyone plays; a game never changes it (§5.3) |
| **Root** | The one location without a parent |
| **Shape** | A location's text floor plan (§8) |
| **Side** | A passage as seen from one end (§9.2) |
| **Site** | What kind of place a location is (`village`, `cave`…), for an icon on maps (§7.4) |
| **Template** | An object made to be reused, with `template: true` (§11) |
| **Trigger** | The `when` of an event or a trap: what makes it happen (§10.14) |
| **Unbounded** | A location with `bounded: false`, left freely into its neighbours (§7.5) |
| **Variant** | Text for a place or a side that is shown instead of its `description` when a condition holds (§10.18) |
