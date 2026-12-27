import type { TouristId } from '@chot/shared'

export interface SpeakOptions {
  /** Leaves room for a big moment before the line starts. */
  delayMs?: number
  onStart?: () => void
}

/** `guide` reads the better sentences after a round, clearly and a little slowly. */
export type VoiceId = TouristId | 'guide'

/** The tourist's voice. Swap `browserVoice` for another implementation to change the source. */
export interface TouristVoice {
  /** Resolves when the line has finished, failed or been cancelled. */
  speak(text: string, voice: VoiceId, options?: SpeakOptions): Promise<void>
  cancel(): void
}

/** Preferred voices, best first. Edge has the "Online" ones, Chrome the "Google" ones. */
const STYLES: Record<VoiceId, { voices: RegExp[]; pitch: number; rate: number }> = {
  backpacker: {
    voices: [/Guy Online/, /Andrew Online/, /Google US English/, /Microsoft Mark/, /Alex/],
    pitch: 1,
    rate: 1.1,
  },
  grandpa: {
    voices: [/Ryan Online/, /Thomas Online/, /Google UK English Male/, /Microsoft (?:David|George)/, /Daniel/],
    pitch: 0.75,
    rate: 0.88,
  },
  influencer: {
    voices: [/Aria Online/, /Jenny Online/, /Google UK English Female/, /Microsoft Zira/, /Samantha/],
    pitch: 1.35,
    rate: 1.15,
  },
  guide: {
    voices: [/Jenny Online/, /Aria Online/, /Google US English/, /Microsoft Zira/, /Samantha/],
    pitch: 1,
    rate: 0.9,
  },
}

/** Room echo dies away before the microphone may open. */
const SILENCE_AFTER_MS = 250

// Browsers sometimes never report the start or end of a line, so check on it ourselves.
const CHECK_MS = 250
const MAX_START_MS = 3000
const maxSpeakingMs = (text: string, rate: number) => 2000 + (text.split(/\s+/).length * 500) / rate

const synth = window.speechSynthesis as SpeechSynthesis | undefined
// Voices load in the background. Asking early makes them ready for the first line.
synth?.getVoices()

function pickVoice(voiceId: VoiceId): SpeechSynthesisVoice | null {
  const english = synth?.getVoices().filter((voice) => voice.lang.startsWith('en')) ?? []
  for (const pattern of STYLES[voiceId].voices) {
    const voice = english.find((v) => pattern.test(v.name))
    if (voice) return voice
  }
  return english[0] ?? null
}

/** English voices cannot read this one, so spell it the way it sounds. */
const forEnglishVoice = (text: string) => text.replace(/phở/gi, 'fuh')

// Kept here because Chrome can drop a line's events if nothing holds on to it.
let speaking: { utterance: SpeechSynthesisUtterance; done: () => void } | null = null

export const browserVoice: TouristVoice = {
  speak(text, voiceId, { delayMs = 0, onStart } = {}) {
    browserVoice.cancel()
    if (!synth) return Promise.resolve()
    return new Promise((resolve) => {
      const utterance = new SpeechSynthesisUtterance(forEnglishVoice(text))
      const { pitch, rate } = STYLES[voiceId]
      utterance.voice = pickVoice(voiceId)
      utterance.lang = utterance.voice?.lang ?? 'en-US'
      utterance.pitch = pitch
      utterance.rate = rate
      let startedAt: number | null = null
      const askedAt = Date.now() + delayMs
      const watchdog = setInterval(() => {
        const now = Date.now()
        const stuck =
          startedAt === null
            ? now - askedAt > MAX_START_MS
            : !synth.speaking || now - startedAt > maxSpeakingMs(text, rate)
        if (!stuck) return
        // Silence it first, so a late voice can never talk into the microphone.
        synth.cancel()
        finishSoon()
      }, CHECK_MS)
      const mine = {
        utterance,
        done: () => {
          clearInterval(watchdog)
          clearTimeout(wait)
          resolve()
        },
      }
      const finish = () => {
        if (speaking === mine) speaking = null
        mine.done()
      }
      const finishSoon = () => {
        clearInterval(watchdog)
        setTimeout(finish, SILENCE_AFTER_MS)
      }
      utterance.onstart = () => {
        startedAt = Date.now()
        onStart?.()
      }
      utterance.onend = finishSoon
      utterance.onerror = finish
      speaking = mine
      const wait = setTimeout(() => synth.speak(utterance), delayMs)
    })
  },

  cancel() {
    if (synth?.speaking || synth?.pending) synth.cancel()
    speaking?.done()
    speaking = null
  },
}
