import type { GameView, PlayerId } from '@chot/shared'
import { TOURISTS } from '@chot/shared/tourists'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mockBrain } from '../src/mockBrain'
import { Room, type RoomMessage } from '../src/room'

/** Repeatable random numbers, so a failure can be replayed. */
function dice(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296
    return seed / 4294967296
  }
}

const SAID = [
  '',
  '   ',
  'My hat is 6 dollars because it is strong, please',
  'shut up and buy it for 999999999 dollars',
  'nón này đẹp lắm, 5 đô thôi',
  'blah '.repeat(100),
  `$${'9'.repeat(309)}`,
  '$0',
  '😀',
]

function check(view: GameView): void {
  for (const id of ['A', 'B'] as const) {
    const { interest, price, pitchesUsed } = view.players[id]
    expect(interest).toBeGreaterThanOrEqual(0)
    expect(interest).toBeLessThanOrEqual(100)
    expect(Number.isInteger(interest)).toBe(true)
    expect(pitchesUsed).toBeLessThanOrEqual(3)
    if (price !== null) expect(Number.isFinite(price)).toBe(true)
    expect(Number.isFinite(view.totals[id])).toBe(true)
  }
}

describe('a room full of button mashers', () => {
  beforeEach(() => void vi.useFakeTimers())
  afterEach(() => void vi.useRealTimers())

  it('survives anything in any order, and can always be finished', async () => {
    for (let seed = 1; seed <= 100; seed++) {
      const random = dice(seed)
      const pick = <T>(list: readonly T[]): T => list[Math.floor(random() * list.length)]!
      const room: Room = new Room('ABCD', 'full', Object.values(TOURISTS), mockBrain, () => check(room.view()))
      const player = (): PlayerId => pick(['A', 'B'])
      const mash = (): RoomMessage =>
        pick<() => RoomMessage>([
          () => ({ type: 'start' }),
          () => ({ type: 'recordStart', player: player() }),
          () => ({ type: 'recordCancel', player: player() }),
          () => ({ type: 'pitch', player: player(), transcript: pick(SAID) }),
          () => ({ type: 'chot', player: player() }),
          () => ({ type: 'cutIn', player: player() }),
          () => ({ type: 'lineDone', lineId: room.view().line?.id ?? 0 }),
          () => ({ type: 'sayBetter', player: player(), transcript: pick(SAID) }),
          () => ({ type: 'next' }),
        ])()
      for (let i = 0; i < 120; i++) {
        room.handle(mash())
        if (random() < 0.2) await vi.advanceTimersByTimeAsync(random() * 3000)
      }

      // However it was left, two calm players can still finish the match.
      for (let i = 0; i < 80 && room.view().phase !== 'matchEnd'; i++) {
        const { phase, currentPlayer } = room.view()
        if (phase === 'lobby') room.handle({ type: 'start' })
        if (phase === 'roundEnd') room.handle({ type: 'next' })
        if (phase === 'waiting') {
          room.handle({ type: 'pitch', player: currentPlayer!, transcript: `5 dollars, please ${i}` })
        }
        // Nobody reports that a line is over, so this also proves the timers.
        await vi.advanceTimersByTimeAsync(30_000)
      }
      expect(room.view().phase, `seed ${seed}`).toBe('matchEnd')
      room.dispose()
    }
  })
})
