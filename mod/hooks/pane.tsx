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
import {
  addNote,
  openPicker,
  readPane,
  removeNote,
  removeThread,
  showAllRecent,
  showThread,
  startThread,
} from './state'
import { shorten, toPlainText } from './text'

export const PANE = 'quick-question'

export const FIRST_PARAGRAPH = 'pick-0'
export const questionField = (threadId: string) => `ask-${threadId}`

const RECENT_LIMIT = 3

type Drawing = { elements: ElementTable; columns: number }

export async function showPicker($: EngineInterface) {
  await openPicker($, buildContext(await $.session.messages()))
}

export function focusOn($: EngineInterface, key: string) {
  $.clock.after(0, () => $.ui.focus({ requestId: PANE, key }))
}

export async function openPaneAt($: EngineInterface, key: string) {
  await $.ui.open({ id: PANE, title: 'Quick question', focus: true })
  focusOn($, key)
}

async function returnToPicker($: EngineInterface) {
  await showPicker($)
  focusOn($, FIRST_PARAGRAPH)
}

async function deleteThread($: EngineInterface, threadId: string) {
  await removeThread($, threadId)
  await returnToPicker($)
}

async function queueNote($: EngineInterface, thread: QuickQuestionThread) {
  const note = buildNote(thread)
  if (note !== undefined) await addNote($, note)
}

function drawPicker(
  $: EngineInterface,
  { elements: { Box, Button, Text }, columns }: Drawing,
  context: QuickQuestionContext | null,
) {
  if (context === null || context.reply === '') return <Text>No reply to ask about yet.</Text>

  return (
    <Box flexDirection="column">
      <Text bold>Pick the part you want to ask about:</Text>
      {splitParagraphs(context.reply).map((paragraph, index) => (
        <Button
          key={`pick-${index}`}
          autoFocus={index === 0 || undefined}
          label={shorten(toPlainText(paragraph), columns)}
          onPress={async () => {
            focusOn($, questionField(await startThread($, paragraph, context)))
          }}
        />
      ))}
    </Box>
  )
}

const drawTurn = (
  { elements: { Box, Markdown, Text } }: Drawing,
  { question, isDeeper, status, text }: QuickQuestionTurn,
) => (
  <Box flexDirection="column" marginTop={1}>
    <Text bold>
      {isDeeper ? 'Deeper: ' : 'You: '}
      {question}
    </Text>
    {status === 'answering' && <Text dimColor>Answering...</Text>}
    {status === 'answered' && <Markdown text={text} />}
    {status === 'failed' && <Text color="error">{text}</Text>}
  </Box>
)

function drawThread($: EngineInterface, drawing: Drawing, thread: QuickQuestionThread) {
  const { Box, Button, Input, Text } = drawing.elements
  const { id, picked, turns } = thread
  const latestQuestion = turns.at(-1)?.question

  return (
    <Box flexDirection="column">
      <Text dimColor>About: {shorten(toPlainText(picked), 160)}</Text>
      {turns.map((turn) => drawTurn(drawing, turn))}
      <Box flexDirection="column" marginTop={1}>
        {turns.length === 0 &&
          PRESETS.map((preset, index) => (
            <Button
              key={`preset-${index}-${id}`}
              label={preset}
              onPress={async () => {
                await askQuestion($, id, preset)
                focusOn($, questionField(id))
              }}
            />
          ))}
        <Input
          key={questionField(id)}
          label="Ask"
          placeholder={turns.length === 0 ? 'Type your own question' : 'Ask a follow-up'}
          value=""
          submitLabel="ask"
          autoFocus
          onSubmit={(question) => askQuestion($, id, question)}
        />
      </Box>
      <Box flexDirection="row" flexWrap="wrap" columnGap={1} marginTop={1}>
        {latestQuestion !== undefined && (
          <Button
            key={`deeper-${id}`}
            label="Go deeper"
            onPress={() => askQuestion($, id, latestQuestion, true)}
          />
        )}
        {latestAnswer(thread) !== undefined && (
          <Button
            key={`tell-${id}`}
            label="Tell the main chat"
            onPress={() => queueNote($, thread)}
          />
        )}
        <Button key={`close-${id}`} label="Close" onPress={() => returnToPicker($)} />
        {turns.length > 0 && (
          <Button key={`delete-${id}`} label="Delete" onPress={() => deleteThread($, id)} />
        )}
      </Box>
    </Box>
  )
}

function drawThreadList(
  $: EngineInterface,
  { elements: { Box, Button, Text }, columns }: Drawing,
  title: string,
  listed: readonly QuickQuestionThread[],
) {
  return (
    <Box flexDirection="column" marginTop={1}>
      <Text bold>{title}</Text>
      {listed.map(({ id, picked, turns }) => {
        const isAnswering = turns.some((turn) => turn.status === 'answering')
        const question = turns.at(-1)?.question ?? toPlainText(picked)
        const suffix = isAnswering ? ' (answering)' : ''

        return (
          <Button
            key={`open-${id}`}
            label={`${shorten(question, columns - suffix.length)}${suffix}`}
            onPress={async () => {
              await showThread($, id)
              focusOn($, questionField(id))
            }}
          />
        )
      })}
    </Box>
  )
}

function drawRecent(
  $: EngineInterface,
  drawing: Drawing,
  recent: readonly QuickQuestionThread[],
  isShowingAll: boolean,
) {
  const { Box, Button } = drawing.elements
  const listed = isShowingAll ? recent : recent.slice(0, RECENT_LIMIT)

  return (
    <Box flexDirection="column" marginBottom={1}>
      {drawThreadList($, drawing, 'Recent questions:', listed)}
      {listed.length < recent.length && (
        <Button key="show-all-recent" label="Show all" onPress={() => showAllRecent($)} />
      )}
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
  const { open, shownId, context, pending, isShowingAll } = await readPane($)
  const shown = open.find(({ id }) => id === shownId)
  const recent = open.filter(({ id, turns }) => id !== shown?.id && turns.length > 0).toReversed()
  const drawing = { elements, columns: Math.max(20, bodyColumns - 6) }
  const { Box, Button } = elements

  return (
    <Box flexDirection="column">
      {shown === undefined && recent.length > 0 && drawRecent($, drawing, recent, isShowingAll)}
      {shown === undefined ? drawPicker($, drawing, context) : drawThread($, drawing, shown)}
      {shown !== undefined &&
        recent.length > 0 &&
        drawThreadList($, drawing, 'Other side questions:', recent)}
      {pending.length > 0 && drawNotes($, drawing, pending)}
      <Box marginTop={1}>
        <Button
          key="new-question"
          label={shown === undefined ? 'Show the last reply' : 'New question'}
          onPress={() => returnToPicker($)}
        />
      </Box>
    </Box>
  )
}
