# Bellhollow vernacular — visual style bible

**Authority for every building.** Pack EXTERIOR/INTERIOR docs refine a lot; they do **not** replace this. If a shell still reads as axis-aligned flat boxes from the street, it has failed this doc.

Source: project art direction (Hogsmeade-mapped Bellhollow), locked from shared style brief.

## Style & era

Whimsical **19th-century Scottish Highlands** vernacular blended with **medieval Tudor** and **Gothic revival** details. Heavily weathered, artisanal, **lived-in fantasy village** aesthetic (modeled after Hogwarts Legacy *environment art language* — **original meshes only**, never ripped HL assets).

## Proportions & silhouettes

- Asymmetric, **top-heavy**, slightly **crooked**
- Leaning walls, **sagged** rooflines
- **Jettied** upper storeys overhanging narrow cobble streets
- Tightly packed, **irregular** footprints (not perfect rectangles when the plan allows chamfers / bows)

**Fail if:** stacked axis-aligned boxes, flat unjettied street wall, perfectly straight ridge.

## Roofs & chimneys

- Steeply pitched, **multi-gabled**
- Heavy uneven **slate** (or thick mossy thatch where specified)
- Crooked stone chimney stacks, mismatched terracotta pots
- Ornate dormers, deeply overhanging timber eaves
- Moss patches and sagging ridge segments

## Materials & textures

| Zone | Material |
| --- | --- |
| Lower | Rough-hewn irregular Scottish **fieldstone**; weathered **limewash** plaster |
| Upper | Dark aged **half-timber** + warped clapboard / plaster panels |
| Wear | Mossy crevices, water staining, chipped plaster, soot |

Maps live in `ValleyMesh` (stone / slate / plaster / timber). Flat single-tint slabs without maps are not acceptance.

## Storefronts & windows

- Ground: ornate **bowed** wooden shopfront bays
- **Leaded** multi-pane glass (diamond or small square muntins), warm amber interior spill
- Heavy plank doors, wrought-iron strap hinges / studs / knockers
- **Door mesh aperture must stay empty** — hinged leaf owns the clear (no paint/timber plug)

## Signage & exterior props

- Wrought-iron brackets + hand-painted hanging signs
- Street dress: barrels, crates, lanterns, **climbing ivy**, potted herbs, stone steps
- Plants are part of the vernacular, not optional garnish when the concept shows them

## Color & lighting

- Earthy base: slate grays, muted browns, mossy greens, warm ochre/cream plaster
- Jewel shopfront paint: deep burgundy / forest green / **navy**
- Warm tungsten / candle spill from windows

## Interior consistency (hard)

A building’s **storey count, stairs, and room program in PLAN.md must match what ships in game**.

| Rule | |
| --- | --- |
| Floors | If PLAN says 2 storeys, loft floor + **visible climbable stairs** + loft furnish exist |
| Purpose | Furnish matches building use (wand shop → wand-box walls, not potion bottles) |
| Concept | Pack `concept/` stills drive heroes; placeholders are labeled as such in INTERIOR.md |
| Door lanes | Keep-outs in PLAN are empty of solids from floor+0.4 to floor+1.5 |
| Measure | Agents check PLAN measures before placing heroes; if it won’t fit, change PLAN + tests together — do not silently omit stairs or walls |

## Agent checklist (every exterior / interior pass)

1. Re-read this file + the building’s PLAN + concept captions.
2. Street still at ~12 m: silhouette / materials / shopfront vs this bible.
3. Enter every ground door; climb to every storey listed in PLAN.
4. Interior still vs primary concept — purpose-aligned props only.
5. Update INTERIOR/EXTERIOR status honestly (placeholder vs hero vs accepted).

## Related

- Map: [VILLAGE-MAP.md](./VILLAGE-MAP.md)
- Pack standard: [BUILDING-PIPELINE.md](./BUILDING-PIPELINE.md)
- Current focus: [NEXT.md](./NEXT.md)
