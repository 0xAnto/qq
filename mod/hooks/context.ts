import type { SessionMessage } from 'claude-code'

import type { QuickQuestionContext } from '../types'

const EARLIER_MESSAGES = 4
const REMINDER = /<system-reminder>[\s\S]*?<\/system-reminder>/g

const lettersAndDigits = (text: string) =>
  text.replace(/\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/[^\p{L}\p{N}]+/gu, '')

export const buildContext = (
  rows: readonly SessionMessage[],
  selection = '',
): QuickQuestionContext => {
  const messages = rows
    .map(({ role, text }) => ({ role, text: text.replace(REMINDER, '').trim() }))
    .filter((message) => message.text !== '')
  const wanted = lettersAndDigits(selection)
  const selectedReply = messages.findLastIndex(
    ({ role, text }) =>
      wanted !== '' && role === 'assistant' && lettersAndDigits(text).includes(wanted),
  )
  const replyIndex =
    selectedReply === -1
      ? messages.findLastIndex(({ role }) => role === 'assistant')
      : selectedReply
  const end = replyIndex === -1 ? messages.length : replyIndex

  return {
    reply: messages[replyIndex]?.text ?? '',
    earlier: messages.slice(Math.max(0, end - EARLIER_MESSAGES), end),
  }
}
