# Bellhollow Inn heroes

Judge at about 4 m. A hero is a mid-poly profile: a bevel, then weighted normals, with albedo (sRGB, no baked light), roughness (non-color, varied across the surface), and an OpenGL normal (non-color, Y+). A box, a flat skin, and a grayscale atlas tint are blockout. Metallic stays 0 on stone and oak. Iron is 0 or 1, not a fraction. Bloom stays at 0.86 until a surface is actually bright.

The rooms, the stair, and the doors are `THREE-BROOMSTICKS.md`. This file is the hero method only. Footprint x 8–22, z 6–20. North is −Z. GROUND=2.35, STOREY=3.125. Spawn (5.8, 13.2), yaw π. The fight lane stops in front of the east hearth, as that plan says.

The porch knees shipped in `porch_knee`. Each is one octagon sweep, 14 cm across, from the octagon post at (6.45, 11.2) and (6.45, 14.8) to the wall at x 7.9. The bow is 0.38 m. A 0.14 m bow still read as a straight stick at the door. Posts stay those octagons. No second post. Copy this sweep, not a box, when a later brace uses the same family.

## 1. Street door

**Hold** the arch and the leaf. The head is one shell from the spring into the crown, the voussoir ring is one piece against that head, and the leaf follows the inner arch as four boards. Hinge lumps stay on one jamb, the latch on the other. Door center stays (8.203, 13). The opening under the arch stays clear: no rail across the spring.

The street frame is the pointed truss in `entrance`: rafters from z 11.15 and 14.85 up to a peak at (6.12, 13), a collar above the crown, and a broom in that opening. Feet stay outside the door. Do not lay those timbers back across the plaster.

The threshold still fails. `bay_step` is two boxes, not a dish, and `foundation()` adds a timber pad through the opening. If it is touched: one worn stone, hollowed in the middle, on the existing step at (7.55, 13), with a small bevel on the nosing and the same three maps as the wall stone. No plinths in front. No second pad. Spawn stays where it is.

## 2. Street windows, z = 8 and z = 17

At 4 m the player names two lit panes under a round head, with a shelf under them. One yellow rectangle fails. Cloth does not cross the glass.

The ground pair (`bay_win_inn`) is the hero. The head already arches into the jambs; leave that arch. Replace the box stiles, rails, mullion, and sill. Each sash is one rebated oak section around the pane: a flat street face, a glass rebate, a small bead on the room side. The mullion is that section once, about 5 cm, between the panes. The sill is one piece with a rounded nosing and a drip, still about 10 cm proud of the street face. Diamond cames stay the thin diagonals, about 1 cm, darker than the glass. Do not bring back the rod grid, and do not turn on `bay_windows`.

The teal gathers already sit at the jambs. Leave the middle bare. If a gather reads as a sheet, take `bay_drape_teal` off these two openings. No second curtain, and none in the passage.

Maps: oak albedo, roughness, OpenGL normal on the sash, mullion, and sill. Glass stays dim (emissive 0.22, opacity 0.55) so the lead wins. Do not brighten it.

Do not move: centers (8.203, 8) and (8.203, 17), sill +1.08, spring +2.16, crown +2.86, half-width 0.78. The loft pair keeps those centers and gets this section only after the ground pair passes.

## 3. Upper-floor street braces

At 4 m a brace is one crooked timber, or it is absent. A straight bar across the plaster fails.

`street_braces` was taken off the walls. The six sweeps read as wooden bars laid over the limewash. The half-timber posts and plates stay. Do not call `street_braces` again. Do not straighten the lintels, the gable, or the ceiling beams. No new posts.

The porch knees stay. They are the curved timbers at the door, not bars on the wall.

## 4. Ground-storey stone

At 4 m the street wall is grey courses that touch, with mortar as a dark joint, a few stones proud, and quoins turning the corner. Crates fail. Plaster fails.

`stone_base` already lays courses that meet, from the ground to the jetty, with a stone proud about 2.5 cm on every seventh. Keep that meeting. Bevel the arrises (a few millimetres), then weighted normals, so the light breaks on the edge. Mortar stays in the albedo. The normal carries the tooth the bevel does not. Quoins stay long, then short, at the four corners, with the same bevel. Judge the west face first.

Do not go back to one flat skin. Do not open gaps and glue separated blocks onto the plaster. Do not run this stone up over the limewash.

Maps: stone albedo (sRGB, mid grey under `#8e8a84`, mortar darker), roughness, OpenGL normal. Metallic 0.

Do not move the footprint, the 0.406 m wall, or the opening cuts. The voussoir ring stays with the door.

## 5. Taproom counter, beams, hearth

**Hold.** The longbar already has one nosing (flat top, quarter-round, return) and recessed panels on `__recess`. The four cross beams are already one swept timber each: chamfered section, deeper at the wall, lower at mid-span. The south wall already has a stone breast, firebox, mantel, and shaft. Leave all three. Do not restack boxes on them.

Wainscot is the soot panel and the chair rail. Above that rail the public room is `bay_inn__teal` (`#3e5c66`), on the room face only. The street plaster stays limewash. No vertical stile every 0.42 m. The kettle sits beside the breast at (16.45, 18.55), not in the mouth. The fireside settle sits west of the mouth at (13.05, 18.45), so the fire reads from the room.

Do not move the longbar at (11.45, 10.973), the beam lines z 11.2, 13.55, 15.7, 17.85, or the hearth at x 15.15. Clearance under the beam at z 13.55 stays above 2.2 m. The staff aisle stays.

## Stop-list

- Do not move the sandbox spawn. It is (5.8, 13.2), yaw π.
- Do not add an innkeeper, a bartender, or any figure behind the counter.
- Do not cover the combat lane, x 8.90–21.20, z 12.55–13.45. A chest-high shot at (14, 13) stays clear. A walk from (9.4, 13) still passes x 16.
- Do not add an amber fill that is not on a fixture.
- Do not retune bloom to hide a flat mesh. The threshold stays 0.86 until a surface is actually bright.
