# Dungeon Maker world format — specification

Version 0.1 (draft) · machine-readable schemas in [`schema/`](schema/)

A world is a set of **locations** that nest inside each other, **passages** that connect them, and **contained objects** (creatures, loot, clues, traps…) placed in them. Beside this map, a world MAY describe its adventure as a **scenario**: quests made of scenes (**nodes**) that clues lead the players between. The format describes the world *as authored*. It is text only, independent of any game system, and contains no copyrighted game content.

The key words MUST, MUST NOT, SHOULD and MAY are used as in RFC 2119.

## 1. Scope

- **In scope:** locations, passages, contained objects and their text, including text floor plans of locations (§5.3); the scenario: quests, nodes and the clues that join them (§9).
- **Out of scope:**
  - map images and vector drawings;
  - **play state** (visited, crossed, found, defeated, looted, current HP…), which each consuming app keeps on its side, keyed by object id;
  - stat blocks and item rules, which are referenced by name only (§3.5).

## 2. Principles

1. **Stable ids.** Every object has an `id`, unique in the world, that never changes, even when the object is renamed. Every reference is an id.
2. **One parent.** Every object has exactly one parent, except passages (which sit between two locations), templates, the root location and top-level quests.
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
| `type` | `location`, `passage`, `mob`, `loot`, `clue`, `npc`, `trap`, `fixture`, `event`, `encounter-table`, `service`, `quest`, `node` | What the object is |
| `name` | string | Display name |
| `parent` | id | The one object it sits in (§5.2) |
| `description` | Markdown | What it is like |
| `notes` | Markdown | DM only: tactics, reminders, background |
| `tags` | list of strings | Free grouping and search |
| `visibility` | §3.4 | Default `visible` |
| `discovery` | check | How a hidden object is found |
| `presence` | string | When it is there: "only at night", "after the festival" |
| `where` | string | Where it is inside its parent: "south alcove", "near the square" |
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
| `shape` | string | Text floor plan (§5.3) |
| `legend` | map of glyph → id | What the non-built-in glyphs of `shape` stand for (§5.3) |
| `origin` | `{ x, y }` integers ≥ 0 | Where `shape` sits on the parent's grid (§5.3) |
| `grid` | `{ size, unit }` | Scale of one cell (§5.3). Inherited. |
| `orientation` | `{ up: n \| e \| s \| w }` | Which compass direction is at the top of the drawings (§5.3). Inherited. |

**Derived, never written:**

- **Exits of a location** are the passages from it or any of its descendants to a location outside it.
- **Breadcrumb**: the chain of parents up to the root.

### 5.2 Allowed parents

| Object | Parent MUST be |
| --- | --- |
| location | a location, or absent for the root |
| passage | absent |
| npc | a location or a passage |
| mob, loot, clue, trap, fixture, event, encounter-table, service | a location, a passage, an npc, a fixture, a loot, an event or a node |
| quest | a quest, or absent for a top-level quest |
| node | a quest. REQUIRED. |
| any template | absent |

**Inside.** Something that sits inside something else is its child: a clue in a chest is nested under the chest (a fixture or a loot), not described by a field. An object whose parent is an **event** appears when the event happens: the creatures it summons, the item it leaves behind.

A world has exactly one root location. Following `parent` from any object MUST reach the root or a top-level quest without a cycle (passages and templates excepted).

An object whose parent is a **node** has no place on the map: what an NPC says, a dream, a letter delivered by a messenger (§9.2).

### 5.3 Shape, scale and orientation

A location MAY carry a **shape**: its floor plan drawn as a grid of characters, one character per cell. Shapes are optional. A location without one works as before, and a world MAY mix both.

```yaml
id: couloir-des-gardes
type: location
grid: { size: 5, unit: ft }
shape: |
  .A...
  ..t.B
  .....
  .C...
legend:
  A: porte-armurerie
  B: porte-cour
  C: escalier-cave
  t: dalle-piegee
```

**Walls are borders, not cells.** A shape holds only the location's own cells. A wall runs along every edge between one of its cells and a cell that is not part of it. Two rooms side by side touch directly: the wall between them has no thickness on the grid.

**Glyphs.**

| Glyph | Meaning |
| --- | --- |
| `.` | Floor |
| `#` | Solid: a pillar, a thick wall, a block of rock, when its size matters. Not floor. |
| space | Not part of the location |
| `>` | Only as the first character of a row: the row is shifted half a cell right (hex grids, below). Not a cell. |
| any other character | Defined by `legend`; the cell is floor |

- `legend` maps a single character other than `.`, `#`, `>` and space to one id. That id is either a passage with this location as one end, or an object whose `parent` chain reaches this location. A glyph MAY fill several cells (a pit, a trap across a corridor, a wide gate). Several glyphs MUST NOT map to the same id.
- A passage glyph on a cell at the edge of the location is a **door**: the opening is in the wall on that cell's outer edge (§ below for which edge). A passage glyph on a cell with no outer edge is an opening in the floor or ceiling: a trapdoor, stairs, a ladder.
- A cell holds one glyph. When two things share a cell (a trap under a door), draw one and place the other with `where` or in its `description`.
- A YAML block whose first line starts with a space needs an indentation indicator (`|2`).

**Grid rules.**

- Rows are lines, top to bottom. Columns are characters, left to right. Cell `(0, 0)` is the top-left character.
- Lines MAY differ in length; missing cells are outside. Trailing spaces carry no meaning. Tabs MUST NOT appear.
- Curves and diagonal walls are drawn as steps.

**Hex grids.** A shape whose rows start with `>` on every other row is drawn on hexagons, pointy side up. A row starting with `>` is shifted half a hex to the right; the `>` itself is not a cell. One such row makes the whole shape hex; the rest of this section applies unchanged.

```yaml
id: foret-des-pendus
type: location
grid: { size: 1, unit: mi }
shape: |
  ......
  >........l
  ........r
  >..p......
```

- Shifted and plain rows MUST alternate, starting from the first row that holds a cell.
- A hex has six neighbours: left, right, and two above and two below. A hex's outer edges are counted the same way as a square's, over its six sides.
- A derived direction is the side's screen direction turned through `orientation`, then the nearest of the eight compass points: with `up: n`, the upper-right side is `ne`, the right side `e`.
- `grid.size` is the distance between two opposite flat sides of a hex.
- A flat-top hex map is copied turned a quarter turn, so its points are at the top and bottom, and `orientation` says which way is up.
- On a parent's grid the odd rows (1, 3, …) are the shifted ones: a placed hex shape's `origin.y` MUST put its shifted rows on odd rows. All shapes placed under one parent, and the parent's own shape, MUST use the same kind of grid.

**Scale.** `grid: { size, unit }` gives the size of one cell, e.g. `{ size: 5, unit: ft }` or `{ size: 1.5, unit: m }`. `size` is a number > 0; `unit` is free text. `grid` MAY be set on `world` and on any location; a location without it takes its nearest ancestor's, then the world's. Consumers MAY use it to show distances and sizes.

**Orientation.** `orientation: { up: <n|e|s|w> }` says which compass direction is at the top of the drawings: the location's `shape`, and the map the author copied it from. The default is `n`. It is set on `world` or a location and inherited the same way as `grid`. Shapes are drawn as printed. A map with north on the left has `orientation: { up: e }`. All directions in the data stay true compass directions. Viewers SHOULD use `orientation` as the starting rotation of their map views.

**Origin.** `origin: { x, y }` places the top-left cell of `shape` on the parent's grid, counted in cells:
- The parent's grid is the parent's own `shape` grid if it has one, or an unbounded grid of the same scale otherwise.
- A location with `origin` MUST have the same `grid` and `orientation` as its parent.
- With origins, consumers can assemble the plan of a whole level from its rooms. Siblings' shapes MUST NOT overlap.

**Derived from shapes, never written:**

- **Direction of a side** (§6). When the side's location has a shape and the passage is in its legend, the direction comes from the passage's cells. A cell's **outer edges** are those whose neighbour is not part of the location: a space, a `#`, or beyond the drawn grid.
  - Exactly one outer edge: that is the side's direction, turned into a true compass direction through `orientation`.
  - Several (a cell in a corner, the end of a corridor): when both ends of the passage are placed on one grid (`origin`), the edge facing the other end's cell for the same passage is the door. Otherwise no direction can be derived.
  - None (a cell on the floor, such as a trapdoor): no direction can be derived.
  - When none can be derived, the side MUST state `direction`.
  - A passage drawn with several cells takes the edge they share.
- **Geometry of a passage.** When both ends' cells sit on one assembled grid and face each other across an edge, the passage is a door in that wall and has no length. Otherwise consumers can draw it between its cells; the route of a longer passage stays in its `description`. A hallway whose shape matters is a location with its own `shape`, not a passage.

## 6. Passages

A passage connects two locations, `a` and `b`, at any level, and is described once. Each end has its own **side**.

| Attribute | Value | Meaning |
| --- | --- | --- |
| `a`, `b` | location ids | The two ends. REQUIRED. MUST differ. |
| `nature` | string | What it is. Suggested: `door`, `gate`, `stairs`, `ladder`, `trapdoor`, `dumbwaiter`, `lift`, `shaft`, `tunnel`, `corridor`, `street`, `road`, `path`, `bridge`, `window`, `portal`. Viewers MAY pick an icon from it (stairs, ladder, lift, trapdoor for `up`/`down`). |
| `flow` | `both` (default), `a-to-b`, `b-to-a` | One-way for a drop or a slide |
| `closure` | `open` (default), `closed`, `locked`, `barred` | Initial state |
| `lock` | check | How to open it when locked |
| `key` | list of ids | What opens the lock: usually loot holding the key |
| `side_a`, `side_b` | side | How the passage looks from each end |

The passage's `description` says what the passage is ("a narrow, damp tunnel"). A side's `description` says how it goes from that end.

**More than two ends.** A passage always has two ends. Something that links three or more places (a crossroads, a hall of doors) is a small location with one passage to each place. When the places are stacked one above the other (a dumbwaiter serving three floors, a lift, a well), use one small location per stop: a passage from each place to its stop, and `up`/`down` passages from stop to stop. A single location for the whole shaft cannot say at which stop you are, so its exits would point the wrong way.

**Side attributes:**

| Attribute | Value | Meaning |
| --- | --- | --- |
| `direction` | `n`, `ne`, `e`, `se`, `s`, `sw`, `w`, `nw`, `up`, `down`, `in`, `out` | Where it leaves this end's location. Each side has its own. Use a compass direction when the exit is in a wall or edge (a door in the south wall), `up`/`down` for stairs, ladders and trapdoors, and `in`/`out` only when no compass direction applies. Optional when it can be derived from the location's `shape` (see below). |
| `label` | string | Detail or non-compass wording: "north wall, behind the tapestry", "following the river" |
| `description` | Markdown | What you see and experience starting from this end |
| `visibility` | `visible` (default), `hidden` | Hidden from this end only |
| `discovery` | check | How it is found from this end |
| `revealed_by` | `other-side` or an event id | What reveals a hidden side: opening it from the other end, or an event |

A hidden side with `revealed_by` and no `discovery` cannot be found by searching from that end: the trapdoor that only shows once opened from below.

**When `direction` is required.** It MAY be omitted on a side whose location has a `shape` with the passage in its `legend`, when a direction can be derived from the passage's cells (§5.3). A compass direction written anyway MUST match the derived one; `up` and `down` MAY always be written and take precedence (a door in the west wall that opens onto stairs going down). `direction` stays REQUIRED:
- for `up` and `down`, which a flat grid cannot show; the cell still shows where the stairs or trapdoor are;
- when the side's location has no `shape`, or the passage is not in its legend;
- when the passage's cell gives no single edge (a floor cell, or a corner whose other end is not placed on the same grid).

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

An **item entry** is `{ name, quantity?, catalog?, rarity?, value?, notes?, ext? }`; `notes` is Markdown for the DM. `quantity` defaults to 1. `rarity` is one of `common`, `uncommon`, `rare`, `very-rare`, `legendary`, `artifact`. `value` is free text ("50 gp").

### 8.3 clue

| Attribute | Value | Meaning |
| --- | --- | --- |
| `content` | Markdown | What is learned. REQUIRED. |
| `targets` | list of ids | What it points to: locations, NPCs, objects, events |

| `node` | id of a node | The scene where it is found (§9.3) |
| `leads_to` | list of node ids | The scenes it points to (§9.3) |

Clue targets form a graph of reasons to go somewhere, beside the graph of passages: `targets` points at things on the map, `leads_to` at scenes of the scenario.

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
| `mode` | `roll` (default), `sequence` | `roll`: roll the die. `sequence`: the entries happen in order, one each time, with no die. |
| `die` | `d<N>`, e.g. `d12` | REQUIRED when `mode` is `roll` |
| `when` | string | When to roll, or when the next entry happens: "each hour of travel", "each attempt to rest" |
| `entries` | list of `{ range?, text?, mob? }` | REQUIRED. `range` is an integer or `"<from>-<to>"`, REQUIRED when `mode` is `roll`; `mob` is the id of a mob, usually a template. |

### 8.9 service

| Attribute | Value | Meaning |
| --- | --- | --- |
| `offers` | list of `{ name, price?, catalog?, ext? }` | `price` is free text ("2 sp") |
| `hours` | string | When it is available |

## 9. Scenario

A world MAY describe its adventure beside its map, in the node-based style of scenario design described by Justin Alexander (*The Alexandrian*, "Node-Based Scenario Design"). The adventure is a set of **nodes**, the scenes the players can reach. **Clues** found in one node point to others. Nodes belong to **quests**, so a large campaign can be looked at one quest at a time.

The scenario and the map share their clues. A clue is a contained object (§8.3): it sits somewhere on the map, or in a node when it has no place, and it can lead to nodes.

### 9.1 quest

A quest is a storyline: the main plot, a side quest, one chapter of a campaign.

| Attribute | Value | Meaning |
| --- | --- | --- |
| `parent` | id of a quest | The larger quest it is part of. Absent for a top-level quest. |

A quest takes the shared attributes (§4); `description` says what it is about, `notes` how it can go. Quests have no place on the map.

### 9.2 node

A node is a scene of the adventure: a place to explore, a person to meet, an organisation to deal with, an event that happens.

| Attribute | Value | Meaning |
| --- | --- | --- |
| `parent` | id of a quest | The one quest it belongs to. REQUIRED. |
| `locations` | list of location ids | Where it takes place, if anywhere. |
| `start` | boolean, default `false` | The quest starts here. |
| `end` | boolean, default `false` | The quest ends here. |
| `proactive` | boolean, default `false` | It comes to the players (an ambush, a messenger): it needs no clue leading to it. |

A quest MAY have several starts and several ends. A node that is the start of one quest and the end of another is two nodes: going from one quest to the next is a clue from an end node of the first to a start node of the second. Whether a scene opens a side quest or continues the main one is the author's choice, made by the quest it is put in.

A node MAY contain clues and events that have no place on the map (§5.2).

### 9.3 Clues in the scenario

A clue leads to the nodes in its `leads_to`. The node where it is found is, in order:

1. its `node`;
2. the node it sits in, following `parent`;
3. the one node whose `locations` include the clue's location (for a clue on a passage: either end). When no node takes place there, the location's parent is tried, and so on up.

When step 3 finds several nodes, or none, the clue SHOULD have a `node`.

**The Three Clue Rule.** Players miss clues, misread them or ignore them, so a conclusion the adventure depends on needs more than one way to reach it. A node SHOULD have at least three clues leading to it, from other nodes. Quest starts and proactive nodes are exempt: the players do not need to find them.

Which clues the players found and which nodes they reached are play state (§1).

## 10. Serialization

The same model has two forms. Both are UTF-8.

| Form | Used for | Written by | Schema |
| --- | --- | --- | --- |
| Folder of YAML files | Authoring, Git history | People, or an editor | [`schema/file.schema.json`](schema/file.schema.json) |
| `world.json` | Exchange: what apps import | A converter. Not edited by hand. | [`schema/world.schema.json`](schema/world.schema.json) |

### 10.1 world.json

```json
{
  "format": "dungeon-maker",
  "version": "0.1",
  "world": { "title": "…", "system": "dnd5e", "description": "…",
             "grid": { "size": 5, "unit": "ft" }, "orientation": { "up": "n" } },
  "objects": [ { "id": "…", "type": "location", … }, … ]
}
```

`objects` is one flat list. Every contained object carries its `parent` id; there is no nesting.

### 10.2 YAML folder

- A file named `world.yaml` at the root of the folder holds `format`, `version` and `world`, as in `world.json`, without `objects`.
- Every other `*.yaml` file in the folder or its subfolders holds **one** object.
- One file per location, passage, npc and template is RECOMMENDED. Other objects SHOULD be nested in their parent's `contents` list. A nested object takes its parent from the object it is nested in and MUST NOT have a `parent` field.
- Any object MAY instead have its own file with a `parent` field.
- A quest file MAY nest its nodes and sub-quests in `contents`, and a node its clues and events.
- Folder and file names carry no meaning: the hierarchy comes from `parent` alone. Naming each file after its id is RECOMMENDED.
- Files MAY start with `# yaml-language-server: $schema=<path to file.schema.json>` for validation in editors.

Converting the folder to `world.json` means reading every file, lifting each nested object out of `contents` with its parent set, and listing everything in `objects`.

## 11. Validation

The JSON Schemas check the shape of each object. These rules need the whole world and are checked by a linter:

**Errors:**
1. Ids are unique.
2. Every referenced id exists: `parent`, `a`, `b`, `targets`, `from`, encounter `mob`, `key`, `revealed_by` (which is `other-side` or an event), `locations`, `node` and `leads_to`.
3. Exactly one location has no parent (the root); templates excepted. Every other object without a parent is a passage, a template or a top-level quest.
4. Parents follow §5.2, and no `parent` chain loops.
5. Passage ends are locations, and `a` ≠ `b`.
6. `from` points to a template of the same type; templates have no `parent` and no `from`.
7. Every glyph in a `shape` is `.`, `#`, a space, or a key of `legend`; `>` appears only at the start of a row. Every `legend` key is one character, not `.`, `#`, `>` or a space, and appears in `shape`. No two keys map to the same id.
8. Every `legend` id is a passage with this location as one end, or an object whose `parent` chain reaches this location.
9. A side's `direction` is present when §6 requires it. A compass `direction` that can also be derived from a shape agrees with it.
10. A location with `origin` has the same `grid` and `orientation` as its parent. Siblings' shapes do not overlap.
11. An `encounter-table` in `roll` mode has a `die` and a `range` on every entry.
12. In a hex shape, shifted and plain rows alternate. A placed hex shape puts its shifted rows on odd rows of its parent's grid, and the shapes placed under one parent use one kind of grid.
13. A node's `locations` are locations; a clue's `node` and `leads_to` are nodes.

**Warnings:**
1. A location that no passage reaches when its parent has `access: passages`.
2. A node with fewer than three clues leading to it from other nodes (the Three Clue Rule, §9.3), unless it is a quest start or proactive.
3. A creature, NPC or item name the consumer's catalog cannot resolve (checked by consumers).
4. A location with a `shape` that leaves one of its passages out of `legend`.
5. A clue with `leads_to` whose node cannot be settled (§9.3).
6. A quest with nodes of its own, none of them a start.

## 12. Open questions

- Key language: keys are English for interoperability; apps translate labels. Confirm.
- Catalog hint naming: which catalog prefixes to standardize (`srd-5.1`, `aidedd`…).
- Name of the format.
