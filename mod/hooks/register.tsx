import type { Register } from 'claude-code'

import { isUserPrompt, toPromptContext } from './notes'
import { drawPane, forgetDrafts, noticeFocus, openHistory, takeKey } from './pane'
import { PANE } from './reveal'
import {
  drawSelectionBand,
  ignoreReflowedSelection,
  noticeWidth,
  recheckSelection,
  watchSelection,
} from './selection'
import {
  failInterruptedTurns,
  holdSelection,
  readSelection,
  returnNotes,
  takeNotes,
} from './state'

export const register: Register = (on) => {
  on('session.start', async ($, e, next) => {
    await $.command.register({
      name: 'qq',
      description: 'Open your side questions, which stay out of the main chat',
      immediate: true,
    })
    await failInterruptedTurns($)
    await holdSelection($, null)
    watchSelection($)

    return next(e)
  })

  on('command.run', { command: 'qq' }, async ($) => {
    await openHistory($)

    return {}
  })

  on('ui.render', { component: 'Pane', requestId: PANE }, ($, e) =>
    drawPane($, $.ui.resolve(e), e.props.bodyColumns, e.surface === 'terminal'),
  )

  on(
    'ui.key',
    { component: 'Pane', requestId: PANE, key: ['0', '1', '2', '3', '4', '9', 'x', 'up', 'down'] },
    ($, e, next) => (!e.ctrl && !e.meta && takeKey($, e.key) ? {} : next(e)),
  )

  on('ui.key', { component: 'Pane', requestId: PANE, key: 'escape' }, ($) => {
    ignoreReflowedSelection()
    forgetDrafts()
    $.clock.after(0, () => $.ui.close({ id: PANE }))

    return {}
  })

  on('ui.focus', { requestId: PANE }, ($, e, next) => {
    noticeFocus(e.element)

    return next(e)
  })

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    noticeWidth(e.props.bodyColumns)
    const selection = await readSelection($)
    if (selection === null || e.props.hasSurvey) return next(e)

    return drawSelectionBand($, $.ui.resolve(e), selection, e.props.bodyColumns, await next(e))
  })

  on('ui.close', { id: PANE }, ($, e, next) => {
    ignoreReflowedSelection()
    forgetDrafts()

    return next(e)
  })

  on('turn.complete', async ($, e, next) => {
    const result = await next(e)
    recheckSelection()

    return result
  })

  on('prompt.submit', async ($, e, next) => {
    if (!isUserPrompt(e)) return next(e)
    const attached = await takeNotes($)
    if (attached.length === 0) return next(e)

    try {
      const result = await next({
        ...e,
        context: [...(e.context ?? []), ...attached.map(toPromptContext)],
      })
      if (result.drop !== undefined) await returnNotes($, attached)

      return result
    } catch (error) {
      await returnNotes($, attached)
      throw error
    }
  })
}
