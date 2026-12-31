export type QuickQuestionMessage = {
  role: 'user' | 'assistant'
  text: string
}

export type QuickQuestionContext = {
  reply: string
  earlier: QuickQuestionMessage[]
}

export type QuickQuestionTurn = {
  id: string
  question: string
  isDeeper: boolean
  status: 'answering' | 'answered' | 'failed'
  text: string
}

export type QuickQuestionThread = {
  id: string
  picked: string
  context: QuickQuestionContext
  turns: QuickQuestionTurn[]
}

export type QuickQuestionSelection = {
  picked: string
  context: QuickQuestionContext
}

export type QuickQuestionNote = {
  id: string
  text: string
}

declare module 'claude-code' {
  interface PluginState {
    'quick-question': {
      threads: QuickQuestionThread[]
      picker: QuickQuestionContext | null
      isShowingAllRecent: boolean
      activeId: string | null
      notes: QuickQuestionNote[]
      selection: QuickQuestionSelection | null
    }
  }
}
