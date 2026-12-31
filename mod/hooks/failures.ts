import type { ModelForkResult } from 'claude-code'

type Failure = Exclude<ModelForkResult, { isAnswered: true }>
type ApiFailure = Extract<Failure, { reason: 'api-error' }>

const BUSY = 'Claude is busy right now. Wait a moment, then ask again.'
const LOGIN = 'Claude Code could not use your login. Run /login, then ask again.'
const LIMIT = 'You reached a usage limit. Wait a while, then ask again.'

const describeApiError = ({ error, status }: ApiFailure) => {
  if (error === 'rate_limit' || status === 429) return LIMIT
  if (error === 'overloaded' || error === 'server_error') return BUSY
  if (error === 'authentication_failed' || status === 401) return LOGIN
  if (error === 'billing_error') return 'There is a billing problem with your account.'
  if (error === 'model_not_found') return 'Your account cannot use this model.'
  if (error === 'invalid_request')
    return 'Claude did not accept this question. The chat text may be too long.'
  if (status === null) return 'Could not reach Claude. Check your connection, then ask again.'
  if (status >= 500) return BUSY

  return `Claude could not answer (${error}, status ${status}). Ask again.`
}

export const describeFailure = (failure: Failure, isDeeper: boolean) => {
  switch (failure.reason) {
    case 'api-error':
      return describeApiError(failure)
    case 'aborted':
      return isDeeper
        ? 'The answer was stopped. Ask again.'
        : 'The answer took too long. Ask again.'
    case 'empty-reply':
      return 'Claude sent an empty answer. Ask again.'
    case 'nothing-to-fork':
      return 'Go deeper needs one finished reply first. Try again after Claude replies.'
  }
}

export const describeRejection = (error: unknown) =>
  `Claude Code refused this question: ${error instanceof Error ? error.message : String(error)}`
