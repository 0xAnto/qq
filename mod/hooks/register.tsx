import type { EngineInterface, Register } from 'claude-code'

import { askQuestion } from './answers'
import { buildContext } from './context'
import { isUserPrompt, toPromptContext } from './notes'
import { drawPane, PANE, showPicker } from './pane'
import { failInterruptedTurns, readNotes, removeNotes, startThread } from './state'

async function startFromCommand($: EngineInterface, question: string) {
  const selection = (await $.ui.selection())?.text.trim() ?? ''
  if (selection === '' && question === '') return showPicker($)

  const context = buildContext(await $.session.messages(), selection)
  const picked = selection || context.reply
  if (picked === '') return showPicker($)

  const threadId = await startThread($, picked, context)
  await askQuestion($, threadId, question)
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

    return next(e)
  })

  on('command.run', { command: 'qq' }, async ($, e) => {
    await startFromCommand($, e.args.trim())
    await $.ui.open({ id: PANE, title: 'Quick question', focus: true })

    return {}
  })

  on('ui.render', { component: 'Pane', requestId: PANE }, ($, e) =>
    drawPane($, $.ui.resolve(e), e.props.bodyColumns),
  )

  on('prompt.submit', async ($, e, next) => {
    if (!isUserPrompt(e)) return next(e)
    const attached = await readNotes($)
    if (attached.length === 0) return next(e)

    const result = await next({
      ...e,
      context: [...(e.context ?? []), ...attached.map(toPromptContext)],
    })
    if (result.drop === undefined)
      await removeNotes(
        $,
        attached.map(({ id }) => id),
      )

    return result
  })
}
