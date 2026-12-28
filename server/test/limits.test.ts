import type { IncomingMessage } from 'node:http'
import { TOURISTS } from '@chot/shared/tourists'
import { createRound } from '@chot/shared'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createAiBrain } from '../src/aiBrain'
import type { PitchContext } from '../src/brain'
import { Doorman, Quota, cappedFetch, readLimits, shareBrain, visitorOf } from '../src/limits'
import { judgeWithMock, mockBrain } from '../src/mockBrain'

const context: PitchContext = {
  tourist: TOURISTS.backpacker,
  player: 'A',
  transcript: 'My hat is 6 dollars because it is strong',
  players: createRound(TOURISTS.backpacker, 'A').players,
  history: [],
}
const from = (remoteAddress: string, headers: Record<string, string> = {}) =>
  ({ socket: { remoteAddress }, headers }) as unknown as IncomingMessage

describe('limits', () => {
  beforeEach(() => void vi.useFakeTimers())
  afterEach(() => void vi.useRealTimers())

  it('counts per key and starts again after the window', () => {
    const quota = new Quota(2, 1000)
    expect([quota.take('a'), quota.take('a'), quota.take('a'), quota.take('b')]).toEqual([true, true, false, true])
    vi.advanceTimersByTime(1001)
    expect(quota.take('a')).toBe(true)
    expect(new Quota(0, 1000).take('a')).toBe(false)
  })

  it('stops calling the provider at the daily limit, without a retry', async () => {
    const request = vi.fn(async () => new Response('nonsense', { status: 500 }))
    const brain = createAiBrain(
      { baseUrl: 'http://ai', apiKey: 'k', model: 'm' },
      { fetch: cappedFetch(3, request as unknown as typeof fetch) },
    )
    for (let i = 0; i < 5; i++) await expect(brain.judge(context)).rejects.toThrow()
    expect(request).toHaveBeenCalledTimes(3)
  })

  it('gives each visitor a share of the AI, across all their games', async () => {
    const judge = vi.fn(async (c: PitchContext) => judgeWithMock(c))
    const brainFor = shareBrain({ isMock: false, judge }, 2)
    await brainFor('1.1.1.1').judge(context)
    await brainFor('1.1.1.1').judge(context)
    await expect(brainFor('1.1.1.1').judge(context)).rejects.toThrow('share')
    await brainFor('2.2.2.2').judge(context)
    expect(judge).toHaveBeenCalledTimes(3)
    expect(shareBrain(mockBrain, 0)('1.1.1.1')).toBe(mockBrain)
  })

  it('believes the address header only behind the host that sets it', () => {
    const headers = { 'x-real-ip': '9.9.9.9' }
    expect(visitorOf(from('5.5.5.5', headers), {})).toBe('5.5.5.5')
    expect(visitorOf(from('10.0.0.1', headers), { RAILWAY_ENVIRONMENT_NAME: 'production' })).toBe('9.9.9.9')
    // Without the header, strangers share one allowance instead of having none.
    expect(visitorOf(from('127.0.0.1'), { RAILWAY_ENVIRONMENT_NAME: 'production' })).toBe('unknown')
    expect(visitorOf(from('::ffff:127.0.0.1'), {})).toBeNull()
    expect(visitorOf(from('2001:db8:1:2:aaaa::1'), {})).toBe(visitorOf(from('2001:db8:1:2:bbbb::9'), {}))
  })

  it('limits connections, games and guesses per visitor, but not on this computer', () => {
    const doorman = new Doorman()
    const count = (run: () => boolean) => Array.from({ length: 100 }, run).filter(Boolean).length
    expect(count(() => doorman.enter('a'))).toBe(60)
    doorman.exit('a')
    expect(doorman.enter('a')).toBe(true)
    expect(count(() => doorman.mayOpenGame('a'))).toBe(40)
    expect(count(() => doorman.enter(null) && doorman.mayOpenGame(null))).toBe(100)
  })

  it('stops trying codes after 30 wrong ones, then forgives', () => {
    const doorman = new Doorman()
    for (let i = 0; i < 30; i++) {
      expect(doorman.mayTryCode('a')).toBe(true)
      doorman.countWrongCode('a')
    }
    expect(doorman.mayTryCode('a')).toBe(false)
    expect(doorman.mayTryCode('b')).toBe(true)
    vi.advanceTimersByTime(5 * 60 * 1000 + 1)
    expect(doorman.mayTryCode('a')).toBe(true)
  })

  it('reads limits, and falls back to safe ones', () => {
    expect(readLimits({})).toEqual({ aiPerDay: 90, aiPerVisitor: 48 })
    expect(readLimits({ AI_DAILY_LIMIT: '500', AI_VISITOR_DAILY_LIMIT: '0' })).toEqual({ aiPerDay: 500, aiPerVisitor: 0 })
    expect(readLimits({ AI_DAILY_LIMIT: 'lots', AI_VISITOR_DAILY_LIMIT: '-5' })).toEqual({ aiPerDay: 90, aiPerVisitor: 48 })
  })
})
