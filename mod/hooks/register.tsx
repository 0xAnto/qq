import type { EngineInterface, Register } from 'claude-code'

import { askQuestion } from './answers'
import { buildContext } from './context'
import { isUserPrompt, toPromptContext } from './notes'
import { drawPane, FIRST_PARAGRAPH, openPaneAt, PANE, questionField, showPicker } from './pane'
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
  startThread,
  takeNotes,
} from './state'

async function startFromCommand($: EngineInterface, question: string) {
  const selection = (await $.ui.selection())?.text.trim() ?? ''
  const context = buildContext(await $.session.messages(), selection)
  const picked = selection || (question === '' ? '' : context.reply)
  if (picked === '') {
    await showPicker($)
    return FIRST_PARAGRAPH
  }

  const threadId = await startThread($, picked, context)
  await askQuestion($, threadId, question)

  return questionField(threadId)
}

export const register: Register = (on) => {
  on('session.start', async ($, e, next) => {
    await $.command.register({
      name: 'qq',
      description: 'Ask a side question that stays out of the main chat',
      argumentHint: '[question]',
      immediate: true,
    })
    await failInterruptedTurns($)
    await holdSelection($, null)
    watchSelection($)

    return next(e)
  })

  on('command.run', { command: 'qq' }, async ($, e) => {
    await openPaneAt($, await startFromCommand($, e.args.trim()))

    return {}
  })

  on('ui.render', { component: 'Pane', requestId: PANE }, ($, e) =>
    drawPane($, $.ui.resolve(e), e.props.bodyColumns),
  )

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    noticeWidth(e.props.bodyColumns)
    const selection = await readSelection($)
    if (selection === null || e.props.hasSurvey) return next(e)

    return drawSelectionBand($, $.ui.resolve(e), selection, e.props.bodyColumns, await next(e))
  })

  on('ui.close', { id: PANE }, ($, e, next) => {
    ignoreReflowedSelection()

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
