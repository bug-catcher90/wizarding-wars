# Inn — interior design

Room graph and metres: [THREE-BROOMSTICKS.md](./THREE-BROOMSTICKS.md), [as-built.md](./as-built.md). Prop heroes: [HEROES.md](./HEROES.md). Concept: `inn-art-bar.jpg`, `inn-art-hearth.jpg`, `inn-art-kitchen.jpg`, `concept/04-bar-ref.jpg`, `concept/05-hearth-ref.jpg`.

## Design of the space

West door entry → public room. Bar on the left as you enter, hearth ahead, fight lane clear in front of the hearth. Kitchen through service door; gallery above with private chambers; east-yard privy. No innkeeper NPC required for the shell pass.

## Elements (summary)

| Zone | Notes | Code |
| --- | --- | --- |
| Public bar / aisle | Stocked counter, stools, clear aisle | `furnishInn` |
| Hearth bay | Breast, settle, kettle clear of mouth | shell + props |
| Kitchen / larder | Prep table, cookfire family | |
| Gallery / chambers | Beds, curtains, wash | |
| Privy | East yard | |

Door lanes, stair dogleg, and fight lane stay frozen in tests (`innProduction`, `stairWalk`, `bay`). Prefer named `bay_*` heroes over anonymous boxes.
