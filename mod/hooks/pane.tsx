import type { ElementTable, EngineInterface } from 'claude-code'

import type {
  QuickQuestionContext,
  QuickQuestionNote,
  QuickQuestionThread,
  QuickQuestionTurn,
} from '../types'
import { askQuestion } from './answers'
import { buildContext } from './context'
import { buildNote, latestAnswer } from './notes'
import { splitParagraphs } from './paragraphs'
import { PRESETS } from './prompts'
import { PANE, turnRow } from './reveal'
import {
  openPicker,
  readPane,
  removeNote,
  removeThread,
  showThread,
  startThread,
  toggleNote,
} from './state'
import { shorten, toPlainText } from './text'

export const questionField = (threadId: string) => `ask-${threadId}`

const LAST_REPLY = 'last-reply'
const HISTORY = 'history'

type Drawing = { elements: ElementTable; columns: number }
type ThreadOption = { hotkey: string; label: string }

const HISTORY_OPTION: ThreadOption = { hotkey: '0', label: 'History' }
const PRESET_OPTIONS = PRESETS.map((label, index) => ({ hotkey: String(index + 2), label }))

let draft = ''
let threadOnScreen: QuickQuestionThread | undefined
let highlightedRow = ''

const historyRow = (threadId: string) => `open-${threadId}`

const digitFor = (index: number) => (index < 9 ? String(index + 1) : undefined)

const askedThreads = (threads: readonly QuickQuestionThread[]) =>
  threads.filter(({ turns }) => turns.length > 0).toReversed()

const threadOptions = (thread: QuickQuestionThread, isNoteWaiting = false): ThreadOption[] => {
  if (thread.turns.length === 0) return [...PRESET_OPTIONS, HISTORY_OPTION]

  return [
    { hotkey: '1', label: 'Go deeper' },
    ...(latestAnswer(thread) === undefined
      ? []
      : [{ hotkey: '2', label: isNoteWaiting ? 'Take back the note' : 'Tell the main chat' }]),
    { hotkey: '9', label: 'Delete' },
    HISTORY_OPTION,
  ]
}

async function showPicker($: EngineInterface) {
  await openPicker($, buildContext(await $.session.messages()))

  return 'pick-0'
}

async function showHistory($: EngineInterface) {
  const [newest] = askedThreads((await readPane($)).open)
  if (newest === undefined) return showPicker($)
  await openPicker($, null)

  return historyRow(newest.id)
}

export function noticeFocus(element: string | undefined) {
  if (element?.startsWith(historyRow(''))) highlightedRow = element
}

async function deleteHighlighted($: EngineInterface, asked: readonly QuickQuestionThread[]) {
  const position = Math.max(
    0,
    asked.findIndex(({ id }) => historyRow(id) === highlightedRow),
  )
  const highlighted = asked[position]
  if (highlighted === undefined) return
  await removeThread($, highlighted.id)
  const neighbour = asked[position + 1] ?? asked[position - 1]
  if (neighbour === undefined) await goToPicker($)
  else focusOn($, historyRow(neighbour.id))
}

function focusOn($: EngineInterface, key: string) {
  noticeFocus(key)
  $.clock.after(0, () => $.ui.focus({ requestId: PANE, key }))
}

export async function openPaneAt($: EngineInterface, key: string) {
  await $.ui.open({ id: PANE, title: 'Quick question', focus: true })
  focusOn($, key)
}

export async function openHistory($: EngineInterface) {
  await openPaneAt($, await showHistory($))
}

async function goToHistory($: EngineInterface) {
  focusOn($, await showHistory($))
}

async function goToPicker($: EngineInterface) {
  focusOn($, await showPicker($))
}

async function queueNote($: EngineInterface, thread: QuickQuestionThread) {
  const note = buildNote(thread)
  if (note !== undefined) await toggleNote($, note)
}

async function runThreadOption(
  $: EngineInterface,
  thread: QuickQuestionThread,
  { hotkey, label }: ThreadOption,
) {
  if (hotkey === HISTORY_OPTION.hotkey) return goToHistory($)
  const latestQuestion = thread.turns.at(-1)?.question
  if (latestQuestion === undefined) {
    await askQuestion($, thread.id, label)
    return focusOn($, questionField(thread.id))
  }
  if (hotkey === '1') return askQuestion($, thread.id, latestQuestion, true)
  if (hotkey === '2') return queueNote($, thread)
  await removeThread($, thread.id)
  await goToHistory($)
}

export function takeDigit($: EngineInterface, digit: string) {
  const thread = threadOnScreen
  if (thread === undefined || draft !== '') return false
  const option = threadOptions(thread).find(({ hotkey }) => hotkey === digit)
  if (option === undefined) return false
  $.clock.after(0, () => runThreadOption($, thread, option))

  return true
}

function drawPicker(
  $: EngineInterface,
  { elements: { Box, Button, Text }, columns }: Drawing,
  context: QuickQuestionContext,
  hasHistory: boolean,
) {
  const paragraphs = splitParagraphs(context.reply)

  return (
    <Box flexDirection="column">
      <Text bold>
        {paragraphs.length === 0
          ? 'No reply to ask about yet.'
          : 'Pick the part you want to ask about:'}
      </Text>
      {paragraphs.map((paragraph, index) => (
        <Button
          key={`pick-${index}`}
          hotkey={digitFor(index)}
          plain
          autoFocus={index === 0 || undefined}
          label={shorten(toPlainText(paragraph), columns)}
          onPress={async () => {
            focusOn($, questionField(await startThread($, paragraph, context)))
          }}
        />
      ))}
      {hasHistory && (
        <Box marginTop={1}>
          <Button key={HISTORY} hotkey="0" plain label="History" onPress={() => goToHistory($)} />
        </Box>
      )}
    </Box>
  )
}

const drawTurn = (
  { elements: { Box, Markdown, Text } }: Drawing,
  { id, question, isDeeper, status, text }: QuickQuestionTurn,
) => (
  <Box key={turnRow(id)} flexDirection="column" marginTop={1}>
    <Text bold>
      {isDeeper ? 'Deeper: ' : 'You: '}
      {question}
    </Text>
    {status === 'answering' && <Text dimColor>Answering...</Text>}
    {status === 'answered' && <Markdown text={text} />}
    {status === 'failed' && <Text color="error">{text}</Text>}
  </Box>
)

function drawThread(
  $: EngineInterface,
  drawing: Drawing,
  thread: QuickQuestionThread,
  isNoteWaiting: boolean,
) {
  const { Box, Button, Input, Text } = drawing.elements
  const { id, picked, turns } = thread

  return (
    <Box flexDirection="column">
      <Text dimColor>About: {shorten(toPlainText(picked), 160)}</Text>
      <Box flexDirection="column" overflowY="scroll" paddingRight={1}>
        {turns.map((turn) => drawTurn(drawing, turn))}
      </Box>
      <Box flexDirection="column" marginTop={1}>
        <Input
          key={questionField(id)}
          label="Ask"
          placeholder={turns.length === 0 ? 'Type your own question' : 'Ask a follow-up'}
          value=""
          submitLabel="ask"
          autoFocus
          onInput={(text) => {
            draft = text
          }}
          onSubmit={(question) => {
            draft = ''
            return askQuestion($, id, question)
          }}
        />
      </Box>
      <Box flexDirection="row" flexWrap="wrap" columnGap={2} marginTop={1}>
        {threadOptions(thread, isNoteWaiting).map((option) => (
          <Button
            key={`option-${option.hotkey}-${id}`}
            hotkey={option.hotkey}
            plain
            label={option.label}
            onPress={() => runThreadOption($, thread, option)}
          />
        ))}
      </Box>
    </Box>
  )
}

function drawHistory(
  $: EngineInterface,
  { elements: { Box, Button, Text }, columns }: Drawing,
  asked: readonly QuickQuestionThread[],
) {
  return (
    <Box flexDirection="column">
      <Text bold>{asked.length === 0 ? 'No side questions yet.' : 'Your side questions:'}</Text>
      {asked.map(({ id, picked, turns }, index) => {
        const suffix = turns.some(({ status }) => status === 'answering') ? ' (answering)' : ''
        const title = `${turns.at(-1)?.question} - ${toPlainText(picked)}`

        return (
          <Button
            key={historyRow(id)}
            hotkey={digitFor(index)}
            plain
            autoFocus={index === 0 || undefined}
            label={`${shorten(title, columns - suffix.length)}${suffix}`}
            onPress={async () => {
              await showThread($, id)
              focusOn($, questionField(id))
            }}
          />
        )
      })}
      <Box flexDirection="row" flexWrap="wrap" columnGap={2} marginTop={1}>
        {asked.length > 0 && (
          <Button
            key="delete-highlighted"
            hotkey="x"
            plain
            label="Delete the highlighted question"
            onPress={() => deleteHighlighted($, asked)}
          />
        )}
        <Button
          key={LAST_REPLY}
          hotkey="0"
          plain
          label="Ask about the last reply"
          onPress={() => goToPicker($)}
        />
      </Box>
    </Box>
  )
}

function drawNotes(
  $: EngineInterface,
  { elements: { Box, Button, Text } }: Drawing,
  pending: readonly QuickQuestionNote[],
) {
  return (
    <Box flexDirection="column" marginTop={1}>
      <Text bold>Goes with your next message:</Text>
      {pending.map(({ id, text }) => (
        <Box flexDirection="column">
          <Text>{text}</Text>
          <Button key={`remove-${id}`} label="Remove" onPress={() => removeNote($, id)} />
        </Box>
      ))}
    </Box>
  )
}

export async function drawPane($: EngineInterface, elements: ElementTable, bodyColumns: number) {
  const { open, shownId, context, pending } = await readPane($)
  const shown = open.find(({ id }) => id === shownId)
  const asked = askedThreads(open)
  const drawing = { elements, columns: Math.max(20, bodyColumns - 6) }
  const { Box } = elements
  if (shown?.id !== threadOnScreen?.id) draft = ''
  threadOnScreen = shown
  const answer = shown && latestAnswer(shown)
  const isNoteWaiting = pending.some(({ id }) => id === answer?.id)

  return (
    <Box flexDirection="column">
      {shown !== undefined && drawThread($, drawing, shown, isNoteWaiting)}
      {shown === undefined &&
        context !== null &&
        drawPicker($, drawing, context, asked.length > 0)}
      {shown === undefined && context === null && drawHistory($, drawing, asked)}
      {pending.length > 0 && drawNotes($, drawing, pending)}
    </Box>
  )
}
