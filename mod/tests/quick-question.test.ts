import { expect, mock, test } from 'claude-code/testing'
import type { Engine, MockClock } from 'claude-code/testing'
import type { On } from 'claude-code'

const PANE = {
  plugin: 'quick-question',
  component: 'Pane',
  requestId: 'quick-question',
  props: {
    title: 'Quick question',
    isFocused: true,
    bodyColumns: 60,
    placement: 'dock',
    scroll: { offset: 0, bodyRows: 40 },
    view: {},
  },
} as const

const usage = {
  input_tokens: 0,
  output_tokens: 0,
  cache_read_input_tokens: 0,
  cache_creation_input_tokens: 0,
}
const answered = (text: string) => ({ value: { isAnswered: true as const, text, usage } })
const row = (role: 'user' | 'assistant', text: string) => ({ role, text, toolUses: [] })

const CODE_BLOCK = '```js\nconst a = 1\n\nconst b = 2\n```'
const LAST_REPLY = `Rivers **erode** rock.\n\n${CODE_BLOCK}\n\nDeltas form at the sea.`
const CHAT = [
  row('user', 'message one'),
  row('assistant', 'message two'),
  row('user', '<system-reminder>hidden reminder</system-reminder>message three'),
  row('assistant', ''),
  row('user', '<command-name>/model</command-name><command-args></command-args>'),
  row('user', '<bash-input>cat notes</bash-input>'),
  row('user', '<bash-stdout>shell output</bash-stdout><bash-stderr></bash-stderr>'),
  row('user', '<task-notification>task output</task-notification>'),
  row('assistant', 'Glaciers carve *wide* valleys.'),
  row('user', '<system-reminder>only a reminder</system-reminder>'),
  row('user', 'message five'),
  row('assistant', LAST_REPLY),
]

type Session = {
  messages?: ReturnType<typeof row>[]
  selection?: string
  complete?: (prompt: string, clock: MockClock) => unknown
}

const setUp = (on: On, session: Session = {}) => {
  const { complete } = session
  const clock = mock.clock(on)
  const prompts: string[] = []
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('ui.focus', { plugin: '*' }, () => ({}))
  on('ui.selection', () => ({
    value: session.selection === undefined ? undefined : { text: session.selection },
  }))
  on('session.messages', () => ({ value: session.messages ?? CHAT }))
  on('model.complete', (_, e) => {
    prompts.push(e.prompt)

    return (complete?.(e.prompt, clock) ?? answered('Short answer.')) as ReturnType<typeof answered>
  })

  return { clock, prompts }
}

const ask = ($: Engine, args = '') =>
  $.command.run({
    command: 'qq',
    args,
    origin: { kind: 'composer' },
    presentation: { isFullscreen: true, columns: 120 },
  })

const openPane = async (
  $: Engine,
  surface: 'terminal' | 'desktop' | 'vscode' | 'mobile' = 'terminal',
) => {
  const ui = await $.ui.mount({ ...PANE, surface })
  const keyOf = async (type: 'Button' | 'Input', text?: string | RegExp) =>
    (await ui.find({ type, text }))?.key ?? `missing ${type} ${text}`

  return {
    shows: async (text: string) => JSON.stringify(await ui.drawn()).includes(text),
    order: async (texts: string[]) => {
      const drawn = JSON.stringify(await ui.drawn())
      const positions = texts.map((text) => drawn.indexOf(text))

      return positions.every((position, index) => position > (positions[index - 1] ?? -1))
    },
    press: async (label: string | RegExp) => ui.press({ key: await keyOf('Button', label) }),
    type: async (text: string) => ui.input({ key: await keyOf('Input'), text }),
  }
}

test('the picker lists paragraphs and keeps a code block whole', async ($, on) => {
  const { clock, prompts } = setUp(on)

  expect(await ask($)).toEqual({})
  const pane = await openPane($)
  expect(await pane.shows('Rivers erode rock.')).toBe(true)
  expect(await pane.shows('Deltas form at the sea.')).toBe(true)
  await pane.press(/const a/)
  await pane.press('Say it simply')
  await clock.settle()

  expect(prompts[0]).toContain(`<picked_text>\n${CODE_BLOCK}\n</picked_text>`)
  expect(prompts[0]).toContain('Question about the picked text: Say it simply')
  expect(await pane.shows('Short answer.')).toBe(true)
})

test('the prompt holds the reply and four earlier messages, without reminders', async ($, on) => {
  const { clock, prompts } = setUp(on, {
    messages: [row('user', 'message zero'), ...CHAT],
    selection: 'erode rock',
  })

  await ask($, 'What is that?')
  await clock.settle()

  expect(prompts[0]).toContain(LAST_REPLY)
  expect(prompts[0]).toContain('message two')
  expect(prompts[0]).toContain('message five')
  expect(prompts[0]).not.toContain('message one')
  expect(prompts[0]).not.toContain('reminder')
})

test('the pane draws on every surface', async ($, on) => {
  const { clock } = setUp(on)

  for (const surface of ['terminal', 'desktop', 'vscode', 'mobile'] as const) {
    await ask($)
    const pane = await openPane($, surface)
    await pane.press('Deltas form at the sea.')
    await pane.press('Show an example')
    await clock.settle()
    expect(await pane.shows('Short answer.')).toBe(true)
    await pane.press('Close')
    expect(await pane.shows('Short answer.')).toBe(false)
  }
})

test('a selection skips the picker and uses the reply it came from', async ($, on) => {
  const { clock, prompts } = setUp(on, { selection: 'carve wide\n  valleys' })

  await ask($)
  const pane = await openPane($)
  await pane.type('Why wide?')
  await clock.settle()

  expect(prompts[0]).toContain('<reply>\nGlaciers carve *wide* valleys.\n</reply>')
  expect(prompts[0]).not.toContain('Deltas')
})

test('/qq with a question asks about the last reply', async ($, on) => {
  const { clock, prompts } = setUp(on)

  expect(await ask($, 'What is a delta?')).toEqual({})
  await clock.settle()

  expect(prompts[0]).toContain(`<picked_text>\n${LAST_REPLY}\n</picked_text>`)
  expect(prompts[0]).toContain('Question about the picked text: What is a delta?')
})

test('an empty chat says there is no reply yet', async ($, on) => {
  const { prompts } = setUp(on, { messages: [] })

  await ask($, 'What?')

  expect(await (await openPane($)).shows('No reply to ask about yet.')).toBe(true)
  expect(prompts).toEqual([])
})

test('three open questions keep their own answers when replies come out of order', async ($, on) => {
  const delays = { first: 3000, second: 1000, third: 2000 }
  const { clock } = setUp(on, {
    complete: async (prompt, { sleep }) => {
      const name = (['first', 'second', 'third'] as const).find((word) => prompt.endsWith(word))
      await sleep(delays[name ?? 'first'])

      return answered(`Answer to ${name}.`)
    },
  })

  for (const question of ['first', 'second', 'third']) await ask($, question)
  await clock.settle()
  const pane = await openPane($)
  expect(await pane.shows('first (answering)')).toBe(true)
  await clock.advance(1000)
  await clock.advance(1000)
  await clock.advance(1000)

  expect(await pane.shows('Answer to third.')).toBe(true)
  await pane.press('first')
  expect(await pane.shows('Answer to first.')).toBe(true)
  expect(await pane.shows('Answer to second.')).toBe(false)
  await pane.press('second')
  expect(await pane.shows('Answer to second.')).toBe(true)
})

test('shell output and task notifications stay out of the prompt', async ($, on) => {
  const { clock, prompts } = setUp(on)

  await ask($, 'What is a delta?')
  await clock.settle()

  expect(prompts[0]).not.toContain('shell output')
  expect(prompts[0]).not.toContain('task output')
  expect(prompts[0]).toContain('message two')
})

test('a follow-up carries the earlier turns', async ($, on) => {
  const { clock, prompts } = setUp(on)

  await ask($, 'What is a delta?')
  await clock.settle()
  await (await openPane($)).type('And an estuary?')
  await clock.settle()

  expect(prompts[1]).toContain('<question>\nWhat is a delta?\n</question>')
  expect(prompts[1]).toContain('<answer>\nShort answer.\n</answer>')
  expect(prompts[1]).toContain('Question about the picked text: And an estuary?')
})

test('go deeper sends the same question to the fork and explains an empty chat', async ($, on) => {
  const { clock } = setUp(on)
  const forks: string[] = []
  on('model.fork', (_, e) => {
    forks.push(e.prompt)
    if (forks.length > 1) return answered('A longer answer.')

    return { value: { isAnswered: false, reason: 'nothing-to-fork', usage } }
  })

  await ask($, 'What is a delta?')
  await clock.settle()
  const pane = await openPane($)
  await pane.press('Go deeper')
  await clock.settle()
  expect(await pane.shows('Go deeper needs one finished reply first.')).toBe(true)
  await pane.press('Go deeper')
  await clock.settle()

  expect(await pane.shows('A longer answer.')).toBe(true)
  expect(forks[1]).toContain('<answer>\nShort answer.\n</answer>')
  expect(forks[1]).toContain('Question about the picked text: What is a delta?')
})

test('failed and refused calls show a clear message', async ($, on) => {
  const { clock } = setUp(on, {
    complete: (prompt) =>
      prompt.endsWith('limit')
        ? {
            value: {
              isAnswered: false,
              reason: 'api-error',
              status: 429,
              error: 'rate_limit',
              usage,
            },
          }
        : { deny: 'haiku is blocked' },
  })

  await ask($, 'limit')
  await clock.settle()
  const pane = await openPane($)
  expect(await pane.shows('You reached a usage limit.')).toBe(true)
  await pane.type('blocked')
  await clock.settle()
  expect(await pane.shows('haiku is blocked')).toBe(true)
})

test('a reload marks unfinished answers and ignores their late replies', async ($, on) => {
  const { clock } = setUp(on, {
    complete: async (_, { sleep }) => {
      await sleep(1000)

      return answered('Late answer.')
    },
  })
  on('session.start', () => ({ cwd: '/' }))
  on('command.register', () => ({ value: { command: 'qq' } }))

  await ask($, 'What?')
  await clock.settle()
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  await clock.advance(1000)

  const pane = await openPane($)
  expect(await pane.shows('Interrupted. Ask again.')).toBe(true)
  expect(await pane.shows('Late answer.')).toBe(false)
})

test('a note waits for the next prompt the user sends', async ($, on) => {
  const { clock } = setUp(on, { complete: () => answered('Line one.\nLine two.') })
  const submitted: { text: string; context: readonly string[] }[] = []
  on('prompt.submit', (_, { text, context = [] }) => {
    submitted.push({ text, context })

    return text === 'blocked' ? { drop: 'no' } : { text }
  })

  await ask($, 'What is a delta?')
  await clock.settle()
  const pane = await openPane($)
  await pane.press('Tell the main chat')
  expect(submitted).toEqual([])
  expect(await pane.shows('Goes with your next message:')).toBe(true)

  await $.prompt.submit({ text: 'from a task', wait: false, origin: { kind: 'task-notification' } })
  await $.prompt.submit({ text: 'blocked', wait: false, origin: { kind: 'composer' } })
  await $.prompt.submit({ text: 'next', wait: false, origin: { kind: 'composer' } })
  await $.prompt.submit({ text: 'after', wait: false, origin: { kind: 'composer' } })

  expect(submitted.map(({ context }) => context.length)).toEqual([0, 1, 1, 0])
  expect(submitted[2]?.context[0]).toContain('What is a delta? Answer: Line one. Line two.')
  expect(submitted[2]?.context[0]).not.toContain('\n')
  expect(await pane.shows('Goes with your next message:')).toBe(false)
})

test('two quick prompts do not both carry the same note', async ($, on) => {
  const { clock } = setUp(on)
  const contextSizes: number[] = []
  on('prompt.submit', async (_, { text, context = [] }) => {
    contextSizes.push(context.length)
    await clock.sleep(1000)

    return { text }
  })

  await ask($, 'What is a delta?')
  await clock.settle()
  const pane = await openPane($)
  await pane.press('Tell the main chat')
  const prompts = ['one', 'two'].map((text) =>
    $.prompt.submit({ text, wait: false, origin: { kind: 'composer' } }),
  )
  await clock.advance(1000)
  await clock.advance(1000)
  await Promise.all(prompts)

  expect(contextSizes.toSorted()).toEqual([0, 1])
})

test('Remove takes a note back', async ($, on) => {
  const { clock } = setUp(on)

  await ask($, 'What is a delta?')
  await clock.settle()
  const pane = await openPane($)
  await pane.press('Tell the main chat')
  await pane.press('Remove')

  expect(await pane.shows('Goes with your next message:')).toBe(false)
})

const BAND = {
  plugin: 'quick-question',
  component: 'AbovePrompt',
  requestId: 'above-prompt',
  surface: 'terminal',
  props: {
    hasSurvey: false,
    isCollapsed: false,
    isWorking: false,
    maxRows: 12,
    bodyColumns: 100,
    scroll: { offset: 0, bodyRows: 12 },
    view: {},
  },
} as const

const watchBand = async ($: Engine, on: On, session: Session) => {
  const { clock, prompts } = setUp(on, session)
  on('session.start', () => ({ cwd: '/' }))
  on('command.register', () => ({ value: { command: 'qq' } }))
  on('ui.render', { plugin: 'quick-question' }, () => ({
    type: 'Text',
    props: {},
    children: ['another band'],
  }))
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  const band = await $.ui.mount(BAND)
  const shows = async (text: string) => JSON.stringify(await band.drawn()).includes(text)

  return { band, clock, prompts, shows }
}

test('selected reply text brings up a box that asks about it', async ($, on) => {
  const session: Session = { selection: 'carve wide valleys' }
  const { band, clock, prompts, shows } = await watchBand($, on, session)
  expect(await shows('Ask about')).toBe(false)

  await clock.advance(800)
  expect(await shows('carve wide valleys')).toBe(true)
  expect(await shows('another band')).toBe(true)
  await band.press({ key: 'selection-type' })
  expect(prompts).toEqual([])
  const pane = await openPane($)
  await pane.type('Why wide?')
  await clock.advance(800)

  expect(prompts[0]).toContain('<picked_text>\ncarve wide valleys\n</picked_text>')
  expect(prompts[0]).toContain('<reply>\nGlaciers carve *wide* valleys.\n</reply>')
  expect(await pane.shows('Short answer.')).toBe(true)
  expect(await shows('Ask about')).toBe(false)
})

test('a dismissed box stays away until the selection changes', async ($, on) => {
  const session: Session = { selection: 'erode rock' }
  const { band, clock, shows } = await watchBand($, on, session)
  await clock.advance(800)
  await band.press({ key: 'selection-dismiss' })
  await clock.advance(1600)
  expect(await shows('Ask about')).toBe(false)

  session.selection = 'Deltas form'
  await clock.advance(800)
  expect(await shows('Deltas form')).toBe(true)
  session.selection = undefined
  await clock.advance(800)
  expect(await shows('Ask about')).toBe(false)
})

test('text from outside the replies brings up no box', async ($, on) => {
  const { clock, shows } = await watchBand($, on, { selection: 'message five' })
  await clock.advance(800)

  expect(await shows('Ask about')).toBe(false)
})

test('text selected in an unfinished reply brings up the box when the reply ends', async ($, on) => {
  const messages = [row('user', 'Teach me')]
  on('turn.complete', () => ({ text: '' }))
  const { band, clock, prompts, shows } = await watchBand($, on, {
    messages,
    selection: 'erode rock',
  })
  await clock.advance(800)
  expect(await shows('Ask about')).toBe(false)

  messages.push(row('assistant', LAST_REPLY))
  await $.turn.complete({
    turnId: 'turn',
    reason: 'answer',
    answer: LAST_REPLY,
    durationMs: 0,
    isAborted: false,
  })
  await clock.advance(800)
  expect(await shows('erode rock')).toBe(true)
  await band.press({ key: 'selection-preset-0' })
  await clock.settle()

  expect(prompts[0]).toContain('Question about the picked text: Say it simply')
  expect(await shows('Ask about')).toBe(false)
})

test('the picker lists the three latest questions first and reopens them without a model call', async ($, on) => {
  const session: Session = { complete: (prompt) => answered(`Reply ${prompt.slice(-3)}`) }
  const { clock, prompts } = setUp(on, session)
  for (const question of ['Why one', 'Why two', 'Why six', 'Why ten']) {
    await ask($, question)
    await clock.settle()
  }
  session.messages = []
  await ask($)
  const pane = await openPane($)

  expect(await pane.order(['Recent questions:', 'Why ten', 'Why six', 'Why two'])).toBe(true)
  expect(await pane.shows('No reply to ask about yet.')).toBe(true)
  expect(await pane.shows('Why one')).toBe(false)
  await pane.press('Show all')
  expect(await pane.shows('Why one')).toBe(true)
  await pane.press('Why one')

  expect(await pane.shows('Reply one')).toBe(true)
  expect(prompts).toHaveLength(4)
})

test('Close keeps a question in the list and Delete removes it', async ($, on) => {
  const { clock } = setUp(on)
  await ask($, 'What is a delta?')
  await clock.settle()
  const pane = await openPane($)

  await pane.press('Close')
  expect(await pane.order(['Recent questions:', 'What is a delta?', 'Pick the part'])).toBe(true)
  await pane.press('What is a delta?')
  expect(await pane.shows('Short answer.')).toBe(true)
  await pane.press('Delete')
  expect(await pane.shows('What is a delta?')).toBe(false)
  expect(await pane.shows('Recent questions:')).toBe(false)
})

test('the box waits until the selection stays the same', async ($, on) => {
  const session: Session = { selection: 'erode' }
  const { clock, shows } = await watchBand($, on, session)
  await clock.advance(400)
  expect(await shows('Ask about')).toBe(false)
  session.selection = 'erode rock'
  await clock.advance(400)
  expect(await shows('Ask about')).toBe(false)
  await clock.advance(400)
  expect(await shows('erode rock')).toBe(true)
})

test('a window resize keeps the text that the user selected', async ($, on) => {
  const session: Session = { selection: 'carve wide valleys' }
  const { band, clock } = await watchBand($, on, session)
  await clock.advance(800)
  await band.unmount()

  const narrow = await $.ui.mount({ ...BAND, props: { ...BAND.props, bodyColumns: 60 } })
  session.selection = 'carve'
  await clock.advance(4000)
  expect(JSON.stringify(await narrow.drawn())).toContain('carve wide valleys')

  session.selection = 'erode rock'
  await clock.advance(4000)
  expect(JSON.stringify(await narrow.drawn())).toContain('erode rock')
})
