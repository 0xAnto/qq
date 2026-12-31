# Quick Question

Ask a side question about a reply. The answer shows in a pane, and the question does not go into the main chat.

This repo has a mod for Claude Code (`mod/`). A browser extension for Claude, ChatGPT and Gemini is planned, but it is not built yet. See [SPEC.md](SPEC.md).

## Install the mod

You need Claude Code 2.1.358 or later. To find your version, run `claude --version`.

From your shell:

```sh
claude plugin marketplace add 0xAnto/qq
claude plugin install quick-question@qq
```

Or inside a Claude Code session:

```text
/plugin marketplace add 0xAnto/qq
/plugin install quick-question@qq
```

Then start a new session, or run `/reload-plugins`.

To try a local clone without an install, run this command in the clone:

```sh
claude --plugin-dir ./mod
```

### Update

```sh
claude plugin marketplace update qq
claude plugin update quick-question@qq
```

### Uninstall

```sh
claude plugin uninstall quick-question@qq
claude plugin marketplace remove qq
```

## Use

### Highlight and ask

1. Turn on fullscreen mode: `/tui fullscreen`.
2. Highlight text in a reply with the mouse. After a short delay, a box opens above the prompt.
3. Press a number while the main prompt is empty, or click an option:

| Key | Action |
| --- | --- |
| 1 | Type a question in the pane |
| 2 | Say it simply |
| 3 | Show an example |
| 4 | Why does it matter? |
| 0 | Dismiss |

The answer shows in the pane. If the main prompt already has text, the numbers are typed as usual. Text from more than one reply does not open the box.

### Use the pane

1. Type `/qq` to open the pane.
   - If you highlighted text with the mouse, the pane uses that text. This needs fullscreen mode (`/tui fullscreen`).
   - If not, the pane lists the paragraphs of the last complete reply. Pick one.
2. Press "Say it simply", "Show an example" or "Why does it matter?", or type a question.

To ask about the last reply directly, type `/qq <question>`.

- The pane lists your last three side questions first. Select one to read its answers again. "Show all" shows the older ones.
- "Close" keeps a question in the list. "Delete" removes it.
- You can ask follow-up questions.
- You can ask several questions at once, also while Claude works.
- "Go deeper" gets a fuller answer with the whole chat as context.
- "Tell the main chat" adds a hidden one-line note to your next message. The pane shows the note first, with a "Remove" button. It never sends anything by itself.
- Side questions last only for the session.

In a wide fullscreen terminal, the pane is beside the chat. If not, it is above the prompt.

| Key | Action |
| --- | --- |
| Ctrl+X, then Tab | Focus the pane |
| Tab | Move in the pane |
| Enter | Press the selected button |
| Esc | Return to the prompt |

## Cost

- The mod uses your Claude Code login. You do not need an extra key.
- Answers use Haiku. They count toward your plan or API usage.
- "Go deeper" uses the model of your session with the whole chat. This is not always a bigger model.
- "Go deeper" costs less when the prompt cache is warm, because it reads the cache. It costs more when the cache is not warm.

## Data

- Each question sends the picked text, the reply it came from and up to 4 messages before that reply. Your question goes with them.
- "Go deeper" sends the whole chat.
- The data goes to the same provider that Claude Code already uses. The mod sends nothing to other places.
- The mod saves nothing across sessions.

## Legal

This project is not affiliated with Anthropic, OpenAI or Google. License: [MIT](LICENSE).
