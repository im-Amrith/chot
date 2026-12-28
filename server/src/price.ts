const UNITS = 'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(' ')
const TENS = ['twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety']

const unitWords = UNITS.slice(1, 10).join('|')
const tenWords = TENS.join('|')

const unit = (word: string) => UNITS.indexOf(word)
const ten = (word: string) => (TENS.indexOf(word) + 2) * 10

const BIG: Record<string, number> = { hundred: 100, thousand: 1000, million: 1e6, billion: 1e9 }

/** "twenty five" -> 25, "six fifty" -> 6.50, "seven dollars and fifty cents" -> 7.50 dollars, "$1 million" -> $1000000 */
export function wordsToDigits(text: string): string {
  return text
    .replace(/(\d),(?=\d{3}\b)/g, '$1')
    .replace(new RegExp(`\\b(${tenWords})[\\s-](${unitWords})\\b`, 'g'), (_, t, u) => `${ten(t) + unit(u)}`)
    .replace(new RegExp(`\\b(${unitWords})\\s(${tenWords})\\b`, 'g'), (_, u, t) => `${unit(u)}.${ten(t)}`)
    .replace(new RegExp(`\\b(${tenWords})\\b`, 'g'), (_, t) => `${ten(t)}`)
    .replace(new RegExp(`\\b(${UNITS.join('|')})\\b`, 'g'), (_, u) => `${unit(u)}`)
    .replace(/\b(\d+(?:\.\d+)?|a) (hundred|thousand|million|billion)\b/g, (_, n, big) => `${(n === 'a' ? 1 : Number(n)) * BIG[big]!}`)
    .replace(/\b(\d+) dollars?(?: and)? (\d{1,2}) cents?\b/g, (_, d, c) => `${d}.${c.padStart(2, '0')} dollars`)
}

/** Every number said, whether or not it is an offer. */
export function amountsIn(text: string): number[] {
  return (wordsToDigits(text.toLowerCase()).match(/\d+(?:\.\d+)?/g) ?? []).map(Number)
}

/** Amounts of money, written as "$8", "8 dollars" or "eight bucks". */
export function moneyIn(text: string): number[] {
  const matches = wordsToDigits(text.toLowerCase()).matchAll(
    /\$\s?(\d+(?:\.\d+)?)|\b(\d+(?:\.\d+)?)\s(?:dollars?|bucks)\b/g,
  )
  return [...matches].map((match) => Number(match[1] ?? match[2]))
}

/** Amounts that are someone else's price, an old price or a discount. */
const NOT_AN_OFFER_BEFORE = /\b(?:than|instead of|not|was|from|normally|usually|save|discount(?: of)?)\s+(?:(?:his|her|their|the|a|my|for|at)\s+)?$/
const NOT_AN_OFFER_AFTER = /^\s*(?:off|discount|cheaper|less|more)\b/

/**
 * Finds the price offered in a pitch, for the mock tourist. The last clear amount wins,
 * so "it was 10 dollars, now 7 dollars" gives 7. Returns null when unsure.
 */
export function parseOfferPrice(transcript: string): number | null {
  const text = wordsToDigits(transcript.toLowerCase())
  const amount = String.raw`(\d+(?:\.\d{1,2})?)`

  const find = (pattern: RegExp): number | null => {
    let price: number | null = null
    for (const match of text.matchAll(pattern)) {
      const before = text.slice(0, match.index)
      const after = text.slice(match.index + match[0].length)
      if (NOT_AN_OFFER_BEFORE.test(before) || NOT_AN_OFFER_AFTER.test(after)) continue
      price = Number(match[1] ?? match[2])
    }
    return price
  }

  const withCurrency = find(new RegExp(String.raw`\$\s?${amount}(?: dollars?)?|\b${amount}\s?(?:dollars?|bucks|usd)\b`, 'g'))
  if (withCurrency !== null) return withCurrency

  // A bare number counts only after a price cue and when it is not counting something ("for 2 hats").
  const bare = find(
    new RegExp(
      String.raw`(?<=\b(?:for|only|just|at|is|to|about)\s)${amount}(?=\s*(?:$|[.,!?]|(?:and|but|because|so|for|if|ok|okay|only|total|today|my|sir|now|please|deal)\b))`,
      'g',
    ),
  )
  return bare !== null && bare >= 2 ? bare : null
}
