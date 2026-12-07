import { useState } from 'react'
import { BALANCE } from '../data/balance'
import { DEV_PURCHASE_NOTE } from '../authority/purchase'
import { GEAR_BY_ID, SLOT_LABEL } from '../data/gearCatalog'
import { sfx } from '../game/audio'
import { useGame, type MatchResult } from '../state/store'
import { HudBack, HudBtn } from './HudChrome'
import { Stage } from './Lobby'
import { ProfileMark } from './ProfileMark'

function revealText(receipt: { itemId: string; tier: number; duplicate: boolean; gold: number } | undefined) {
  if (!receipt) return null
  const item = GEAR_BY_ID[receipt.itemId]
  if (!item) return null
  return (
    <div className="reward-reveal">
      <h3>{item.name}</h3>
      <p>
        Tier {receipt.tier} · {SLOT_LABEL[item.slot]} · unlocks at level {item.level}
      </p>
      {receipt.duplicate ? (
        <p>Duplicate. {receipt.gold} currency added.</p>
      ) : (
        <p>{item.level > 1 ? `Owned. Equip it at level ${item.level}.` : 'Owned and ready to equip.'}</p>
      )}
    </div>
  )
}

export function RewardsPage({ embedded, result }: { embedded?: boolean; result?: MatchResult | null }) {
  const boxes = useGame((s) => s.boxes)
  const gold = useGame((s) => s.gold)
  const owned = useGame((s) => s.owned)
  const openBox = useGame((s) => s.openMysteryBox)
  const buy = useGame((s) => s.buyBox)
  const setPhase = useGame((s) => s.setPhase)
  const [opened, setOpened] = useState<{ itemId: string; tier: number; duplicate: boolean; gold: number } | null>(null)
  const [note, setNote] = useState('')

  const open = () => {
    const id = `open-${Date.now().toString(36)}-${Math.floor(Math.random() * 1e6).toString(36)}`
    const res = openBox(id)
    if (!res.ok || !res.receipt) {
      sfx.ui()
      setNote(res.reason ?? 'The box stayed shut.')
      return
    }
    sfx.confirm()
    setOpened(res.receipt)
    setNote('')
  }

  const purchase = async () => {
    const id = `buy-${Date.now().toString(36)}-${Math.floor(Math.random() * 1e6).toString(36)}`
    const res = await buy(id)
    if (!res.ok) {
      sfx.ui()
      setNote(res.reason ?? 'Purchase was not confirmed.')
      return
    }
    sfx.confirm()
    setNote('One box added.')
  }

  const body = (
    <div className="rewards">
      {!embedded && <ProfileMark />}
      <div className="rewards-copy">
        <h2>Mystery boxes</h2>
        <p>
          {boxes} unopened · {gold.toLocaleString()} currency
        </p>
        <p>
          A box holds one permanent piece. Odds are {Math.round(BALANCE.boxes.tierWeights[0] * 100)}% tier 1,{' '}
          {Math.round(BALANCE.boxes.tierWeights[1] * 100)}% tier 2, {Math.round(BALANCE.boxes.tierWeights[2] * 100)}% tier 3.
          Duplicates pay {BALANCE.gold.duplicate.join(' / ')} currency.
        </p>
        <p className="dev-note">{DEV_PURCHASE_NOTE} A box costs {BALANCE.gold.boxCost} earned currency.</p>
        {result && (
          <p>
            This match: placement {result.placed}, {result.kills} eliminations, {result.assists ?? 0} assists, {result.revives ?? 0} revives, +
            {result.xpGained ?? 0} XP, +{result.goldGained ?? 0} currency, +{result.boxesGained ?? 0} boxes.
          </p>
        )}
        {revealText(opened ?? undefined)}
        {note && <p className="lg-note">{note}</p>}
        <div className="row">
          <button className="btn primary" disabled={boxes < 1} onClick={open}>
            Open a box
          </button>
          <button className="btn" disabled={gold < BALANCE.gold.boxCost} onClick={() => void purchase()}>
            Buy a box
          </button>
        </div>
        <h3>Collection</h3>
        <ul className="collection">
          {owned.map((id) => {
            const item = GEAR_BY_ID[id]
            if (!item) return null
            return (
              <li key={id}>
                {item.name} · tier {item.tier} · level {item.level}
              </li>
            )
          })}
        </ul>
      </div>
      {!embedded && (
        <HudBack>
          <HudBtn onClick={() => setPhase('menu')}>Back</HudBtn>
        </HudBack>
      )}
    </div>
  )
  if (embedded) return body
  return <Stage>{body}</Stage>
}
