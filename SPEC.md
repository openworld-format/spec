# Dungeon Maker world format — specification

Version 0.1 (draft) · machine-readable schemas in [`schema/`](schema/)

A world is a set of **locations** that nest inside each other, **passages** that connect them, and **contained objects** (creatures, loot, clues, traps…) placed in them. The format describes the world *as authored*. It is text only, independent of any game system, and contains no copyrighted game content.

The key words MUST, MUST NOT, SHOULD and MAY are used as in RFC 2119.

## 1. Scope

- **In scope:** locations, passages, contained objects and their text.
- **Out of scope:**
  - maps and drawing;
  - **play state** (visited, crossed, found, defeated, looted, current HP…), which each consuming app keeps on its side, keyed by object id;
  - stat blocks and item rules, which are referenced by name only (§3.5).

## 2. Principles

1. **Stable ids.** Every object has an `id`, unique in the world, that never changes, even when the object is renamed. Every reference is an id.
2. **One parent.** Every object has exactly one parent, except passages (which sit between two locations), templates, and the root location.
3. **Relations become objects only when they must.** A relation gets its own object when it links things many-to-many or carries attributes that belong to neither end. Passages qualify; containment does not, so containment is the `parent` field on the child.
4. **Object or field.** Something is an object when it has identity (it is referenced or reused), state in play, or can move. Otherwise it is a field.
5. **Names, not rules.** Creatures and items are referenced by name, with an optional catalog hint. The format never contains stat blocks or item rules.
6. **System-agnostic core.** Game-system details go in a namespaced `ext` block (`ext.dnd5e`). Readers MUST ignore namespaces they don't know.
7. **Authored content only.** Play state lives in consuming apps.

## 3. Common definitions

### 3.1 Ids

An id matches `^[a-z0-9]+(-[a-z0-9]+)*$`: lowercase letters, digits and single hyphens, e.g. `ravenloft-salle-des-gardes`. Ids are written by authors and SHOULD be readable. Ids are unique across the whole world, whatever the object type.

### 3.2 Text

Fields typed **Markdown** hold CommonMark. A callout `> [!lire]` marks text meant to be read aloud to players; consumers MAY show it differently. Other callouts are allowed and MAY be ignored.

### 3.3 Checks

A **check** says how something is found, opened or resisted. It is either:

- an object `{ skill, dc }`, optionally with `note`, e.g. `{ skill: Investigation, dc: 15 }`; skill names are free text in the author's language;
- or a plain string when the structure doesn't fit, e.g. `"automatic if the party carries a light"`.

### 3.4 Visibility

| Value | Meaning |
| --- | --- |
| `visible` | Default. Players can see it. |
| `hidden` | Players can discover it, usually through `discovery`. |
| `dm-only` | Never shown to players. |

### 3.5 Catalog references

Creatures, NPC stat blocks and items carry a `name` and MAY carry a `catalog` hint of the form `<catalog>:<entry>`, e.g. `srd-5.1:dire-wolf`. Consumers resolve names against whatever catalog they have and SHOULD report names they cannot resolve.

### 3.6 Extensions

`ext` is an object whose keys are namespaces (`^[a-z][a-z0-9-]*$`) and whose values are objects of any shape. `ext` is allowed on every object and on creature, item and offer entries. Readers MUST ignore namespaces they don't know. `dnd5e` is reserved for D&D 5th edition data.

## 4. Shared attributes

Every object MAY carry these attributes. `id` and `type` are REQUIRED.

| Attribute | Value | Meaning |
| --- | --- | --- |
| `id` | id | Stable unique id |
| `type` | `location`, `passage`, `mob`, `loot`, `clue`, `npc`, `trap`, `fixture`, `event`, `encounter-table`, `service` | What the object is |
| `name` | string | Display name |
| `parent` | id | The one object it sits in (§5.2) |
| `description` | Markdown | What it is like |
| `notes` | Markdown | DM only: tactics, reminders, background |
| `tags` | list of strings | Free grouping and search |
| `visibility` | §3.4 | Default `visible` |
| `discovery` | check | How a hidden object is found |
| `presence` | string | When it is there: "only at night", "after the festival" |
| `template` | boolean | This object is a template (§7) |
| `from` | id | This object is an instance of that template (§7) |
| `ext` | §3.6 | Game-system data |

## 5. Locations and containment

### 5.1 Location

A location is any place that can be visited: a region, a town, a district, a building, a room.

| Attribute | Value | Meaning |
| --- | --- | --- |
| `access` | `open` (default), `passages` | Whether the location is a place in itself. `open`: a place you can be in that also contains other places (region, town, district); every child is directly reachable from it. `passages`: a shell you can only be inside one of its children, entered through declared passages (building, castle, dungeon). |
| `conditions` | list of strings | Darkness, fog, magical silence, difficult terrain… |
| `where` | string | Short hint for finding it inside an `open` parent: "near the square" |

**Derived, never written:**

- **Exits of a location** are the passages from it or any of its descendants to a location outside it.
- **Breadcrumb**: the chain of parents up to the root.

### 5.2 Allowed parents

| Object | Parent MUST be |
| --- | --- |
| location | a location, or absent for the root |
| passage | absent |
| npc | a location or a passage |
| mob, loot, clue, trap, fixture, event, encounter-table, service | a location, a passage, an npc, a fixture or a loot |
| any template | absent |

A world has exactly one root location. Following `parent` from any object MUST reach the root without a cycle (passages and templates excepted).

## 6. Passages

A passage connects two locations, `a` and `b`, at any level, and is described once. Each end has its own **side**.

| Attribute | Value | Meaning |
| --- | --- | --- |
| `a`, `b` | location ids | The two ends. REQUIRED. MUST differ. |
| `nature` | string | What it is. Suggested: `door`, `gate`, `stairs`, `ladder`, `trapdoor`, `tunnel`, `corridor`, `street`, `road`, `path`, `bridge`, `window`, `portal` |
| `flow` | `both` (default), `a-to-b`, `b-to-a` | One-way for a drop or a slide |
| `closure` | `open` (default), `closed`, `locked`, `barred` | Initial state |
| `lock` | check | How to open it when locked |
| `side_a`, `side_b` | side | How the passage looks from each end |

The passage's `description` says what the passage is ("a narrow, damp tunnel"). A side's `description` says how it goes from that end.

**Side attributes:**

| Attribute | Value | Meaning |
| --- | --- | --- |
| `direction` | `n`, `ne`, `e`, `se`, `s`, `sw`, `w`, `nw`, `up`, `down`, `in`, `out` | Where it leaves this end's location. Each side has its own. Use a compass direction when the exit is in a wall or edge (a door in the south wall), `up`/`down` for stairs, ladders and trapdoors, and `in`/`out` only when no compass direction applies. |
| `label` | string | Detail or non-compass wording: "north wall, behind the tapestry", "following the river" |
| `description` | Markdown | What you see and experience starting from this end |
| `visibility` | `visible` (default), `hidden` | Hidden from this end only |
| `discovery` | check | How it is found from this end |

Traps, guards or clues on a passage are contained objects whose `parent` is the passage.

## 7. Templates and instances

An object is **unique** by default: it exists once and can move during play.

A **template** has `template: true` and no `parent`. An **instance** has `from: <template id>`, its own `id` and `parent`, and the template's `type`. An instance takes every attribute of its template, then its own attributes replace them key by key (a list is replaced whole, not merged). A template MUST NOT itself have `from`.

## 8. Contained objects

| Type | What it is |
| --- | --- |
| `mob` | A group of creatures that acts together |
| `loot` | A group of items found together |
| `clue` | Information the players can learn, pointing to other objects |
| `npc` | One named, unique individual |
| `trap` | A hazard with a trigger |
| `fixture` | Something you interact with but don't take: altar, mirror, statue |
| `event` | Something that happens |
| `encounter-table` | A table to roll on |
| `service` | What can be bought, sold or done here |

### 8.1 mob

| Attribute | Value | Meaning |
| --- | --- | --- |
| `creatures` | list of creature entries | REQUIRED unless `from` is set |
| `behavior` | Markdown | Patrols, flees at half strength… |

A **creature entry** is `{ name, count?, catalog?, ext? }`, where `count` is an integer ≥ 1 (default 1). Maximum HP and other statistics come from the stat block the consumer resolves; an entry MAY override them in `ext` (e.g. `ext.dnd5e.hp`). Current HP is play state.

### 8.2 loot

| Attribute | Value | Meaning |
| --- | --- | --- |
| `items` | list of item entries | |
| `coins` | `{ pp?, gp?, ep?, sp?, cp? }` integers ≥ 0 | |
| `container` | string | Chest, corpse, under the floorboards |

An **item entry** is `{ name, quantity?, catalog?, rarity?, value?, ext? }`. `quantity` defaults to 1. `rarity` is one of `common`, `uncommon`, `rare`, `very-rare`, `legendary`, `artifact`. `value` is free text ("50 gp").

### 8.3 clue

| Attribute | Value | Meaning |
| --- | --- | --- |
| `content` | Markdown | What is learned. REQUIRED. |
| `targets` | list of ids | What it points to: locations, NPCs, objects, events |

Clue targets form a graph of reasons to go somewhere, beside the graph of passages.

### 8.4 npc

| Attribute | Value | Meaning |
| --- | --- | --- |
| `catalog` | catalog hint | Stat block to use |
| `role` | string | Innkeeper, burgomaster, spy |
| `goals` | Markdown | What they want |
| `personality` | Markdown | How to play them |
| `attitude` | `friendly`, `neutral` (default), `hostile` | Initial attitude toward the players |

### 8.5 trap

| Attribute | Value | Meaning |
| --- | --- | --- |
| `trigger` | string | What sets it off |
| `detect` | check | How to spot it |
| `disarm` | check | How to disable it |
| `save` | check | How to resist it |
| `effect` | Markdown | What happens |
| `armed` | boolean, default `true` | Initial state |
| `resets` | boolean, default `false` | Re-arms after triggering |

Damage dice and types go in `ext` (e.g. `ext.dnd5e.damage: "4d10 bludgeoning"`).

### 8.6 fixture

| Attribute | Value | Meaning |
| --- | --- | --- |
| `interactions` | Markdown | What happens when it is used |

Fixtures are often the parent of clues, traps and loot.

### 8.7 event

| Attribute | Value | Meaning |
| --- | --- | --- |
| `trigger` | string | Time, action or condition. REQUIRED. |
| `effect` | Markdown | What happens |
| `repeat` | `once` (default), `each` | Whether it can happen again |

### 8.8 encounter-table

| Attribute | Value | Meaning |
| --- | --- | --- |
| `die` | `d<N>`, e.g. `d12` | REQUIRED |
| `when` | string | When to roll: "each hour of travel", "at night" |
| `entries` | list of `{ range, text?, mob? }` | REQUIRED. `range` is an integer or `"<from>-<to>"`; `mob` is the id of a mob, usually a template. |

### 8.9 service

| Attribute | Value | Meaning |
| --- | --- | --- |
| `offers` | list of `{ name, price?, catalog?, ext? }` | `price` is free text ("2 sp") |
| `hours` | string | When it is available |

## 9. Serialization

The same model has two forms. Both are UTF-8.

| Form | Used for | Written by | Schema |
| --- | --- | --- | --- |
| Folder of YAML files | Authoring, Git history | People, or an editor | [`schema/file.schema.json`](schema/file.schema.json) |
| `world.json` | Exchange: what apps import | A converter. Not edited by hand. | [`schema/world.schema.json`](schema/world.schema.json) |

### 9.1 world.json

```json
{
  "format": "dungeon-maker",
  "version": "0.1",
  "world": { "title": "…", "system": "dnd5e", "description": "…" },
  "objects": [ { "id": "…", "type": "location", … }, … ]
}
```

`objects` is one flat list. Every contained object carries its `parent` id; there is no nesting.

### 9.2 YAML folder

- A file named `world.yaml` at the root of the folder holds `format`, `version` and `world`, as in `world.json`, without `objects`.
- Every other `*.yaml` file in the folder or its subfolders holds **one** object.
- One file per location, passage, npc and template is RECOMMENDED. Other objects SHOULD be nested in their parent's `contents` list. A nested object takes its parent from the object it is nested in and MUST NOT have a `parent` field.
- Any object MAY instead have its own file with a `parent` field.
- Folder and file names carry no meaning: the hierarchy comes from `parent` alone. Naming each file after its id is RECOMMENDED.
- Files MAY start with `# yaml-language-server: $schema=<path to file.schema.json>` for validation in editors.

Converting the folder to `world.json` means reading every file, lifting each nested object out of `contents` with its parent set, and listing everything in `objects`.

## 10. Validation

The JSON Schemas check the shape of each object. These rules need the whole world and are checked by a linter:

**Errors:**
1. Ids are unique.
2. Every referenced id exists: `parent`, `a`, `b`, `targets`, `from`, encounter `mob`.
3. Exactly one location has no parent (the root); templates excepted.
4. Parents follow §5.2, and no `parent` chain loops.
5. Passage ends are locations, and `a` ≠ `b`.
6. `from` points to a template of the same type; templates have no `parent` and no `from`.

**Warnings:**
1. A location that no passage reaches when its parent has `access: passages`.
2. A clue target with fewer than three clues pointing to it (the Three Clue Rule), for targets the author marks as important (tag `key`).
3. A creature, NPC or item name the consumer's catalog cannot resolve (checked by consumers).

## 11. Open questions

- Key language: keys are English for interoperability; apps translate labels. Confirm.
- Catalog hint naming: which catalog prefixes to standardize (`srd-5.1`, `aidedd`…).
- Name of the format.
