# OpenWorld Format — specification

Version 0.16 (draft) · [changes](CHANGELOG.md) · [openworld.observer](https://openworld.observer) · machine-readable schemas in [`schema/`](schema/) · reference validator [openworld-validator](https://github.com/openworld-format/validator) · reference reading and geometry in [openworld-core](https://github.com/openworld-format/core) · reference viewer [openworld-viewer](https://github.com/openworld-format/viewer)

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
- [Appendix A. Play state conventions](#appendix-a-play-state-conventions-informative)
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
- let the DM record play state (visited rooms, found secrets, defeated creatures) against stable ids.

### 1.3 Design goals

1. **Stable ids.** Every object has an `id`, unique in the world, that never changes, even when the object is renamed. Every reference is an id.
2. **One parent.** Every object has exactly one parent, except passages (which sit between two locations), templates and the root location. Containment is the `parent` field of the child, never a list on the container.
3. **Relations become objects only when they must.** A relation gets its own object when it links things many-to-many or carries attributes that belong to neither end. Passages qualify; containment does not.
4. **Object or field.** Something is an object when it has identity (it is referenced or reused), state in play, or can move. Otherwise it is a field.
5. **Names, not rules.** Creatures and items are referenced by name, with an optional catalog hint. The format never contains stat blocks or item rules, so a world carries no copyrighted game content.
6. **System-agnostic core.** Game-system details go in a namespaced `ext` block (`ext.dnd5e`).
7. **Authored content only.** The format describes the world as prepared. What happens at the table (play state) belongs to the consuming application.
8. **Derive, don't repeat.** Anything that can be computed from the data (exits of a location, the direction of a door drawn on a plan) is not written, or is written only to state what cannot be derived.

### 1.4 Out of scope

- Map images, tiles and vector drawings. A text floor plan (§8) is the only geometry.
- Play state: visited, crossed, found, defeated, looted, current hit points, time. Appendix A suggests conventions.
- Stat blocks, spells and item rules, which are referenced by name only (§4.6).
- Files of any kind: images, scans, PDFs. A handout the players receive is a **document** (§10.10), which MAY carry its text; any file that goes with it is kept by the consuming application and linked to the document's id. Text meant to be read aloud is Markdown with a read-aloud callout (§4.2).

### 1.5 Notation

The key words MUST, MUST NOT, REQUIRED, SHOULD, SHOULD NOT, RECOMMENDED and MAY are used as in RFC 2119 and RFC 8174 when they appear in capitals.

Sections and appendices are normative unless marked *informative*. Examples are informative. Keys are English. Values are in the author's language.

## 2. Conformance

This specification defines requirements for four kinds of things.

| Class | What it is | Must |
| --- | --- | --- |
| **World document** | An `.owf` exchange file, or a YAML folder | Pass the JSON Schemas (§14) and every error rule of §15.2. |
| **Producer** (encoder) | Anything that writes a world: an editor, a converter, an import from another tool | Write only conforming world documents. Never write play state into the document. Keep ids stable across saves (§4.1). Keep unknown `ext` namespaces it read (§16.2). |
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
- or a non-empty string when the structure does not fit. Example: `"automatic if the party carries a light"`.

### 4.4 Visibility

| Value | Meaning |
| --- | --- |
| `visible` | Default. The players can see it when they are there. |
| `hidden` | The players can discover it, usually through `discovery`. |
| `dm-only` | Never shown to the players: background, a secret that cannot be discovered as such. |

Visibility is the authored starting point. Being found is play state.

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
  "version": "0.16",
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
| `parent` | id | The one object it sits in (§6.3) |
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
| `npc` | a location or a passage |
| `mob`, `trap`, `fixture`, `event`, `encounter-table`, `service` | a location, a passage, an npc, a fixture, a loot or an event |
| `loot`, `document` | the same, or a mob |
| `clue` | the same, or a mob or a document |
| any template | absent |

Rules:

- A world has **exactly one root location**: one non-template location without `parent`.
- Following `parent` from any object MUST end at the root location, without a cycle. Passages and templates have no parent and are exempt.
- **Inside means child.** A clue in a chest is a child of the chest (a fixture or a loot), not a field of it. A guard at a door is a child of the passage.
- An object whose parent is an **event** appears when the event happens: the creatures it summons, the item it leaves behind.
- An object whose parent is an **npc** is something the NPC carries or knows: a key in their pocket, a rumour they tell.
- An object whose parent is a **mob** is something the band carries or knows: the coins in their purses, a letter on their leader, the name of whoever hired them. It is reachable only once the mob is defeated (`<mob>:done`, Appendix A). Only loot, documents and clues sit in a mob.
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
| `light` | `bright`, `dim`, `dark`, `daylight` | How lit the place is (§7.8). Inherited in its own way (§7.8). Since 0.15. |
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
| `daylight` | Lit by the sun: bright by day and dark by night. Which of the two is the consumer's (it knows the time of day). |

- A location without `light` has that of the **nearest location above it that says one** (its group included, §7.7), else its light is **unstated**: the world says nothing about it, and consumers show the place as they always did.
- What the party brings (the light they carry, darkvision, whether it is day or night) belongs to the consumer, as the pace of a traveller does (§13.10). So do the rules of the game system on what one can see in each kind of light.
- Lamps, candles, fireplaces and the like are objects, not values of `light` (§10.11). How a source adds to the light of a place on a plan is told in §13.12.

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
- A **door** (§9.4) is drawn as a door, **closed** or **opened**. It starts as its `closure` says (§9.1); the DM MAY open or close it during play (Appendix A).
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
| `closure` | `open`, `closed`, `locked`, `barred` | Its state at the start. Default: `closed` for a door (§9.4) in a world of version 0.4 or later, `open` otherwise |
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
- **Doors**: `door`, `gate` and `trapdoor` are the natures that open and close. Without a `closure`, a door starts `closed` in a world of version 0.4 or later (§9.1). Consumers SHOULD let the DM open and close a door during play (§8.9, Appendix A).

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

A **creature entry** is:

| Key | Value | Meaning |
| --- | --- | --- |
| `name` | string | REQUIRED. As found in the catalog. |
| `count` | integer ≥ 1 | Default 1 |
| `catalog` | catalog hint | §4.6 |
| `ext` | extensions | e.g. `ext.dnd5e.hp` to override the stat block |

Statistics come from the stat block the consumer resolves. Current hit points are play state.

A mob MAY hold the loot, documents and clues it carries, as its children (§6.3). The players get them once the mob is defeated.

### 10.2 loot

| Attribute | Value | Meaning |
| --- | --- | --- |
| `items` | list of item entries | One entry for a single item, several for a hoard |
| `coins` | `{ pp?, gp?, ep?, sp?, cp? }`, integers ≥ 0 | Platinum, gold, electrum, silver, copper |
| `container` | string | Chest, corpse, under the floorboards |
| `light` | light source (§10.11) | It gives light: a lantern, a torch. Since 0.15. |

An **item entry** is:

| Key | Value | Meaning |
| --- | --- | --- |
| `name` | string | REQUIRED |
| `quantity` | integer ≥ 1 | Default 1 |
| `catalog` | catalog hint | §4.6 |
| `rarity` | `common`, `uncommon`, `rare`, `very-rare`, `legendary`, `artifact` | |
| `value` | string | Free text: "50 gp" |
| `notes` | Markdown | For the DM |
| `ext` | extensions | |

A container that matters in itself (it is locked, trapped, holds a clue) is a fixture or a loot with children.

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
| `attitude` | `friendly`, `neutral` (default), `hostile` | Starting attitude toward the players |

An NPC is one unique, named individual. An unnamed guard, or several identical guards, is a mob.

### 10.5 trap

| Attribute | Value | Meaning |
| --- | --- | --- |
| `trigger` | string | What sets it off |
| `detect` | check | How to spot it |
| `disarm` | check | How to disable it |
| `save` | check | How to resist it |
| `effect` | Markdown | What happens |
| `armed` | boolean, default `true` | Its state at the start |
| `resets` | boolean, default `false` | Re-arms after triggering |

Damage dice and types go in `ext` (e.g. `ext.dnd5e.damage: "4d10 bludgeoning"`).

### 10.6 fixture

| Attribute | Value | Meaning |
| --- | --- | --- |
| `interactions` | Markdown | What happens when it is used |
| `light` | light source (§10.11) | It gives light: a brazier, a fireplace, a lamp on a wall. Since 0.15. |

Fixtures are often the parent of clues, traps and loot.

### 10.7 event

| Attribute | Value | Meaning |
| --- | --- | --- |
| `trigger` | string | Time, action or condition. REQUIRED unless `from` is set. |
| `effect` | Markdown | What happens |
| `repeat` | `once` (default), `each` | Whether it can happen again |

The children of an event appear when it happens.

### 10.8 encounter-table

| Attribute | Value | Meaning |
| --- | --- | --- |
| `mode` | `roll` (default), `sequence` | `roll`: roll the die. `sequence`: the entries happen in order, one each time, with no die. |
| `die` | `d<N>`, e.g. `d12` | REQUIRED when `mode` is `roll` |
| `when` | string | When to roll, or when the next entry happens, in words: "when the party camps". What `travel` can say, it says. |
| `travel` | `{ hours, chance? }` | From 0.15. How often and how likely a journey brings the table up: see below and §13.11. |
| `entries` | list of entries, at least one | REQUIRED unless `from` is set |

`travel` (from 0.15) lets tools roll on the table while the party travels. How often and how likely belong to the world; the pace belongs to the traveller and is not written here.

- `hours`: REQUIRED in `travel`; a number above 0. One roll per that many hours of travel.
- `chance`: OPTIONAL; a string `"<n> in <m>"` of two integers with 1 ≤ n ≤ m, e.g. `"1 in 6"`. Each roll brings an encounter with that chance; without `chance` it always does. When it does, the table is rolled on, or, in `sequence` mode, the next entry happens.
- `travel` works in both modes, and, like any attribute, comes through `from` (§11). A table without `travel` is never rolled on by travelling; its `when`, if any, is for the DM.
- A place SHOULD have at most one table with `travel` (§15.3, warning 9). If it has several, the first, in the order the world gives them, counts. A consumer MAY limit the number of rolls it makes in one journey (§13.11).

An **entry** is `{ range?, text?, mob? }`:

- `range`: an integer ≥ 1, or a string `"<from>-<to>"`. REQUIRED on every entry when `mode` is `roll`. The ranges of a roll table SHOULD cover the die without overlapping.
- `text`: Markdown, what happens.
- `mob`: the id of a mob, usually a template, that the entry brings.

An entry SHOULD have `text`, `mob` or both. In `sequence` mode the list order is the order of the happenings.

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
- When the players receive a document, they have seen every clue it holds. Consumers that record play state SHOULD then count those clues as found (Appendix A).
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
| `lit` | boolean, default `true` | Whether it burns at the start |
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
- `lit` and `fixed` are the world's start. Whether it burns now is state of play, like an open door (Appendix A): it burns when `<id>:lit` says so, else as its `lit` says (default `true`). A consumer SHOULD let the DM light and put out a source that is not `fixed`; for a `fixed` source `<id>:lit` is ignored and only `lit` counts.
- A `light` object is inherited through `from` like any attribute (§11): replaced whole. An instance that only wants to be unlit writes its `source` again.
- A source that has been put out, or a loot that has been taken (`<id>:done`, Appendix A), gives no light.

```yaml
id: guard-brazier
type: fixture
name: Brazier
parent: guard-room
description: A basin of coals on three legs.
light: { source: brazier }
```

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

### 13.10 Measuring a route

*Informative.* The world gives ground and distances; **who travels** is the consumer's. A consumer that shows the quickest way between two places on a hex map SHOULD measure it as follows, so that tools agree on the distance. Nothing here is written in the world.

- **The traveller** has a **pace** (a distance per day on open ground, above 0), a **slow factor** (how many times slower on `difficult` and `wade` ground; a number of 1 or more; its rules are the game system's, §7.6) and whether they **can swim**: cross `swim` ground.
- **The map** is one assembled level (§13.6) of one location, with the neighbours §8.10 gives if it has a `surface`. Cells exist where a location holds them (§8.2, a site's `origin` or `footprint`, the parts of groups, §7.7). A route lies on one level and never changes it. When both ends are on several maps (a place within a placed place is on its ancestors' maps too), it lies on the **nearest** map: going up from the start through the places that hold it, itself first, the first map on which both ends have a cell on a common level. An end with cells on several levels (a group; the map's own location, whose shape is part of every level) uses the level of the other end; when both have several, the first level, in the order `levels` declares, on which both have a cell. A cell held by a child placed on the map is the child's, even when the map's own shape covers it too (§8.6); that shape holds only the cells no child covers, and between a cell of it and a cell of a child there is a wall unless a passage joins them (the map's location is not a neighbour of its children, §7.5).
- **How a cell moves**: its `terrain` kind (§8.8), else its location's `ground` (a part's is its group's, §7.7), else `open`; kinds are the built-in ones and the world's own (§7.6). A road (`_`) changes nothing.
- **A step** goes from a cell to a neighbour, across one side. It is possible when the cell entered exists, moves in a way the traveller can enter, and the side is not a wall (§8.3): both cells are in one location; or in two unbounded neighbours (§7.5); or the side holds a passage (§8.7) with one end in the first location or in a place within it, and the other in the second or in a place within it (§7.4, "to it or into it"; for the map's own location, in it itself), that can be crossed from the first (`flow`, §13.2) and that has no hidden side (§9.2) and no `length` (its ends are not side by side, §8.9). A passage with `up` or `down` as the direction of either of its sides is never used, even one drawn in a wall (stairs that go `down` from one end and leave `e` at the other) or between two rooms of one level. Closed, locked or barred doors count as passable: a route measures distance, not the state of play.
- **Cost of a step**, in cells, by the cell entered: `open` 1; `difficult` and `wade` the slow factor; `swim` 1 for a traveller who can swim and not possible for one who cannot; `impassable` not possible. The cell the route starts on costs nothing, whatever it is.
- **The quickest route** has the lowest total cost (costs differing by less than 10⁻⁹ are equal); between equal ones, the fewest steps. Routes that still tie have the same distance and time, and consumers MAY draw any of them. Where there is none, there is no route.
- **Distance** is the number of steps times `grid.size` (§8.4), without the slow factor. **Time**, in days, is the total cost times `grid.size`, divided by the pace. Without a `grid` (§8.5) there are only steps and cost, in cells. `ft`, `mi`, `m` and `km` convert into one another (1 mi = 5280 ft, 1 ft = 0.3048 m, 1 km = 1000 m); the time of any other unit is known only if the pace is in the unit of the grid.
- **Ends.** A place is a location placed on the map or within one that is (a room: the building it is in), or the map's own location, with the cells of its shape that no child covers; a group is all the cells of its parts. A place on one cell starts and ends the route on that cell. A place of several cells uses its **middle cell**: of its cells that the traveller can enter (by how the cell moves: `open`, `difficult`, `wade`, and `swim` for one who can swim), or of all of them when there is none, the one whose centre is nearest to the mean of the centres of that same set, much as a site's name is drawn on the covered cell nearest the middle of its footprint (§7.4). Centres are points, and distances straight lines, so that nothing depends on the join. On a flat map, the centre of a cell is Appendix B's `(cx, cy)`. On a cylinder it is the point `(r·sin(2π·cx/width), −cy, r·cos(2π·cx/width))` of a tube of radius `r = width / 2π`, `(cx, cy)` being the same. On a sphere it is in space, as the informative paragraph of §8.10 gives it, on a sphere of radius 1. Distances that differ by less than 10⁻⁹ of the width of a cell (1 on a flat map and a cylinder; `√(8π / (√3·(10n² + 2)))` on a sphere of radius 1 with `n` divisions) are equal; ties go to the lowest row, then the lowest column, as written on the map (§8.10). It is always one of the place's own cells, and it is the same for the start and for the end. Whether it can then be reached is not considered: a place cut off by a river has no route on foot. A place on no cell of the map has no route.

*Example.* An unbounded map with `grid: { size: 6, unit: mi }`: the villages Ash at `(0, 0)` and Birch at `(3, 0)`, each one cell; a forest on `(1, 0)` and `(2, 0)`; grassland on `(0, 1)`, `(1, 1)` and `(2, 1)` (row 1 is shifted: its `up-right` is `(x + 1, y − 1)`). From Ash to Birch, for a traveller of pace 24 mi per day:

| Slow factor | Route | Steps | Cost | Distance | Time |
| --- | --- | --- | --- | --- | --- |
| 2 | `(0,1)`, `(1,1)`, `(2,1)`, `(3,0)`: round the forest | 4 | 1 + 1 + 1 + 1 = 4 | 24 mi | 1 day |
| 1.5 | `(1,0)`, `(2,0)`, `(3,0)`: through it, as long as round, with fewer steps | 3 | 1.5 + 1.5 + 1 = 4 | 18 mi | 1 day |

(Through the forest, factor 2, costs 2 + 2 + 1 = 5.)

### 13.11 Encounters on a journey

*Informative.* From 0.15. A consumer that moves a party along a route (§13.10) and rolls for encounters on the way SHOULD do it as follows, so that tools agree. The tables say how often and how likely (`travel`, §10.8); the traveller's pace and the length of a day of travel are the consumer's. Nothing here is written in the world: the leftover below and the entries used up in `sequence` mode belong to the state of play.

- **Which table.** For a cell, the table with `travel` (after §11) of the location that holds it (§8.6; for a part, §7.7); else of its group; else of the nearest location above that has one, up to the root. A location's tables are those whose `parent` it is; when it has several with `travel`, the first in the order of `objects` counts. When there is none, no rolls are made in that cell.
- **One clock.** The journey keeps one number, its **progress**, which starts at the **leftover** of the last journey of the party (0 at first, and always 0 ≤ leftover < 1). Each step of the route takes time, in hours: its cost (§13.10) times `grid.size`, divided by the pace, times the hours of travel in a day. That time is spent in the cell entered, and adds time / `hours` to the progress, `hours` being the one of that cell's table. A cell with no table adds nothing. The cell the route starts on costs nothing and adds nothing.
- **Rolls.** Each time the progress reaches a whole number, one roll is made, on the table of the cell being entered, at that moment: several can fall in one step, when it is long and the table's `hours` are short. Take the progress back by 1 after each roll. Rolls are made in the order along the route.
- **Rounding.** A progress less than 10⁻⁹ below a whole number counts as having reached it. In practice: add the step's share to the progress; while the progress is at least 1 − 10⁻⁹, make a roll and subtract 1; at the end of the journey the leftover is the progress, taken as 0 if it came out below 0. So 8 hours of travel on a table of 4 hours make exactly 2 rolls, however the steps add up (ten steps of 0.8 hours that sum to 8 do not fall short of the second roll through a rounding error).
- **A roll.** First the chance, if the table has one: roll a die of m sides; there is an encounter on a result of n or less, none otherwise. Then the table. In `roll` mode: roll its `die`; the entry whose `range` holds the result happens; if no entry's range holds it, nothing happens. In `sequence` mode: the next entry not yet used by this table happens (an entry is used when `<table>:seq:<i>` of Appendix A says so, `<i>` being its index in `entries`, from 0); when all are used, nothing happens. An entry happens as §10.8 says: its `text` and its `mob` (§11).
- **Where the time is unknown** (§13.10: no `grid`, or a pace that cannot be converted to the unit of the grid) there are no rolls, and the leftover stays as it was.
- **A limit.** A consumer MAY limit the number of rolls it makes in one journey (1,000, say).
- **The consumer** chooses how many hours of travel make a day (8, 10, 12…), and keeps the leftover and the entries used up (`leftover` and `<table>:seq:<i>`, Appendix A); neither is written in the world.

*Example.* Pace 24 mi per day, 8 hours of travel in a day, so 3 mi an hour; `grid.size` 6 mi: an open cell takes 2 hours. Slow factor 2. The leftover is 0.25. The route enters four cells: two of the road (open; its table has `travel: { hours: 4, chance: "1 in 6" }`), one of a forest (difficult; its table has `travel: { hours: 2 }`, which is always an encounter) and one of grassland with no table above it.

| Cell entered | Time | Table | Added | Progress | Rolls |
| --- | --- | --- | --- | --- | --- |
| 1, road | 2 h | `hours: 4` | 0.5 | 0.25 + 0.5 = 0.75 | none |
| 2, road | 2 h | `hours: 4` | 0.5 | 1.25 | one, on the road table: a d6, an encounter on 1; then the table. Progress 0.25. |
| 3, forest | 4 h | `hours: 2` | 2 | 2.25 | two, on the forest table, each an encounter. Progress 0.25. |
| 4, grassland | 2 h | none | 0 | 0.25 | none |

Three rolls, two of them in the forest; the leftover for the next journey is 0.25.

### 13.12 Light on a plan

*Informative.* From 0.15. A consumer that shows how lit the cells of a plan are SHOULD compute it as follows, so that tools agree. Nothing here is written in the world: which sources burn, which doors are open, what the party carries and whether it is day belong to the state of play and to the consumer.

- **Levels of light**, darkest first: `dark`, `dim`, `bright`.
- **A cell's own level** is the `light` (§7.8) of the location that holds it (§13.10: a cell of a child placed on the map belongs to the child; the map's own shape holds the others). `daylight` is first made `bright` or `dark` by the consumer; a consumer that knows no time of day shows `daylight` as unstated. A cell whose light is **unstated** stays unstated, whatever burns near it. Light set on a place does not spill into its neighbours: only sources spread.
- **A source** is a fixture or loot with a `light` (§10.11) that burns (`<id>:lit` of the state of play if it says so, else its `lit`, default true; for a `fixed` source `<id>:lit` is ignored and only its `lit` counts) and, for a loot, has not been taken. It raises cells to `bright` within its `bright` reach and to `dim` within its `dim` reach, and never lowers any: the level of a cell is the highest of its own and of all that reach it. A cell with an unstated light is never raised. The reaches are those of §10.11, converted to the unit of the grid.
- **Where a source is.** On the cells of every character whose legend value is it or a list that contains it (§8.2); every such cell is a source of its own, with the reaches of the object. An object not drawn is at the **middle cell** of its location (§13.1), found as §13.10 finds the middle cell of a place, with every cell counting as one the traveller can enter. A group (§7.7) covers the cells of its parts, so an object of the group that is not drawn is at the middle cell of those cells; when its parts lie on several levels, of its cells on the first level, in the order `levels` declares, that has any. A source drawn on the map's own shape, on a cell that a placed child covers, is on that cell, where its character is drawn; whose cell it is matters only for the cell's own level of light. An object whose parent is another object (a lantern in a chest, a torch an npc carries) is where its nearest ancestor object that is drawn is, else as above. Nothing else is asked of containers and carriers: a closed chest does not hide the lantern in it (give it `lit: false`). A source whose location has no cell is nowhere, and lights nothing.
- **One level.** A source lights the level (§13.6) its cells are on: for a location with an `origin`, its parent's level it is on; for the location whose own shape is the map, each of that map's levels in turn. It lights no other.
- **Distance** is from the centre of the cell of the source to the centre of the other cell, in the grid's unit, with the centres of Appendix B (`(cx, cy)` times `grid.size`). A cell is **within** a reach when its distance is at most the reach; for `bright`, only a reach above 0 lights.
- **What stops it.** A side of a cell on the assembled level is **open to light**, or **closed**. It is open when the cells on both of its sides exist (they are part of a location, not `#`, not beyond the drawing) and:
  - they are in one location; or
  - they are neighbours (§13.2); or
  - the side holds a passage as §13.10 describes for a step across it (an end in the first location or in a place within it, the other in the second or in a place within it; no `length`; not `up` or `down`), whatever its `flow`, that is **open** (`<passage>:open` of the state of play, else its `closure`, taken as §9.1 says: an `opening` is always open) and that is not hidden: it has no hidden side (§9.2), or has been found from either end, or has had either of its hidden sides revealed.
  
  Every other side is closed: a wall (§8.3), a door that is closed, locked or barred, a passage not found yet, the edge of the plan. An open door or a plain opening lets light through.
- **The straight line.** Light goes from one cell to another when the **line** between their centres is clear. The line is the segment `s` from one centre to the other; let `s⁺` and `s⁻` be copies of it shifted a tiny distance δ to its two sides, perpendicular to it. A copy is clear when it has no point in common with a closed side. The line is clear when `s` does not run along a closed side (it has more than one point in common with it) and at least one of `s⁺` and `s⁻` is clear. So light passes a corner where cells meet unless both ways round it are closed, and a line that runs along a side is stopped when that side is closed and passes when it is open. It is symmetrical: from B to A the two copies are the same. δ tends to 0: a shift of 10⁻⁶ of the width of a cell does for lines of up to 1000 cells. The ends are inside their cells, so a copy never leaves them. Everything it needs is already derived: the cells and walls of a level (§8.3, §13.6), the neighbours (§13.2) and the passages on a side (§8.7).
- **Large scales.** A source whose `dim` reach is less than half the width of a cell (`grid.size`) lights nothing on that map: a campfire does not light a hex of 6 miles.
- **A limit.** A consumer MAY limit how much light it works out on one plan. It then leaves out whole sources (each drawn cell being one), never part of one, and SHOULD say so.
- **When there is no distance.** Without a `grid` (§8.5), with a unit of the grid that does not convert to `ft`, `m` (§13.10 gives the conversions), or on a cylinder or a sphere (§8.10), sources do not spread: the cells show the levels of their places alone.

*Example.* A square grid of 5 ft. The guard room has the cells 0 to 3 of one row and the passage beyond it the cells 4 to 9; both are `light: dark`. A door in the wall between cells 3 and 4. A brazier (`source: brazier`: 20 ft bright, 40 ft dim) is drawn on cell 0. Distances from the brazier are 0, 5, 10… ft.

| Cell | 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Distance (ft) | 0 | 5 | 10 | 15 | 20 | 25 | 30 | 35 | 40 | 45 |
| Door open | bright | bright | bright | bright | bright | dim | dim | dim | dim | dark |
| Door closed | bright | bright | bright | bright | dark | dark | dark | dark | dark | dark |

With the door closed the line from cell 0 to cell 4 meets the door's side, which is closed; the brazier lights only the guard room. Put out, it lights nothing: all ten cells are `dark`.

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
3. Exactly one non-template location has no parent (the root). Every other non-template object without a parent is a passage.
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

### 15.4 Reference tools

All MIT, on npm:

- [openworld-validator](https://github.com/openworld-format/validator): `npx openworld-validator <world.owf | yaml folder> [--out world.owf]` checks a world against both schemas and every rule above, and from a YAML folder can write its `.owf` file (§14). It is also a library (`validate(world)`), for editors and build steps.
- [openworld-core](https://github.com/openworld-format/core): reads a world as the spec means it: templates (§11), inherited attributes, where each passage leads and in which direction (§8.7), and floor plans (`openworld-core/shape`, §8). The validator, viewer and editor share it, so they read a world the same way.
- [openworld-viewer](https://github.com/openworld-format/viewer) and [openworld-editor](https://github.com/openworld-format/editor): show and edit `.owf` files.

## 16. Versioning and extension

### 16.1 Versions

`version` is `<major>.<minor>`. This document is version **0.16**. The changes from one version to the next are listed in [`CHANGELOG.md`](CHANGELOG.md).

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
- An extension MUST NOT change the meaning of core attributes; a reader that ignores it MUST still read the world correctly.
- An extension that proves useful to several tools is a candidate for the core in a later minor version.

## 17. Open questions

- Catalog hints: which catalog prefixes to standardise (`srd-5.1`, `aidedd`…).
- The scenario file (§12): quests, scenes and the clues that lead from one to another, kept apart from the world and joined to it by ids.

---

## Appendix A. Play state conventions (informative)

Play state is not part of the format (§1.4). Applications that want to exchange it, or simply to stay consistent, MAY use the following, which the reference viewer uses. Play state is stored per world, and keys are built from ids, which never contain a colon (§4.1).

| Key | Set when |
| --- | --- |
| list of visited location ids | the party has been in the location |
| `<id>:found` | a hidden object, or a trap with `detect`, has been found |
| `<id>:done` | a trap triggered, a clue seen, a loot taken, a document given to the players, a mob defeated, an event happened (not for `repeat: each`) |
| `<id>:disarmed` | a trap has been disarmed |
| `<passage>:a:found`, `<passage>:b:found` | a hidden side has been found from that end |
| `<passage>:open` | the DM opened (`true`) or closed (`false`) a door; it replaces the door's `closure` from then on |
| `<id>:lit` | the party lit (`true`) or put out (`false`) a light source (§10.11); it replaces its `lit` from then on, unless the source is `fixed`, which ignores it |
| `<table>:seq:<i>` | the entry at index `<i>` (from 0, in `entries`) of an encounter table in `sequence` mode has happened (§10.8, §13.11) |
| `leftover` | the leftover of the party's last journey (§13.11): a number, 0 ≤ r < 1 |
| `night` | whether it is night (`true`) or day (`false`): what `daylight` (§7.8) is made of |

A clue counts as found when it is `done` or `found`, or when the document it sits in is `done`. What a mob carries (its loot, documents and clues) becomes reachable when the mob is `done`; consumers MAY then hand it to the party. An object with no state recorded is in its authored state.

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
version: "0.16"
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

A full example world, *Brackenford*, written for this format, is in [`examples/brackenford/`](examples/brackenford/), with its exchange file [`brackenford.owf`](examples/brackenford.owf). A second one, adapted from *Morgansfort: The Western Lands Campaign*, is in [`examples/morgansfort/`](examples/morgansfort/).

## Appendix D. Glossary

| Term | Meaning |
| --- | --- |
| **Ancestor** | Any object up the `parent` chain |
| **Boundary** | The edge between two unbounded neighbours: crossed anywhere, drawn as a thin line (§8.3) |
| **Contained object** | A mob, loot, clue, npc, trap, fixture, event, encounter table, service or document |
| **Cylinder**, **sphere** | Hex maps that join up with themselves (§8.10) |
| **Document** | Something handed to the players, which they keep; the clues it holds are learned by reading it (§10.10) |
| **Door** | A passage drawn on a cell with an outer edge, other than stairs and the like going up or down (§8.7) |
| **Light** | How lit a place is (`bright`, `dim`, `dark`, `daylight`, §7.8), or what a source gives (§10.11, §13.12) |
| **Light source** | A fixture or loot with a `light`: a lamp, a brazier, a fireplace (§10.11) |
| **Leftover** | What remains of the progress towards the next roll when a journey ends; state of play, not written in the world (§13.11) |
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
| **Play state** | What happens at the table; kept by applications (Appendix A) |
| **Root** | The one location without a parent |
| **Shape** | A location's text floor plan (§8) |
| **Side** | A passage as seen from one end (§9.2) |
| **Site** | What kind of place a location is (`village`, `cave`…), for an icon on maps (§7.4) |
| **Template** | An object made to be reused, with `template: true` (§11) |
| **Unbounded** | A location with `bounded: false`, left freely into its neighbours (§7.5) |
