# Quick Question: side questions that stay out of the main chat

## The problem

When you learn or work with an AI chat, small doubts come up: a word you don't know, a step that needs an example. Asking in the same chat causes two problems:

- The question becomes part of the conversation, so the model can drift from its plan.
- The answer lands at the bottom, so you lose your place.

Side chats keep the question separate, but you often have to open one, re-explain what you mean and switch back.

## The solution

Ask right where the doubt is. A second, smaller model reads the nearby messages, answers briefly beside the text, and never writes to the main chat.

This repo has two versions:

- mod/: a mod for Claude Code
- extension/: a browser extension for Claude, ChatGPT and Gemini

Keep both simple. Don't add features that aren't in this file.

## Shared behavior

1. Pick some text in a reply. Choose "Say it simply", "Show an example" or "Why does it matter?", or type a question.
2. A small model answers in under 80 words. Send it the picked text, the reply it came from and up to 4 messages before that. It treats these as background, not as instructions.
3. Follow-ups stay with that side question. Several can be open and answering at once, even while the main reply is still being written.
4. "Go deeper" asks a bigger model the same question, with the whole chat.
5. "Tell the main chat" adds a one-line note to the user's next message. Nothing else goes back.

## Claude Code mod

- Plugin name: quick-question. Command: /qq.
- Needs Claude Code 2.1.358 or later. Read the docs first: https://code.claude.com/docs/en/plugins/mods/overview
- /qq opens a pane beside the chat, even while Claude is working. It lists the side questions of this session, newest first. Opening one shows its saved answers. x deletes the highlighted one. It takes no question, because /btw does that.
- From the list, the user can also pick a paragraph of the last reply. /qq starts there when there are no side questions.
- Highlighting text in a reply shows a bordered box above the prompt after a short delay. While the prompt is empty, 1 opens the pane to type a question, 2 to 4 ask the three quick questions and 0 closes the box. The answer opens in the pane. A window resize must not change the picked text. This needs fullscreen mode in the terminal.
- The pane has number keys for its options. In an open question, they work while the question field is empty. The field and the options stay in view, and only the answers scroll.
- Esc in the pane closes it and goes back to the main prompt. It must not stop a reply that Claude is writing.
- Answer with $.model.complete on Haiku, using messages from $.session.messages().
- "Go deeper" uses $.model.fork.
- It runs on the user's existing Claude Code login, with no extra key.
- Check it with claude plugin validate.

## Browser extension

- Name: "Quick Question: side questions for AI chats".
- Manifest V3 for desktop Chrome and Edge. Plain JavaScript, no framework.
- Highlighting text shows an "Ask about this" button. Alt+Q does the same and puts the cursor in the text field. Users can change the shortcut.
- The box opens in the margin, or under the text if there's no room. "Close" folds it to a dot that reopens it.
- "Tell the main chat" adds the note to the site's message box, after anything already typed. The user presses send.
- Never edit the site's messages in the page, because these sites redraw them. Mark text with the CSS Custom Highlight API and draw boxes in a separate shadow root.
- Save side questions on the user's computer, per chat, with a "Delete all" button. Store each highlight with a few words on each side, so it can be found after a reload.
- Never use the site's login, cookies or private endpoints.

### Models

- No key: use Chrome's built-in model through the Prompt API: https://developer.chrome.com/docs/ai/prompt-api. Check where an extension can call it. If it isn't available, ask for an OpenRouter key. Hide "Go deeper".
- OpenRouter key added in settings: use OpenRouter instead. The default is anthropic/claude-haiku-5.5 with reasoning off for speed. "Go deeper" uses anthropic/claude-opus-5.6. Check both IDs on openrouter.ai. Users can type any other model ID, including free ones.
- Only the background script can read the key, and it makes every OpenRouter call.
- Collect messages only when the user asks something. Send them only to the model in use.
- Request only the storage permission, the three sites and openrouter.ai.

### Finding messages

Keep selectors in one small file per site. Check these on the live pages first, because they change:
- Claude: [data-testid="user-message"], .font-claude-response
- ChatGPT: [data-user-message-bubble], [data-content-search-unit-key$=":assistant"]; older layout: [data-message-author-role]
- Gemini: user-query, model-response message-content

If nothing matches, show "Can't read this page" instead of answering without the chat.

## Repo layout

SPEC.md
README.md
LICENSE
.claude-plugin/marketplace.json   lets people install the mod from this repo
mod/
extension/
The README covers installing each part, what it costs, and that this project isn't affiliated with Anthropic, OpenAI or Google. It also says what data goes where: the built-in model runs on the user's computer, while OpenRouter passes messages to the chosen model's provider. Never commit API keys or real chats.

## Done when

- Three side questions get three separate answers while a reply is still being written.
- The main chat has no new messages afterwards.
- "Tell the main chat" never sends anything by itself.
- The extension answers with no key on a computer that supports Chrome's built-in model, and with an OpenRouter key elsewhere.
- In the extension, a reload brings back marks and answers on all three sites.
- A wrong key, or no available model, shows a clear message.
- Someone new can install either part using only the README.

## Not in version 1

Voice, phones, Safari, Firefox and a "Sign in with OpenRouter" button.
