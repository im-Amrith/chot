import type { IncomingMessage } from 'node:http'
import { isIPv6 } from 'node:net'
import { AiHttpError } from './aiBrain'
import type { TouristBrain } from './brain'

const HOUR_MS = 60 * 60 * 1000
const DAY_MS = 24 * HOUR_MS

/** Allows `max` uses per key, then none until the window that began with the first use is over. */
export class Quota {
  private readonly used = new Map<string, { count: number; resetAt: number }>()

  constructor(
    private readonly max: number,
    private readonly windowMs: number,
  ) {}

  /** True when the next `take` would be refused. */
  isUsedUp(key: string): boolean {
    const entry = this.used.get(key)
    return this.max <= 0 || (entry !== undefined && entry.resetAt > Date.now() && entry.count >= this.max)
  }

  /** Counts one use. False when there are none left. */
  take(key: string): boolean {
    const now = Date.now()
    const entry = this.used.get(key)
    if (entry && entry.resetAt > now) {
      if (entry.count >= this.max) return false
      entry.count++
      return true
    }
    // Old visitors must not pile up in memory.
    if (this.used.size >= 5000) {
      for (const [old, { resetAt }] of this.used) if (resetAt <= now) this.used.delete(old)
    }
    if (this.max <= 0) return false
    this.used.set(key, { count: 1, resetAt: now + this.windowMs })
    return true
  }
}

/** Who is connecting, or null for this computer itself, which has no personal limits. */
export function visitorOf(request: IncomingMessage, env: NodeJS.ProcessEnv = process.env): string | null {
  let ip = request.socket.remoteAddress ?? 'unknown'
  if (env.RAILWAY_ENVIRONMENT_NAME) {
    // Set by Railway's own proxy. Anywhere else a visitor could write this header themselves.
    ip = String(request.headers['x-real-ip'] ?? 'unknown')
  } else if (ip === '::1' || ip.endsWith('127.0.0.1')) return null
  // One IPv6 home has a huge number of addresses, which share their first half.
  return isIPv6(ip) && !ip.includes('.') ? ip.split(':').slice(0, 4).join(':') : ip
}

const readLimit = (value: string | undefined, fallback: number) => {
  const limit = Number(value?.trim() || NaN)
  return Number.isFinite(limit) && limit >= 0 ? limit : fallback
}

export interface Limits {
  /** Sent to the AI provider by everybody together, counting retries. */
  aiPerDay: number
  /** Pitches judged by the AI for games that one visitor opened. */
  aiPerVisitor: number
}

export function readLimits(env: NodeJS.ProcessEnv): Limits {
  return {
    aiPerDay: readLimit(env.AI_DAILY_LIMIT, 90),
    aiPerVisitor: readLimit(env.AI_VISITOR_DAILY_LIMIT, 48),
  }
}

/**
 * A `fetch` that stops calling the AI provider after `perDay` requests. The game then uses scripted replies.
 * The count is in memory, so a restart begins a new day. A hard limit has to be set at the provider.
 */
export function cappedFetch(perDay: number, request: typeof fetch = fetch): typeof fetch {
  const quota = new Quota(perDay, DAY_MS)
  return async (...args) => {
    if (!quota.take('everyone')) throw new AiHttpError(429, 'daily_limit', 'our own daily limit is used up')
    return request(...args)
  }
}

/** Gives each game a brain that stops using the AI once the visitor who opened it has had their share. */
export function shareBrain(brain: TouristBrain, perVisitor: number): (visitor: string | null) => TouristBrain {
  const quota = new Quota(perVisitor, DAY_MS)
  return (visitor) => {
    if (visitor === null || brain.isMock) return brain
    return {
      isMock: false,
      judge: async (context) => {
        if (!quota.take(visitor)) throw new Error('this visitor has used up their share for today')
        return brain.judge(context)
      },
    }
  }
}

/** Stops one visitor from flooding the server. Generous, because a whole class may share one address. */
export class Doorman {
  private readonly games = new Quota(40, HOUR_MS)
  private readonly guesses = new Quota(30, 5 * 60 * 1000)
  private readonly open = new Map<string, number>()

  /** False when this visitor already has too many connections. */
  enter(visitor: string | null): boolean {
    if (visitor === null) return true
    const count = this.open.get(visitor) ?? 0
    if (count >= 60) return false
    this.open.set(visitor, count + 1)
    return true
  }

  exit(visitor: string | null): void {
    if (visitor === null) return
    const count = (this.open.get(visitor) ?? 1) - 1
    if (count > 0) this.open.set(visitor, count)
    else this.open.delete(visitor)
  }

  mayOpenGame(visitor: string | null): boolean {
    return visitor === null || this.games.take(visitor)
  }

  /** False once somebody is clearly guessing room codes. Then even a right one must not work. */
  mayTryCode(visitor: string | null): boolean {
    return visitor === null || !this.guesses.isUsedUp(visitor)
  }

  countWrongCode(visitor: string | null): void {
    if (visitor !== null) this.guesses.take(visitor)
  }
}
