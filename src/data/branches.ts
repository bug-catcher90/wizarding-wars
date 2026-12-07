import { BALANCE } from './balance'

export type TalentBranch = 'combat' | 'survival' | 'teamwork'

export type BranchTalent = {
  id: string
  name: string
  branch: TalentBranch
  /** Starter is available at level 1. The alternative unlocks later. */
  starter: boolean
  level: number
  blurb: string
  effect: string
}

export const BRANCHES: { id: TalentBranch; name: string; blurb: string }[] = [
  { id: 'combat', name: 'Combat', blurb: 'What the wand does when the duel starts.' },
  { id: 'survival', name: 'Survival', blurb: 'How you stay in the courtyard.' },
  { id: 'teamwork', name: 'Teamwork', blurb: 'What you do for the other three.' },
]

export const BRANCH_TALENTS: BranchTalent[] = [
  {
    id: 'steady-hand',
    name: 'Steady Hand',
    branch: 'combat',
    starter: true,
    level: 1,
    blurb: 'The basic bolt flies faster.',
    effect: 'Basic bolt projectile speed +20%.',
  },
  {
    id: 'elementalist',
    name: 'Elementalist',
    branch: 'combat',
    starter: false,
    level: BALANCE.talents.alternativeLevel.combat,
    blurb: 'Two elements in a short span return a charge.',
    effect: 'Damaging an enemy with two different attack elements within 4 seconds restores one attack charge. 8-second cooldown. Once per sequence.',
  },
  {
    id: 'field-medic',
    name: 'Field Medic',
    branch: 'survival',
    starter: true,
    level: 1,
    blurb: 'A draught goes down faster.',
    effect: 'Healing-potion duration reduced by 25%.',
  },
  {
    id: 'escape-artist',
    name: 'Escape Artist',
    branch: 'survival',
    starter: false,
    level: BALANCE.talents.alternativeLevel.survival,
    blurb: 'A broken ward is a reason to move.',
    effect: 'After the ward breaks from damage, gain 10% speed for 2 seconds. 15-second cooldown.',
  },
  {
    id: 'rescuer',
    name: 'Rescuer',
    branch: 'teamwork',
    starter: true,
    level: 1,
    blurb: 'You get a teammate back on their feet sooner.',
    effect: 'Revive duration reduced by 20%.',
  },
  {
    id: 'trapper',
    name: 'Trapper',
    branch: 'teamwork',
    starter: false,
    level: BALANCE.talents.alternativeLevel.teamwork,
    blurb: 'Your traps are quicker, and you do not lose sight of them.',
    effect: 'Placement duration reduced by 30%. Your traps stay visible through walls.',
  },
]

export const TALENT_BY_ID = Object.fromEntries(BRANCH_TALENTS.map((t) => [t.id, t])) as Record<string, BranchTalent>

export const BRANCH_IDS = new Set(BRANCH_TALENTS.map((t) => t.id))
