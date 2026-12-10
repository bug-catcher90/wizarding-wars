# Three Broomsticks plan

This replaces the two-storey loft. The walk in the reference frames is the building. North is −Z. The footprint stays x 8–22, z 6–20. One `bay_inn` mesh. Collision stays on the solids in `src/data/valley.ts`. No innkeeper, no patrons.

Enter from the west door facing east. Left is north. Ahead is east. Right is south.

## Floors

Ground floor y is the inn floor, 2.35. Storey is 3.125.

| Floor | Walkable y | What it is |
| --- | --- | --- |
| Ground | 2.35 | Taproom, bar, hearth bay, side room |
| Gallery | 5.475 | Open well over the taproom, stained glass, stair continues |
| Attic | 8.60 | Landing under the roof, rail looking down, closed door at the end of the stair |
| Roof | above 8.60 | The gable. Ridge high enough that a 1.8 m body has 2.2 m clear on the attic landing |

`house('inn', ...)` goes to 3 floors. The ceiling cap moves up with it. The blender shell grows to the same eaves and ridge. The old loft bedrooms, the gallery wall at z 13.42, and the pier at x 15 come out.

## Ground

Street door stays `inn:w:0:13.0` at x 8.203, z 13. Arch half 0.78, crown +2.64. Spawn stays (5.8, 13.2), yaw π.

**Stair.** Public dogleg in the north-west corner, `wellAgainst(foot, 'w', 'n')`. That well is x 8.92–11.32, z 6.92–10.66. The mouth opens south into the room. A second dogleg in the same shaft starts at the gallery and arrives at the attic. Both flights are real `StairPlan`s so the climb test walks them. The apron in front of the mouth stays empty: x 8.90–11.50, z 10.70–12.50.

**Bar.** East of the stair, on the north side of the room. Customer face looks south. Staff aisle between the bar's north face and the service wall is greater than 1.0 m and less than 1.45 m. The bar does not enter the stair apron or the fight lane.

**Service room.** North of the bar, east of the stair, against the north wall. One door from the aisle. The keeper still reaches it from the counter without crossing the fight lane. The hatch, if it stays, keeps its rule: a chest shot passes, a body and a low shot stop.

**Hearth bay.** The east wall opposite the street door. Opening from the taproom around x 18.2, the breast on the inner east face, the mouth centered on z 13. Stone floor only inside the bay. Timber posts either side of the opening. Nothing sits in the mouth.

**Side room.** South of the hearth bay, open to the taproom so (14, 16) stays clear floor. The yard door moves here: east wall, centered near z 17.6, opening onto the east yard. The privy stays (27.05, 8.7), hinge x greater than 24.

**Fight lane.** x 8.90–17.60, z 12.55–13.45, empty from floor+0.4 to floor+1.5. A walk from (9.4, 13) reaches x greater than 16 and stops before the hearth. Chest shots at z 13 pass for x in 9.2, 12, 14, 16. The market chest at (14, 16) does not move.

**Breach.** Leaves the hearth. A spell slot on the east wall, beside the yard door, still passes a chest shot and stops a body. The cool light `#9eb4c8` moves with it, distance under 8.

## Gallery

Floor at 5.475. A void over the taproom, about x 12.2–18.2, z 11.2–16.2, plus the stair shaft. A rail around the void stops a body. A chest shot across the void passes. The long stained-glass wall is the west (street) wall of this floor. The stair from the ground arrives on the north side of this floor, and the upper flight leaves from there.

## Attic

Floor at 8.60. The same shaft continues. A rail looks down through the gallery. The upper flight ends at a shut wooden door. Nothing playable is behind that door. The roof springs from the eaves and the ridge clears a standing body on this landing.

## What stays

- Spawn (5.8, 13.2), yaw π, within 2.4 m of (8, 13).
- One `bay_inn`.
- Body radius 0.3. Eye 1.62.
- Privy in the east yard.
- Door-frame test: the frame covers the opening the leaf does not. No bar across an arch.
- Apothecary stair. Do not retune it.
- Bloom threshold 0.86. No extra amber fills.

## Tests

Rewrite the inn assertions to the numbers above. A route that the new building broke on purpose gets a new assertion that fails if the new walk is blocked. Do not delete a check and call the suite green. Do not keep an assertion that demands the east door at z 13, the south hearth, the bedroom doors, or the north-east well.

## Build order

1. **Shell.** This plan as boxes: three floors, the well, both flights, the hearth bay, the moved yard door, the gallery void and rails. Walk it in `#sandbox` from the street door to the fire, up to the gallery, up to the attic door, and look down through both rails. Cache-bust `BAY_FILE`. Heroes wait.
2. **Facade.** Stone on the ground storey. One jetty plate. Timber posts only above it, with a sill and a head, not a grid of loose rails. The porch is two posts, the beam they carry, and a knee from each post to the wall. This inn is not named the Three Broomsticks. No lettering on the door. No timber that does not meet another member.
3. **Hearth.** Brick opening, molded mantel, crest panel. One mesh, judged at about 4 m.
4. **Gallery and stair.** Stained-glass run, turned balusters, rugs on the rail.
5. **Dressing.** Bar stock, tables, round barrels, the stone apron. No people.
