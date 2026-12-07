export type CastAnim = 'spell1' | 'spell2' | 'spell3' | 'levioso' | 'descendo'

const LIFT = new Set(['skybind', 'gale-leap'])
const SLAM = new Set(['downfall'])
const FLICK: CastAnim[] = ['spell1', 'spell2', 'spell3']

/** Where in the gesture the wand finishes the strike and the blast should leave. */
const RELEASE: Record<CastAnim, number> = {
  spell1: 0.44,
  spell2: 0.44,
  spell3: 0.43,
  levioso: 0.46,
  descendo: 0.48,
}

export function castRelease(anim: CastAnim) {
  return RELEASE[anim]
}

/** Which wand gesture plays for this cast. Rapid shots cycle the three attack flicks. */
export function castGesture(id: string, opts: { basic: boolean; rapid: boolean; rapidIndex: number }): CastAnim {
  if (LIFT.has(id)) return 'levioso'
  if (SLAM.has(id)) return 'descendo'
  if (opts.basic) return 'spell3'
  if (opts.rapid) return FLICK[opts.rapidIndex % FLICK.length]
  return 'spell1'
}

/** How long the gesture should take so the body finishes with the shot cycle. */
export function gestureDuration(spec: { auto?: boolean; windup: number; recovery: number; interval?: number; charge?: number }): number {
  if (spec.auto) return Math.max(0.08, spec.interval ?? 0.1)
  if ((spec.charge ?? 0) > 0) return (spec.charge ?? 0) + spec.recovery
  return Math.max(0.08, spec.windup + (spec.recovery || spec.interval || 0.2))
}
