import type { CatalogSpell } from '../data/spellKit'

export function SpellMark({ spell }: { spell: CatalogSpell }) {
  const common = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.7, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const }
  return (
    <svg className="spell-mark" viewBox="0 0 48 48" aria-hidden="true">
      {(spell.id === 'ember' || spell.id === 'ember-lance') && <path {...common} d="M24 6l4 12h12L30 26l4 14-10-8-10 8 4-14L8 18h12z" />}
      {(spell.id === 'arc' || spell.id === 'basic-bolt') && <path {...common} d="M10 30c8-16 20-16 28 0M16 24h16" />}
      {spell.id === 'rime' && <path {...common} d="M24 6l6 10-6 4-6-4zM24 20v18M16 30h16" />}
      {spell.id === 'rend' && <path {...common} d="M8 34l10-22h4l8 14 8-14h4L32 34" />}
      {spell.id === 'frostbind' && <path {...common} d="M24 8v28M12 16l12 8 12-8M14 36h20" />}
      {spell.id === 'prism-wall' && <path {...common} d="M12 10h24v22H12zM12 21h24" />}
      {spell.id === 'echo-mark' && <path {...common} d="M24 14a6 6 0 1 1 0 12 6 6 0 0 1 0-12M10 24h6M32 24h6M24 8v6M24 30v6" />}
      {spell.id === 'frost-shard' && <path {...common} d="M24 4v40M10 14l28 20M38 14L10 34M14 8l10 8 10-8M14 40l10-8 10 8" />}
      {spell.id === 'thunder-orb' && (
        <>
          <circle {...common} cx="24" cy="24" r="10" />
          <path {...common} d="M26 8l-6 14h8l-6 16" />
        </>
      )}
      {spell.id === 'skybind' && <path {...common} d="M24 40V16M16 22l8-10 8 10M14 40h20" />}
      {spell.id === 'downfall' && <path {...common} d="M24 6v18M16 16l8 8 8-8M10 34h28M16 40h16" />}
      {spell.id === 'repulse' && <path {...common} d="M8 24h14M28 12l10 12-10 12M22 16c6 2 6 14 0 16" />}
      {spell.id === 'rift-step' && <path {...common} d="M8 32l12-16h8M28 16l12 16M18 28h8" />}
      {spell.id === 'gale-leap' && <path {...common} d="M10 34c8-2 10-10 14-16 4 4 8 6 14 6M18 18c2 6 2 12 0 18" />}
    </svg>
  )
}
