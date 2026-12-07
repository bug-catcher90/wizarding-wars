export const ARRIVE_EVERY_MS = 1400
export const HOLD_AFTER_EIGHTH_MS = 10_000
export const LAUNCH_COUNTDOWN_MS = 10_000
export const LOBBY_CAP = 16

export type MatchKind = 'solos' | 'duos' | 'squads'

/** Countdown begins at a full lobby, or once more than eight have waited ten seconds past the eighth arrival. */
export function shouldLaunch(arrived: number, msSinceEighth: number | null, cap = LOBBY_CAP) {
  if (arrived >= cap) return true
  return arrived > 8 && msSinceEighth != null && msSinceEighth >= HOLD_AFTER_EIGHTH_MS
}

export type QueueClock = {
  arrived: number
  lastArrivalAt: number
  eighthAt: number | null
  countdownEndsAt: number | null
}

/** One student at a time. A stalled frame does not dump the rest of the courtyard in at once. */
export function stepQueue(clock: QueueClock, now: number): QueueClock & { launch: boolean } {
  let { arrived, lastArrivalAt, eighthAt, countdownEndsAt } = clock
  if (arrived < LOBBY_CAP && now - lastArrivalAt >= ARRIVE_EVERY_MS) {
    arrived += 1
    lastArrivalAt = now
    if (arrived === 8 && eighthAt == null) eighthAt = now
  }
  const sinceEighth = eighthAt == null ? null : now - eighthAt
  if (countdownEndsAt == null && shouldLaunch(arrived, sinceEighth)) countdownEndsAt = now + LAUNCH_COUNTDOWN_MS
  return {
    arrived,
    lastArrivalAt,
    eighthAt,
    countdownEndsAt,
    launch: countdownEndsAt != null && now >= countdownEndsAt,
  }
}

export function sidePlan(kind: MatchKind, players: number) {
  const squadSize = kind === 'solos' ? 1 : kind === 'duos' ? 2 : 4
  const maxTeams = kind === 'solos' ? 16 : kind === 'duos' ? 8 : 4
  const count = Math.min(LOBBY_CAP, Math.max(1, Math.round(players)))
  const teamCount = Math.min(maxTeams, Math.ceil(count / squadSize))
  const sides = Array.from({ length: count }, (_, i) => Math.min(teamCount - 1, Math.floor(i / squadSize)))
  return { squadSize, teamCount, sides }
}
