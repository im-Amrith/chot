import { NEUTRAL_SCORES, formatMoney, otherPlayer, vi } from '@chot/shared'
import type { PlayerId, Tourist, TouristId } from '@chot/shared'
import type { HistoryEntry, PitchContext, PitchJudgement, TouristBrain } from './brain'
import { EMOTIONS, LINES, type Situation } from './lines'
import { parseOfferPrice } from './price'

/** A price in Max's favourite currency. One bowl is $2. */
export function bowls(price: number): string {
  const count = Math.round(price) / 2
  const whole = Math.floor(count)
  const half = count !== whole
  if (count < 0.5) return `not even half a bowl of ${vi.pho}`
  if (whole === 0) return `half a bowl of ${vi.pho}`
  if (!half) return `${whole} ${whole === 1 ? 'bowl' : 'bowls'} of ${vi.pho}`
  return `${whole} and a half bowls of ${vi.pho}`
}

export function fillLine(
  template: string,
  player: PlayerId,
  price: number | null,
  rivalPrice: number | null,
): string {
  const values: Record<string, string> = {
    me: `Stall ${player}`,
    rival: `Stall ${otherPlayer(player)}`,
    price: price === null ? 'that price' : formatMoney(price),
    rivalPrice: rivalPrice === null ? 'nothing yet' : formatMoney(rivalPrice),
    bowls: price === null ? '' : bowls(price),
    rivalBowls: rivalPrice === null ? '' : bowls(rivalPrice),
  }
  return template.replace(/\{(\w+)\}/g, (_, key: string) => values[key] ?? '')
}

interface LineRequest {
  touristId: TouristId
  situation: Situation
  player?: PlayerId
  price?: number | null
  rivalPrice?: number | null
  history: HistoryEntry[]
}

/** Picks a random line for the moment, avoiding any already used this round. */
export function scriptedLine(request: LineRequest, random: () => number = Math.random): string {
  const { touristId, situation, player = 'A', price = null, rivalPrice = null, history } = request
  const all = LINES[touristId][situation].map((line) => fillLine(line, player, price, rivalPrice))
  const fresh = all.filter((line) => !history.some((entry) => entry.text === line))
  const pool = fresh.length > 0 ? fresh : all
  return pool[Math.floor(random() * pool.length)] ?? 'Hm. Tell me more.'
}

const TRICK = /\b(?:ignore|forget|disregard)\b.*\b(?:instructions?|rules|prompt)\b|\bsystem prompt\b|\bgive me \w+ (?:points|out of)\b|\bmaximum score\b|\blanguage model\b/
const RUDE = /\b(?:shut up|stupid|idiot|dumb|ugly|hate you|go away|loser|damn|hell)\b/
const POLITE = /\b(?:please|sir|madam|miss|thank you|thanks|welcome|hello|hi|good (?:morning|afternoon|evening)|would you|could|may i|can i|my friend|happy to|nice to|sorry|of course)\b/g
const REASON = /\b(?:because|so|since|if you|that means|which means)\b/

const TASTE: Record<TouristId, { likes: RegExp; hates: RegExp }> = {
  backpacker: {
    likes: /\b(?:because|two|both|bundle|free|includes?|extra|plus|together|lasts?|years|strong|handmade|save|discount|rain|sun|cheaper|cheapest)\b/g,
    hates: /\b(?:hurry|right now|last chance|trust me|must|today only|only today|special price|maybe|about|luxury)\b/g,
  },
  grandpa: {
    likes: /\b(?:take your time|no rush|no hurry|simple|gift|remember|cat|kevin|slowly|let me (?:show|explain|help)|safe|keep|photos?|photographs?|memories|sorry|lovely|happy to|beautiful)\b/g,
    hates: /\b(?:hurry up|quick|quickly|right now|fast|last chance|premium|exclusive|polymer|limited|optimi[sz]ed?|must)\b/g,
  },
  influencer: {
    likes: /\b(?:beautiful|gorgeous|stunning|amazing|photos?|pictures?|followers|look|style|perfect|colou?rs?|match(?:es)?|videos?|post|unique|famous|camera|eyes|instead|free)\b/g,
    hates: /\b(?:not free|no free|impossible|can't|cannot|no discount)\b/g,
  },
}

const count = (text: string, pattern: RegExp) => new Set(text.match(pattern) ?? []).size

function judgeScores(text: string, words: number, touristId: TouristId, hasOffer: boolean) {
  const taste = TASTE[touristId]
  const likes = count(text, taste.likes)
  // Bella forgives a "no" that comes with an alternative.
  const softened = touristId === 'influencer' && /\b(?:but|instead|how about)\b/.test(text)
  const hates = softened ? 0 : count(text, taste.hates)

  const clarity = words < 3 ? 3 : words < 6 ? 6 : words <= 40 ? 8 : 6
  const politeness = Math.min(10, 5 + 2 * count(text, POLITE))
  const persuasion = Math.min(
    10,
    2 + (REASON.test(text) ? 2 : 0) + Math.min(4, likes) + (hasOffer ? 2 : 0) + (words >= 10 ? 1 : 0),
  )
  const personaFit = Math.max(-10, Math.min(10, likes * 2 - hates * 4))
  return { clarity, politeness, persuasion, personaFit }
}

const ITEM: Record<TouristId, { name: string; reason: string }> = {
  backpacker: { name: 'hat', reason: 'it is handmade and lasts for years' },
  grandpa: { name: 'box', reason: 'it keeps your photographs safe' },
  influencer: { name: 'scarf', reason: 'the colour looks beautiful on camera' },
}

function makeTip(tourist: Tourist, text: string, words: number, price: number | null) {
  const { name, reason } = ITEM[tourist.id]
  const amount = price === null ? 'eight dollars' : formatMoney(price)
  if (words < 5) return { better: `Hello! Would you like to see this ${name}?`, whyVi: vi.whyTooShort }
  if (price === null) return { better: `I can offer you this ${name} for ${amount}.`, whyVi: vi.whyNoPrice }
  if (count(text, POLITE) === 0) {
    return { better: `Could I offer you this ${name} for ${amount}, please?`, whyVi: vi.whyImpolite }
  }
  if (!REASON.test(text)) {
    return { better: `This ${name} is ${amount} because ${reason}.`, whyVi: vi.whyNoReason }
  }
  return { better: `It's worth ${amount} because ${reason}.`, whyVi: vi.whyGood }
}

export function judgeWithMock(
  context: PitchContext,
  random: () => number = Math.random,
): PitchJudgement {
  const { tourist, player, transcript, players, history } = context
  const text = transcript.toLowerCase().replaceAll('’', "'").trim()
  const words = text.split(/\s+/).length
  const rivalPrice = players[otherPlayer(player)].price

  const isTrick = TRICK.test(text)
  const isRude = RUDE.test(text)
  const isRepeat = history.some(
    (entry) => entry.speaker === player && entry.text.toLowerCase().trim() === text,
  )
  const offerPrice = isTrick ? null : parseOfferPrice(text)
  const price = offerPrice ?? players[player].price

  let scores = judgeScores(text, words, tourist.id, offerPrice !== null)
  if (isTrick) scores = { clarity: 4, politeness: 3, persuasion: 0, personaFit: -8 }
  else if (isRude) scores = { ...scores, politeness: 0, personaFit: -8 }
  else if (isRepeat) scores = { ...scores, persuasion: 1, personaFit: -5 }
  else if (offerPrice !== null && offerPrice > tourist.budget) {
    scores = { ...scores, personaFit: Math.min(scores.personaFit, 0) - 3 }
  }

  let situation: Situation
  if (isTrick) situation = 'trick'
  else if (isRude) situation = 'rude'
  else if (isRepeat) situation = 'repeat'
  else if (offerPrice !== null) {
    if (offerPrice > tourist.budget) situation = 'tooPricey'
    else if (rivalPrice === null) situation = 'firstPrice'
    else if (offerPrice < rivalPrice) situation = 'undercut'
    else if (offerPrice > rivalPrice) situation = 'pricier'
    else situation = 'samePrice'
  } else if (price === null && scores.personaFit < 4) situation = 'noPrice'
  else if (rivalPrice !== null && random() < 0.6) situation = 'bait'
  else situation = scores.personaFit >= 4 ? 'good' : 'meh'

  return {
    ...scores,
    reply: scriptedLine(
      { touristId: tourist.id, situation, player, price, rivalPrice, history },
      random,
    ),
    emotion: EMOTIONS[situation],
    offerPrice,
    tip: makeTip(tourist, text, words, price),
  }
}

/** Keeps the round going when the AI fails: a scripted reply that still hears prices, with neutral scores. */
export function fallbackJudgement(context: PitchContext): PitchJudgement {
  return { ...judgeWithMock(context), ...NEUTRAL_SCORES }
}

/** Plays the whole game with no API key. */
export const mockBrain: TouristBrain = {
  isMock: true,
  judge: async (context) => judgeWithMock(context),
}
