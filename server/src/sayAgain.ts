import type { Improvement } from '@chot/shared'
import { wordsToDigits } from './price'

/** Share of the sentence that must be heard. Low on purpose: speech recognition mishears people too. */
const CLOSE_ENOUGH = 0.6

/** Lower-case words with "it's" and "it is", or "$8" and "eight dollars", made the same. */
function words(text: string): string[] {
  const simple = text
    .toLowerCase()
    .replaceAll('đ', 'd')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replaceAll('’', "'")
    .replace(/\bcan't\b/g, 'can not')
    .replace(/\bwon't\b/g, 'will not')
    .replace(/n't\b/g, ' not')
    .replace(/'s\b/g, ' is')
    .replace(/'re\b/g, ' are')
    .replace(/'ll\b/g, ' will')
    .replace(/'ve\b/g, ' have')
    .replace(/'d\b/g, ' would')
    .replace(/'m\b/g, ' am')
    .replace(/\$\s?(\d+(?:\.\d+)?)(?: dollars?)?/g, '$1 dollars')
  return wordsToDigits(simple).match(/[a-z]+|\d+(?:\.\d+)?/g) ?? []
}

function editDistance(a: string, b: string): number {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i)
  for (let i = 1; i <= a.length; i++) {
    const next = [i]
    for (let j = 1; j <= b.length; j++) {
      next[j] = Math.min(row[j]! + 1, next[j - 1]! + 1, row[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1))
    }
    row = next
  }
  return row[b.length]!
}

/** Forgives a letter or two, such as "dollar" for "dollars". */
function sameWord(a: string, b: string): boolean {
  if (a === b) return true
  const allowed = Math.min(2, Math.floor(Math.min(a.length, b.length) / 4))
  return allowed > 0 && !/\d/.test(a + b) && editDistance(a, b) <= allowed
}

/** How much of `target` was heard in the right order, 0 to 1. */
export function heardShare(transcript: string, target: string): number {
  const said = words(transcript)
  const wanted = words(target)
  if (wanted.length === 0) return 0
  let row = new Array<number>(said.length + 1).fill(0)
  for (const word of wanted) {
    const next = [0]
    said.forEach((other, j) => {
      next.push(sameWord(word, other) ? row[j]! + 1 : Math.max(row[j + 1]!, next[j]!))
    })
    row = next
  }
  return row[said.length]! / wanted.length
}

/** Which better sentence the player has just said, or null. Repeating the old one does not count. */
export function matchImprovement(transcript: string, improvements: Improvement[]): number | null {
  let best: { index: number; share: number } | null = null
  improvements.forEach(({ said, better }, index) => {
    if (words(transcript).join(' ') === words(said).join(' ')) return
    const share = heardShare(transcript, better)
    if (share >= CLOSE_ENOUGH && share > (best?.share ?? 0)) best = { index, share }
  })
  return (best as { index: number } | null)?.index ?? null
}
