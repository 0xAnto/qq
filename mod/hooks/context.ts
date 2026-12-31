import type { SessionMessage } from 'claude-code'

import type { QuickQuestionContext } from '../types'

const EARLIER_MESSAGES = 4
const HIDDEN_BLOCK =
  /<(system-reminder|task-notification|bash-input|bash-stdout|bash-stderr|local-command-[a-z]+|command-name|command-message)>[\s\S]*?<\/\1>/g
const COMMAND_ARGS_TAG = /<\/?command-args>/g

const visibleText = (text: string) =>
  text.replace(HIDDEN_BLOCK, '').replace(COMMAND_ARGS_TAG, '').trim()

const lettersAndDigits = (text: string) =>
  text.replace(/\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/[^\p{L}\p{N}]+/gu, '')

export const isFromReply = ({ reply }: QuickQuestionContext, selection: string) => {
  const wanted = lettersAndDigits(selection)

  return wanted !== '' && lettersAndDigits(reply).includes(wanted)
}

export const buildContext = (
  rows: readonly SessionMessage[],
  selection = '',
): QuickQuestionContext => {
  const messages = rows
    .map(({ role, text }) => ({ role, text: visibleText(text) }))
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
