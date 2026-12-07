# Bellhollow

The squad, duo, and solo match loads this hillside village. The duel yard is unchanged.

North is negative Z. The playable square is about 180 by 180 meters, clamped at 83 meters from the origin. The perimeter wall and that clamp stop Gale Leap and Rift Step from leaving.

## What a match uses

- Four squad yards: Orchard, Workshops, Gardens, Mill. Each has four spawn points, nearby cover, early chests, and two walkable exits. The yards do not have a straight sightline into each other.
- Sixteen loot piles in the yards, plus market, apothecary, cloister, tower, and canal piles. Chests, crystals, and plants use the existing tables. A chest marked for a higher bracket falls back to plants.
- Four loadout courtyards at (±40, ±40). The satchel lands in the nearest one that is still inside the veil, and moves to a remaining site if the ring leaves it behind.
- The veil starts at 120 meters, waits 40 seconds, then closes through 86, 58, 36, and 20. The last circle recenters on one of five inner courtyards. Timing lives in `BALANCE.zone`.
- Stone, timber, and frames stop bolts. Glass, leaves, cloth, and the canal do not. Roofs are visual. Galleries, the bell-tower balcony, the market balcony, and the mill loft are the upper floors, reached by 0.3 meter stairs.

## Checks

A simulation of all sixteen fighters for two seconds cost 28.3 ms on this machine, about 0.24 ms per frame. That is the gameplay step, not the GPU. The village is 260 pieces drawn as twelve instanced batches.

Screenshots from headless Chrome (SwiftShader, not a desktop GPU) are in this folder: overhead, orchard, and cloister. SwiftShader could not produce a trustworthy frame time, so none is reported.

## Limits

The kit is built in code from the same boxes the collision uses, so the art and the walls cannot drift. It is not a sculpted Blender set, and it is plainer than the painted plan. There is no separate network session in this project: every fighter in a match shares one simulation, which is what keeps collision identical between them.
