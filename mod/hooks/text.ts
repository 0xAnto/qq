export const toOneLine = (text: string) => text.replace(/\s+/g, ' ').trim()

export const shorten = (text: string, limit: number) => {
  const characters = Array.from(toOneLine(text))
  if (characters.length <= limit) return characters.join('')

  return `${characters
    .slice(0, limit - 3)
    .join('')
    .trimEnd()}...`
}

export const toPlainText = (markdown: string) =>
  markdown
    .replace(/^\s*[-*+]\s+/, '')
    .replace(/^\s*[#>]+\s*/gm, '')
    .replace(/\*\*|`+/g, '')
