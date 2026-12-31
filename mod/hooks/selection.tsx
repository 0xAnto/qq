import type { ElementTable, EngineInterface, RenderElement } from 'claude-code'

import type { QuickQuestionSelection } from '../types'
import { askQuestion } from './answers'
import { buildContext, isFromReply } from './context'
import { openPaneAt, questionField } from './pane'
import { PRESETS } from './prompts'
import { holdSelection, startThread } from './state'
import { shorten, toPlainText } from './text'

const CHECK_EVERY_MS = 400
const CHECKS_IGNORED_AFTER_REFLOW = 4
const BOX_RELEASES_KEYBOARD_MS = 200

let lastPicked = ''
let settlingPicked = ''
let isWaitingForReply = false
let isChecking = false
let checksToIgnore = 0
let lastColumns = 0

async function checkSelection($: EngineInterface) {
  const picked = (await $.ui.selection())?.text.trim() ?? ''
  if (checksToIgnore > 0) {
    checksToIgnore -= 1
    settlingPicked = picked
    lastPicked = picked
    return
  }
  const isSettled = picked === settlingPicked
  settlingPicked = picked
  if (!isSettled || picked === lastPicked) return

  const context = picked === '' ? null : buildContext(await $.session.messages(), picked)
  const held = context !== null && isFromReply(context, picked) ? { picked, context } : null
  await holdSelection($, held)
  lastPicked = picked
  isWaitingForReply = picked !== '' && held === null
}

export function ignoreReflowedSelection() {
  checksToIgnore = CHECKS_IGNORED_AFTER_REFLOW
}

export function noticeWidth(columns: number) {
  if (lastColumns !== 0 && columns !== lastColumns) ignoreReflowedSelection()
  lastColumns = columns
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
  question = '',
) {
  ignoreReflowedSelection()
  const threadId = await startThread($, picked, context)
  await askQuestion($, threadId, question)
  await holdSelection($, null)
  await openPaneAt($, questionField(threadId))
  $.clock.after(BOX_RELEASES_KEYBOARD_MS, () => openPaneAt($, questionField(threadId)))
}

export function drawSelectionBand(
  $: EngineInterface,
  { Box, Button, Text }: ElementTable,
  selection: QuickQuestionSelection,
  columns: number,
  beneath: RenderElement,
) {
  const quoted = shorten(toPlainText(selection.picked), Math.max(20, columns - 18))

  return (
    <Box flexDirection="column">
      {beneath}
      <Box flexDirection="column" borderStyle="round" borderColor="suggestion" paddingX={1}>
        <Text bold>Ask about "{quoted}"</Text>
        <Box flexDirection="row" flexWrap="wrap" columnGap={2}>
          <Button
            key="selection-type"
            hotkey="1"
            plain
            label="Type a question"
            onPress={() => askAboutSelection($, selection)}
          />
          {PRESETS.map((preset, index) => (
            <Button
              key={`selection-preset-${index}`}
              hotkey={String(index + 2)}
              plain
              label={preset}
              onPress={() => askAboutSelection($, selection, preset)}
            />
          ))}
          <Button
            key="selection-dismiss"
            hotkey="0"
            plain
            label="Dismiss"
            onPress={() => holdSelection($, null)}
          />
        </Box>
      </Box>
    </Box>
  )
}
