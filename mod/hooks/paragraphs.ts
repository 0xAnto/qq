const FENCE = /^\s*(`{3,}|~{3,})(.*)$/
const HAS_WORDS = /[\p{L}\p{N}]/u

export const splitParagraphs = (reply: string) => {
  const paragraphs: string[] = []
  let lines: string[] = []
  let openFence = ''

  const finishParagraph = () => {
    const paragraph = lines.join('\n').trimEnd()
    if (HAS_WORDS.test(paragraph)) paragraphs.push(paragraph)
    lines = []
  }

  for (const line of reply.split('\n')) {
    if (openFence === '' && line.trim() === '') {
      finishParagraph()
      continue
    }
    lines.push(line)

    const [, marker = '', rest = ''] = FENCE.exec(line) ?? []
    if (openFence === '') openFence = marker
    else if (marker.startsWith(openFence) && rest.trim() === '') openFence = ''
  }
  finishParagraph()

  return paragraphs
}
