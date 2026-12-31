import { atom, read, update } from 'claude-code'
import type { EngineInterface } from 'claude-code'

import type {
  QuickQuestionContext,
  QuickQuestionNote,
  QuickQuestionSelection,
  QuickQuestionThread,
  QuickQuestionTurn,
} from '../types'

const threads = atom({ plugin: 'quick-question', key: 'threads' } as const, [])
const picker = atom({ plugin: 'quick-question', key: 'picker' } as const, null)
const isShowingAllRecent = atom(
  { plugin: 'quick-question', key: 'isShowingAllRecent' } as const,
  false,
)
const activeId = atom({ plugin: 'quick-question', key: 'activeId' } as const, null)
const notes = atom({ plugin: 'quick-question', key: 'notes' } as const, [])
const selection = atom({ plugin: 'quick-question', key: 'selection' } as const, null)

export async function readPane($: EngineInterface) {
  return {
    open: await read($, threads),
    shownId: await read($, activeId),
    context: await read($, picker),
    pending: await read($, notes),
    isShowingAll: await read($, isShowingAllRecent),
  }
}

export function readSelection($: EngineInterface) {
  return read($, selection)
}

export async function holdSelection($: EngineInterface, held: QuickQuestionSelection | null) {
  await update($, selection, () => held)
}

export async function findThread($: EngineInterface, threadId: string) {
  return (await read($, threads)).find(({ id }) => id === threadId)
}

export async function openPicker($: EngineInterface, context: QuickQuestionContext) {
  await update($, picker, () => context)
  await update($, isShowingAllRecent, () => false)
  await update($, activeId, () => null)
}

export async function showAllRecent($: EngineInterface) {
  await update($, isShowingAllRecent, () => true)
}

export async function showThread($: EngineInterface, threadId: string) {
  await update($, activeId, () => threadId)
}

export function removeThread($: EngineInterface, threadId: string) {
  return update($, threads, (list) => list.filter(({ id }) => id !== threadId))
}

export async function takeNotes($: EngineInterface) {
  let taken: readonly QuickQuestionNote[] = []
  await update($, notes, (list) => {
    taken = list
    return []
  })

  return taken
}

export async function returnNotes($: EngineInterface, taken: readonly QuickQuestionNote[]) {
  await update($, notes, (list) => [
    ...taken,
    ...list.filter(({ id }) => !taken.some((note) => note.id === id)),
  ])
}

export async function addNote($: EngineInterface, note: QuickQuestionNote) {
  await update($, notes, (list) => [...list.filter(({ id }) => id !== note.id), note])
}

export async function removeNote($: EngineInterface, noteId: string) {
  await update($, notes, (list) => list.filter(({ id }) => id !== noteId))
}

export async function startThread(
  $: EngineInterface,
  picked: string,
  context: QuickQuestionContext,
) {
  const thread: QuickQuestionThread = { id: crypto.randomUUID(), picked, context, turns: [] }
  await update($, threads, (list) => [...list.filter(({ turns }) => turns.length > 0), thread])
  await showThread($, thread.id)

  return thread.id
}

export function addTurn($: EngineInterface, threadId: string, turn: QuickQuestionTurn) {
  return update($, threads, (list) => [
    ...list.filter(({ id }) => id !== threadId),
    ...list
      .filter(({ id }) => id === threadId)
      .map((thread) => ({ ...thread, turns: [...thread.turns, turn] })),
  ])
}

export function settleTurn(
  $: EngineInterface,
  turnId: string,
  outcome: Pick<QuickQuestionTurn, 'status' | 'text'>,
) {
  return update($, threads, (list) =>
    list.map((thread) => ({
      ...thread,
      turns: thread.turns.map((turn) =>
        turn.id === turnId && turn.status === 'answering' ? { ...turn, ...outcome } : turn,
      ),
    })),
  )
}

export function failInterruptedTurns($: EngineInterface) {
  return update($, threads, (list) =>
    list.map((thread) => ({
      ...thread,
      turns: thread.turns.map((turn) =>
        turn.status === 'answering'
          ? { ...turn, status: 'failed' as const, text: 'Interrupted. Ask again.' }
          : turn,
      ),
    })),
  )
}
