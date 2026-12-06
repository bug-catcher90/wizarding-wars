import { QUALITY } from '../data/settings'
import { useGame } from '../state/store'

export function useCanvasQuality() {
  const quality = useGame((s) => s.settings.quality)
  return QUALITY[quality]
}
