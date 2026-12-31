import type { EngineInterface } from 'claude-code'

import type { QuickQuestionThread, QuickQuestionTurn } from '../types'
import { describeFailure, describeRejection } from './failures'
import { deeperPrompt, quickPrompt, SYSTEM } from './prompts'
import { revealTurn } from './reveal'
import { addTurn, findThread, settleTurn } from './state'

function requestAnswer(
  $: EngineInterface,
  thread: QuickQuestionThread,
  { id, question, isDeeper }: QuickQuestionTurn,
) {
  const position = thread.turns.findIndex((turn) => turn.id === id)
  const previousTurns = thread.turns.slice(0, position).filter((turn) => turn.status === 'answered')

  if (isDeeper)
    return $.model.fork({ prompt: deeperPrompt(thread.picked, previousTurns, question) })

  return $.model.complete({
    model: 'haiku',
    system: SYSTEM,
    prompt: quickPrompt(thread, previousTurns, question),
    maxTokens: 600,
    timeoutMs: 60_000,
  })
}

async function answerTurn($: EngineInterface, threadId: string, turn: QuickQuestionTurn) {
  const thread = await findThread($, threadId)
  if (thread === undefined) return

  try {
    const result = await requestAnswer($, thread, turn)
    await settleTurn(
      $,
      turn.id,
      result.isAnswered
        ? { status: 'answered', text: result.text.trim() }
        : { status: 'failed', text: describeFailure(result, turn.isDeeper) },
    )
  } catch (error) {
    await settleTurn($, turn.id, { status: 'failed', text: describeRejection(error) })
  }
  revealTurn($, turn.id)
}

export async function askQuestion(
  $: EngineInterface,
  threadId: string,
  text: string,
  isDeeper = false,
) {
  const question = text.trim()
  if (question === '') return
  const turn: QuickQuestionTurn = {
    id: crypto.randomUUID(),
    question,
    isDeeper,
    status: 'answering',
    text: '',
  }
  await addTurn($, threadId, turn)
  revealTurn($, turn.id)
  $.clock.after(0, () => answerTurn($, threadId, turn))
}
