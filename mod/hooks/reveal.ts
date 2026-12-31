import type { EngineInterface } from 'claude-code'

export const PANE = 'quick-question'

const REDRAW_MS = 100

export const turnRow = (turnId: string) => `turn-${turnId}`

export function revealTurn($: EngineInterface, turnId: string) {
  $.clock.after(REDRAW_MS, () =>
    $.ui.scroll({ in: PANE, to: { key: turnRow(turnId) }, block: 'start' }),
  )
}
