import type { ReactNode } from 'react'

export function HudBack({ children }: { children: ReactNode }) {
  return <div className="hud-back-row">{children}</div>
}

/** Hogwarts Legacy prompt: a round button mark and the words, with no box. */
export function PromptBtn({
  children,
  onClick,
  glyph = 'back',
}: {
  children: ReactNode
  onClick: () => void
  glyph?: 'back' | 'reset'
}) {
  return (
    <button type="button" className="prompt-btn" onClick={onClick}>
      <svg className="prompt-glyph" viewBox="0 0 32 32" aria-hidden="true">
        <circle cx="16" cy="16" r="12.5" />
        {glyph === 'reset' ? <path d="M11 11l10 10M21 11L11 21" /> : <circle cx="16" cy="16" r="4.5" />}
      </svg>
      {children}
    </button>
  )
}

export function HudBtn({
  children,
  onClick,
  kind = 'back',
}: {
  children: ReactNode
  onClick: () => void
  kind?: 'back' | 'ghost'
}) {
  return (
    <button type="button" className={`hud-back ${kind === 'ghost' ? 'ghost' : ''}`} onClick={onClick}>
      {children}
    </button>
  )
}

export function StatIcon({ kind }: { kind: 'health' | 'defence' | 'offence' | 'gold' | 'speed' }) {
  if (kind === 'health') {
    return (
      <svg className="stat-icon health" viewBox="0 0 32 32" aria-hidden="true">
        <circle cx="16" cy="16" r="13" />
        <path d="M16 9v14M9 16h14" />
      </svg>
    )
  }
  if (kind === 'defence') {
    return (
      <svg className="stat-icon defence" viewBox="0 0 32 32" aria-hidden="true">
        <path d="M16 4l11 5v8c0 7-5 11-11 13C10 28 5 24 5 17V9z" />
      </svg>
    )
  }
  if (kind === 'offence') {
    return (
      <svg className="stat-icon offence" viewBox="0 0 32 32" aria-hidden="true">
        <path d="M16 3l3 9 9 1-7 6 2 10-7-5-7 5 2-10-7-6 9-1z" />
      </svg>
    )
  }
  if (kind === 'speed') {
    return (
      <svg className="stat-icon speed" viewBox="0 0 32 32" aria-hidden="true">
        <path d="M6 22c6-2 10-8 20-10M8 26c5-1 8-5 16-7" />
      </svg>
    )
  }
  return (
    <svg className="stat-icon gold" viewBox="0 0 32 32" aria-hidden="true">
      <circle cx="16" cy="16" r="12" />
      <circle cx="16" cy="16" r="7" />
    </svg>
  )
}

export function StatPills({
  health,
  defence,
  offence,
  speed,
}: {
  health: number
  defence: number
  offence: number
  speed?: number
}) {
  return (
    <div className="stat-pills">
      <div className="stat-pill">
        <span>Health</span>
        <b>
          <StatIcon kind="health" />
          {health}
        </b>
      </div>
      <div className="stat-pill">
        <span>Defence</span>
        <b>
          <StatIcon kind="defence" />
          {defence}%
        </b>
      </div>
      <div className="stat-pill">
        <span>Offence</span>
        <b>
          <StatIcon kind="offence" />
          {offence}%
        </b>
      </div>
      {speed != null && (
        <div className="stat-pill">
          <span>Speed</span>
          <b>
            <StatIcon kind="speed" />
            {speed}%
          </b>
        </div>
      )}
    </div>
  )
}

export function WandGlyph() {
  return (
    <svg className="wand-glyph" viewBox="0 0 48 48" aria-hidden="true">
      <path d="M10 38l22-22 4 4L14 42z" />
      <path d="M32 12l4-4 4 4-4 4z" />
      <circle cx="38" cy="10" r="3.2" />
    </svg>
  )
}

export function GenderGlyph({ gender }: { gender: 'male' | 'female' }) {
  return (
    <svg className="ap-silhouette" viewBox="0 0 48 48" aria-hidden="true">
      {gender === 'female' ? (
        <>
          <circle cx="24" cy="16" r="8" />
          <path d="M24 24v16M18 32h12" />
        </>
      ) : (
        <>
          <circle cx="20" cy="28" r="8" />
          <path d="M26 22l12-12M30 10h8v8" />
        </>
      )}
    </svg>
  )
}

export function EyeGlyph({ color }: { color: string }) {
  return (
    <svg className="eye-glyph" viewBox="0 0 48 48" aria-hidden="true">
      <path d="M6 24c6-10 12-14 18-14s12 4 18 14c-6 10-12 14-18 14S12 34 6 24z" />
      <circle cx="24" cy="24" r="8" fill={color} stroke="none" />
      <circle cx="24" cy="24" r="3.2" fill="#140c08" stroke="none" />
    </svg>
  )
}

export function HandGlyph({ side }: { side: 'left' | 'right' }) {
  return (
    <svg className={`ap-silhouette hand-glyph ${side}`} viewBox="0 0 48 48" aria-hidden="true">
      <path d="M18 22V12a2.4 2.4 0 0 1 4.8 0v8M23 21V9.5A2.4 2.4 0 0 1 27.8 9v13M28.6 21v-8a2.4 2.4 0 0 1 4.8.2V22M34 23v-5.5a2.2 2.2 0 0 1 4.4.4V26c0 8-5 14-14 14s-12-5-12-13v-8a2.4 2.4 0 0 1 4.8 0V22" />
    </svg>
  )
}
