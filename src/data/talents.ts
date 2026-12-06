/** Conservatory talents. Recorded on the profile; they do not yet change a match. */

export type TalentCategoryId = 'duelcraft' | 'warding' | 'charms' | 'veilcraft' | 'fieldcraft'

export type Talent = {
  id: string
  name: string
  blurb: string
  category: TalentCategoryId
  tree: string
  /** 0 is the root of the tree, 3 is the crown. */
  row: number
  level: number
  requires: string[]
}

export type TalentTree = { id: string; name: string; blurb: string }

export type TalentCategory = {
  id: TalentCategoryId
  name: string
  blurb: string
  trees: TalentTree[]
}

export const TALENT_CATEGORIES: TalentCategory[] = [
  {
    id: 'duelcraft',
    name: 'Duelcraft',
    blurb: 'How a wand speaks in anger. Three schools of the Conservatory’s fighting floor.',
    trees: [
      { id: 'emberline', name: 'Emberline', blurb: 'Fire that starts as a spark and ends as a storm.' },
      { id: 'frostbind', name: 'Frostbind', blurb: 'Ice that holds, then breaks, then does not thaw.' },
      { id: 'stormcall', name: 'Stormcall', blurb: 'Lightning taught to choose a target.' },
    ],
  },
  {
    id: 'warding',
    name: 'Warding',
    blurb: 'What stands between a wizard and the next bolt.',
    trees: [
      { id: 'aegis', name: 'Aegis', blurb: 'A veil, then a wall, then a law.' },
      { id: 'mending', name: 'Mending', blurb: 'The body remembers how it was.' },
      { id: 'fortitude', name: 'Fortitude', blurb: 'Take the hit. Stay standing.' },
    ],
  },
  {
    id: 'charms',
    name: 'Charms',
    blurb: 'Work that is not a duel and still decides one.',
    trees: [
      { id: 'binding', name: 'Binding', blurb: 'Hold a rival still long enough to matter.' },
      { id: 'craft', name: 'Craft', blurb: 'Kits, draughts and the things a field wizard carries.' },
      { id: 'lore', name: 'Lore', blurb: 'See more of a fight than the fight shows.' },
    ],
  },
  {
    id: 'veilcraft',
    name: 'Veilcraft',
    blurb: 'The Conservatory’s older lessons, from the other side of the Wardstone.',
    trees: [
      { id: 'rift', name: 'Rift', blurb: 'Step where the air is thin.' },
      { id: 'bloodline', name: 'Bloodline', blurb: 'What the house already knows.' },
      { id: 'relics', name: 'Relics', blurb: 'Borrowed power, paid for later.' },
    ],
  },
  {
    id: 'fieldcraft',
    name: 'Fieldcraft',
    blurb: 'How a wizard moves through a collapsing ring.',
    trees: [
      { id: 'footwork', name: 'Footwork', blurb: 'Be where the bolt is not.' },
      { id: 'hunt', name: 'Hunt', blurb: 'Find them first.' },
      { id: 'presence', name: 'Presence', blurb: 'The ring notices who you are.' },
    ],
  },
]

const LEVELS = [1, 4, 8, 14]

function branch(
  category: TalentCategoryId,
  tree: string,
  nodes: [string, string, string][],
): Talent[] {
  return nodes.map(([slug, name, blurb], row) => {
    const id = `${tree}-${slug}`
    const prev = row === 0 ? [] : [`${tree}-${nodes[row - 1][0]}`]
    return { id, name, blurb, category, tree, row, level: LEVELS[row] ?? 1, requires: prev }
  })
}

export const TALENTS: Talent[] = [
  ...branch('duelcraft', 'emberline', [
    ['spark', 'Cinder Spark', 'The first ember at the wand-tip hits a little harder.'],
    ['ribbon', 'Ember Ribbon', 'A searing line that follows the last spark.'],
    ['burst', 'Cinderburst', 'The ground under a rival remembers fire.'],
    ['inferno', 'Inferno', 'Your fire outlasts their ward.'],
  ]),
  ...branch('duelcraft', 'frostbind', [
    ['rime', 'Rime', 'A touch of ice that slows a step.'],
    ['shackle', 'Ice Shackle', 'Feet that will not lift.'],
    ['shatter', 'Shatter', 'What you froze, you may break.'],
    ['permafrost', 'Permafrost', 'Ice that does not wait to thaw.'],
  ]),
  ...branch('duelcraft', 'stormcall', [
    ['arc', 'Spark Arc', 'Lightning that prefers a nearby rival.'],
    ['chain', 'Chain', 'The bolt looks for a second desk.'],
    ['tempest', 'Tempest', 'A short storm, centred on you.'],
    ['thunderhead', 'Thunderhead', 'The next bolt arrives as if it had already left.'],
  ]),
  ...branch('warding', 'aegis', [
    ['veil', 'Aegis Veil', 'A golden film that drinks a bolt.'],
    ['bastion', 'Bastion', 'The veil thickens while you stand still.'],
    ['reflect', 'Reflect', 'A fraction of what you catch goes back.'],
    ['sanctum', 'Sanctum', 'For a breath, nothing passes.'],
  ]),
  ...branch('warding', 'mending', [
    ['second-wind', 'Second Wind', 'Stamina returns a little faster out of a fight.'],
    ['mend', 'Mend', 'A charm that closes a shallow cut.'],
    ['rally', 'Rally', 'Allies near you recover with you.'],
    ['phoenix', 'Phoenix', 'Once a match, stand up when you should not.'],
  ]),
  ...branch('warding', 'fortitude', [
    ['brace', 'Brace', 'The first hit of a volley lands softer.'],
    ['iron-will', 'Iron Will', 'Control charms fade faster on you.'],
    ['stalwart', 'Stalwart', 'You keep your feet through a shove.'],
    ['unbroken', 'Unbroken', 'Below a third of health, you refuse to fall quickly.'],
  ]),
  ...branch('charms', 'binding', [
    ['tether', 'Tether', 'A thread that tugs a rival a step closer.'],
    ['well', 'Gravity Well', 'A mark that pulls, then holds.'],
    ['stasis', 'Stasis', 'A rival locked in a breath of still air.'],
    ['dominion', 'Dominion', 'The hold lasts long enough to end it.'],
  ]),
  ...branch('charms', 'craft', [
    ['kit', 'Field Kit', 'You start a match with one extra draught.'],
    ['alchemist', 'Alchemist', 'Brewed things last a little longer.'],
    ['wardsmith', 'Wardsmith', 'Traps you set take a second look to notice.'],
    ['artificer', 'Artificer', 'A second trinket slot on the belt.'],
  ]),
  ...branch('charms', 'lore', [
    ['keen-eye', 'Keen Eye', 'Rivals behind cover show a faint outline.'],
    ['scholar', 'Scholar', 'You read a ward before you walk into it.'],
    ['archivist', 'Archivist', 'Looted pages teach you a little more.'],
    ['seer', 'Seer', 'A heartbeat’s warning before a bolt leaves a wand.'],
  ]),
  ...branch('veilcraft', 'rift', [
    ['glimpse', 'Glimpse', 'See a step through the veil, then take it.'],
    ['step', 'Rift Step', 'A short blink in the direction you look.'],
    ['unfold', 'Unfold', 'Leave a shimmer where you were.'],
    ['transcend', 'Transcend', 'For a breath you are not quite here.'],
  ]),
  ...branch('veilcraft', 'bloodline', [
    ['echo', 'Echo', 'Your house’s colour sits a little stronger on the robe.'],
    ['ancestor', 'Ancestor', 'A charm the house already knew, a little cheaper.'],
    ['pact', 'Pact', 'Spend health to finish a spell that would have failed.'],
    ['legacy', 'Legacy', 'The house answers once when you would fall.'],
  ]),
  ...branch('veilcraft', 'relics', [
    ['charm', 'Charmstone', 'A pocket relic that stores one extra cast.'],
    ['reliquary', 'Reliquary', 'Relics you carry hum louder near the Wardstone.'],
    ['artifact', 'Artifact', 'One relic may be used twice before it sleeps.'],
    ['mythic', 'Mythic', 'A relic’s cooldown no longer quite applies to you.'],
  ]),
  ...branch('fieldcraft', 'footwork', [
    ['dash', 'Dash', 'A short burst in the direction you run.'],
    ['weave', 'Weave', 'Strafe without losing your aim as much.'],
    ['ghost-step', 'Ghost Step', 'After a dodge, the next step leaves no sound.'],
    ['untouchable', 'Untouchable', 'A dodge that starts later still completes.'],
  ]),
  ...branch('fieldcraft', 'hunt', [
    ['mark', 'Mark', 'A rival you hit stays faintly visible.'],
    ['track', 'Track', 'Footsteps linger on stone a little longer.'],
    ['ambush', 'Ambush', 'The first spell from cover hits harder.'],
    ['apex', 'Apex', 'A marked rival cannot quite hide from you.'],
  ]),
  ...branch('fieldcraft', 'presence', [
    ['command', 'Command', 'Allies near you move a little quicker.'],
    ['cry', 'Rally Cry', 'A shout that lifts stamina around you.'],
    ['aura', 'Aura', 'Your house colour is a small ward for those beside you.'],
    ['sovereign', 'Sovereign', 'The ring treats you as the one to watch.'],
  ]),
]

export const TALENT_BY_ID = Object.fromEntries(TALENTS.map((t) => [t.id, t])) as Record<string, Talent>

export const TALENTS_BY_CATEGORY = TALENT_CATEGORIES.reduce(
  (acc, cat) => {
    acc[cat.id] = TALENTS.filter((t) => t.category === cat.id)
    return acc
  },
  {} as Record<TalentCategoryId, Talent[]>,
)

/** XP needed to leave this Conservatory year. */
export function xpToNext(level: number) {
  return 80 + level * 40
}

export const MAX_LEVEL = 40

export function talentPointsOf(level: number, unlocked: Record<string, boolean>) {
  return Math.max(0, level - Object.keys(unlocked).filter((id) => unlocked[id] && TALENT_BY_ID[id]).length)
}

export function canUnlock(talent: Talent, level: number, unlocked: Record<string, boolean>, points: number) {
  if (unlocked[talent.id]) return false
  if (points < 1) return false
  if (level < talent.level) return false
  return talent.requires.every((id) => unlocked[id])
}

export function matchXp(won: boolean, kills: number) {
  return (won ? 120 : 45) + Math.max(0, kills) * 15
}
