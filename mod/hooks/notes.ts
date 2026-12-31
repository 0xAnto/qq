import type { PromptSubmitInput } from 'claude-code'

import type { QuickQuestionNote, QuickQuestionThread } from '../types'
import { shorten, toPlainText } from './text'

const USER_ORIGINS = ['composer', 'bridge', 'sdk']

export const isUserPrompt = ({ origin, isMeta, command }: PromptSubmitInput) =>
  USER_ORIGINS.includes(origin.kind) && !isMeta && command === undefined

export const latestAnswer = ({ turns }: QuickQuestionThread) =>
  turns.findLast((turn) => turn.status === 'answered')

export const buildNote = (thread: QuickQuestionThread): QuickQuestionNote | undefined => {
  const turn = latestAnswer(thread)
  if (turn === undefined) return undefined
  const picked = shorten(toPlainText(thread.picked), 80)
  const question = shorten(turn.question, 200)
  const answer = shorten(turn.text, 500)

  return {
    id: turn.id,
    text: `Side question about "${picked}": ${question} Answer: ${answer}`,
  }
}

export const toPromptContext = ({ text }: QuickQuestionNote) =>
  `Note from the user's side question, for background only. ${text}`
