import type { ElementTable, EngineInterface, RenderElement } from 'claude-code'

import type { QuickQuestionSelection } from '../types'
import { askQuestion } from './answers'
import { buildContext, isFromReply } from './context'
import { openPaneAt, questionField } from './pane'
import { PRESETS } from './prompts'
import { holdSelection, startThread } from './state'
import { shorten, toPlainText } from './text'

const CHECK_EVERY_MS = 400
const BOX_RELEASES_KEYBOARD_MS = 200

let lastPicked = ''
let isWaitingForReply = false
let isChecking = false

async function checkSelection($: EngineInterface) {
  const picked = (await $.ui.selection())?.text.trim() ?? ''
  if (picked === lastPicked) return

  const context = picked === '' ? null : buildContext(await $.session.messages(), picked)
  const held = context !== null && isFromReply(context, picked) ? { picked, context } : null
  await holdSelection($, held)
  lastPicked = picked
  isWaitingForReply = picked !== '' && held === null
}

export function recheckSelection() {
  if (isWaitingForReply) lastPicked = ''
}

export function watchSelection($: EngineInterface) {
  $.clock.every(CHECK_EVERY_MS, async () => {
    if (isChecking) return
    isChecking = true
    try {
      await checkSelection($)
    } catch (error) {
      $.ui.log(`Could not read the selected text: ${String(error)}`, { to: 'debug' })
    } finally {
      isChecking = false
    }
  })
}

async function askAboutSelection(
  $: EngineInterface,
  { picked, context }: QuickQuestionSelection,
  question: string,
) {
  if (question.trim() === '') return
  const threadId = await startThread($, picked, context)
  await askQuestion($, threadId, question)
  await holdSelection($, null)
  await openPaneAt($, questionField(threadId))
  $.clock.after(BOX_RELEASES_KEYBOARD_MS, () => openPaneAt($, questionField(threadId)))
}

export function drawSelectionBand(
  $: EngineInterface,
  { Box, Button, Input, Text }: ElementTable,
  selection: QuickQuestionSelection,
  columns: number,
  beneath: RenderElement,
) {
  return (
    <Box flexDirection="column">
      {beneath}
      <Text bold>
        Ask about "{shorten(toPlainText(selection.picked), Math.max(20, columns - 14))}"
      </Text>
      <Input
        key="selection-question"
        label="Ask"
        placeholder="Click here and type a question"
        value=""
        submitLabel="ask"
        onSubmit={(question) => askAboutSelection($, selection, question)}
      />
      <Box flexDirection="row" flexWrap="wrap" columnGap={1}>
        {PRESETS.map((preset, index) => (
          <Button
            key={`selection-preset-${index}`}
            label={preset}
            onPress={() => askAboutSelection($, selection, preset)}
          />
        ))}
        <Button key="selection-dismiss" label="Dismiss" onPress={() => holdSelection($, null)} />
      </Box>
    </Box>
  )
}
