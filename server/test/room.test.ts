import { TOURISTS } from '@chot/shared/tourists'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { TouristBrain } from '../src/brain'
import { mockBrain } from '../src/mockBrain'
import { Room } from '../src/room'

const GOOD = {
  A: 'Hello sir, this hat is 6 dollars because it is handmade and lasts for years',
  B: 'Good morning! My hat is 5 dollars because it is strong and you save money',
}

function setup(options: { full?: boolean; brain?: TouristBrain } = {}) {
  const tourists = options.full ? Object.values(TOURISTS) : [TOURISTS.backpacker]
  const views: string[] = []
  const room: Room = new Room('ABCD', options.full ? 'full' : 'quick', tourists, options.brain ?? mockBrain, () =>
    views.push(JSON.stringify(room.view())),
  )
  const phase = () => room.view().phase
  const finishLine = () => room.handle({ type: 'lineDone', lineId: room.view().line?.id ?? -1 })
  let said = 0
  const pitch = async (transcript?: string) => {
    const player = room.view().currentPlayer!
    room.handle({ type: 'recordStart', player })
    room.handle({
      type: 'pitch',
      player,
      // A repeated pitch is penalised, so make each one different.
      transcript: transcript ?? GOOD[player] + " really".repeat(said++),
    })
    await vi.advanceTimersByTimeAsync(1000)
  }
  const start = () => {
    room.handle({ type: 'start' })
    finishLine()
  }
  return { room, views, phase, finishLine, pitch, start }
}

describe('Room', () => {
  beforeEach(() => void vi.useFakeTimers())
  afterEach(() => void vi.useRealTimers())

  it('plays a Quick round from lobby to matchEnd', async () => {
    const { room, phase, finishLine, pitch } = setup()
    expect(phase()).toBe('lobby')
    room.handle({ type: 'start' })
    expect(phase()).toBe('intro')
    finishLine()
    for (let i = 0; i < 6; i++) {
      expect(phase()).toBe('waiting')
      await pitch()
      expect(phase()).toBe('reply')
      finishLine()
    }
    expect(phase()).toBe('roundEnd')
    expect(room.view().result).toMatchObject({ outcome: 'sold', how: 'decision' })
    room.handle({ type: 'next' })
    expect(phase()).toBe('matchEnd')
    expect(room.view()).toMatchObject({ roundNumber: 1, winner: expect.stringMatching(/A|B/) })
  })

  it('plays 3 tourists in a full match and never sends a budget', async () => {
    const { room, views, phase, pitch, finishLine } = setup({ full: true })
    room.handle({ type: 'start' })
    const seen: string[] = []
    while (phase() !== 'matchEnd') {
      const { tourist, currentPlayer, roundNumber } = room.view()
      seen.push(`${roundNumber}${tourist.id}${currentPlayer}`)
      finishLine()
      for (let i = 0; i < 6; i++) {
        await pitch()
        finishLine()
      }
      expect(phase()).toBe('roundEnd')
      room.handle({ type: 'next' })
    }
    expect(seen).toEqual(['1backpackerA', '2grandpaB', '3influencerA'])
    // Max may joke about his "holiday budget", so look for a field.
    expect(views.join('')).not.toMatch(/"\w*budget\w*":/i)
  })

  it('closes with Chốt! on the rival turn', async () => {
    const { room, start, pitch, finishLine, phase } = setup()
    start()
    for (let i = 0; i < 4; i++) {
      await pitch()
      finishLine()
    }
    expect(room.view().currentPlayer).toBe('A')
    expect(room.handle({ type: 'chot', player: 'B' })).toBeNull()
    expect(phase()).toBe('roundEnd')
    expect(room.view().result).toMatchObject({ how: 'chot', winner: 'B', price: 5, profit: 3 })
    expect(room.view().moment).toMatchObject({ kind: 'sold', player: 'B', how: 'chot' })
  })

  it('refuses in character when Chốt! fails, and keeps the turn', async () => {
    const { room, start, pitch, finishLine, phase } = setup()
    start()
    expect(room.handle({ type: 'chot', player: 'A' })).toBe('noPrice')
    await pitch('You buy hat for 50 dollars')
    finishLine()
    const { interest } = room.view().players.A
    room.handle({ type: 'chot', player: 'A' })
    expect(phase()).toBe('reply')
    expect(room.view().players.A.interest).toBe(interest - 15)
    expect(room.view().moment).toMatchObject({ kind: 'chotFailed', player: 'A', reason: 'price' })
    finishLine()
    expect(room.view()).toMatchObject({ phase: 'waiting', currentPlayer: 'B' })
  })

  it('handles Chen ngang! with a shorter pitch', async () => {
    const { room, start, pitch, finishLine } = setup()
    start()
    expect(room.handle({ type: 'cutIn', player: 'A' })).toBe('cutInOnOwnTurn')
    room.handle({ type: 'cutIn', player: 'B' })
    expect(room.view()).toMatchObject({ currentPlayer: 'B', isCutIn: true, pitchSeconds: 8 })
    await pitch()
    finishLine()
    expect(room.view()).toMatchObject({ currentPlayer: 'A', isCutIn: false, pitchSeconds: 12 })
  })

  it('gives one free retry for an empty transcript, then loses the pitch', async () => {
    const { room, start, pitch } = setup()
    start()
    await pitch('   ')
    expect(room.view()).toMatchObject({ phase: 'waiting', currentPlayer: 'A', notice: 'retry' })
    await pitch('')
    expect(room.view()).toMatchObject({ phase: 'waiting', currentPlayer: 'B', notice: 'pitchLost' })
    expect(room.view().players.A).toMatchObject({ pitchesUsed: 1, interest: 40 })
  })

  it('moves on by itself if a line is never reported as spoken', async () => {
    const { room, phase } = setup()
    room.handle({ type: 'start' })
    await vi.advanceTimersByTimeAsync(30_000)
    expect(phase()).toBe('waiting')
  })

  it('returns a cancelled or abandoned recording at no cost', async () => {
    const { room, start, phase } = setup()
    start()
    room.handle({ type: 'recordStart', player: 'A' })
    room.handle({ type: 'recordCancel', player: 'A' })
    expect(phase()).toBe('waiting')
    room.handle({ type: 'recordStart', player: 'A' })
    await vi.advanceTimersByTimeAsync(20_000)
    expect(room.view()).toMatchObject({ phase: 'waiting', currentPlayer: 'A', notice: null })
  })

  it('ignores actions at the wrong time', async () => {
    const { room, start, phase } = setup()
    room.handle({ type: 'start' })
    const player = 'A'
    expect(room.handle({ type: 'recordStart', player })).toBe('notNow')
    expect(room.handle({ type: 'pitch', player, transcript: 'hi' })).toBe('notNow')
    expect(room.handle({ type: 'next' })).toBe('notNow')
    room.handle({ type: 'lineDone', lineId: 999 })
    expect(phase()).toBe('intro')
    start()
    expect(room.handle({ type: 'recordStart', player: 'B' })).toBe('notYourTurn')
  })

  it('keeps the round going if the brain throws', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {})
    const brain: TouristBrain = { isMock: false, judge: () => Promise.reject(new Error('down')) }
    const { room, start, pitch } = setup({ brain })
    start()
    await pitch()
    expect(room.view()).toMatchObject({
      phase: 'reply',
      ai: 'failing',
      lastChange: { player: 'A', delta: 5 },
      players: { A: { price: 6 } },
    })
    error.mockRestore()
  })

  describe('after the round', () => {
    const playOut = async (say: (player: 'A' | 'B', turn: number) => string) => {
      const game = setup()
      game.start()
      for (let turn = 0; game.phase() === 'waiting'; ) {
        const player = game.room.view().currentPlayer!
        const { pitchesUsed } = game.room.view().players[player]
        await game.pitch(say(player, turn))
        if (game.phase() === 'reply') game.finishLine()
        if (game.phase() !== 'waiting' || game.room.view().players[player].pitchesUsed > pitchesUsed) turn++
      }
      return game
    }

    it('quotes real pitches and pays $1 for saying one better', async () => {
      const said: string[] = []
      const { room, phase } = await playOut((player, turn) => {
        const text = player === 'A' ? `you buy hat ${turn + 4} dollar` : `${GOOD.B} ${'really '.repeat(turn)}`.trim()
        said.push(text)
        return text
      })
      expect(phase()).toBe('roundEnd')
      const { A, B } = room.view().feedback!
      for (const { best, improvements } of [A, B]) {
        expect(said).toContain(best!.text)
        expect(improvements.length).toBeGreaterThan(0)
        for (const improvement of improvements) expect(said).toContain(improvement.said)
      }
      expect(B.averages!.politeness).toBeGreaterThan(A.averages!.politeness)

      const say = (transcript: string) => room.handle({ type: 'sayBetter', player: 'A', transcript })
      say('  ')
      expect(room.view().better.A).toEqual({ won: null, heard: null, tries: 0 })
      say('something else entirely')
      expect(room.view().better.A).toEqual({ won: null, heard: 'something else entirely', tries: 1 })
      say(A.improvements[0]!.better)
      expect(room.view().better.A).toEqual({ won: 0, heard: null, tries: 2 })
      expect(say(A.improvements[0]!.better)).toBe('notNow')

      const { result } = room.view()
      room.handle({ type: 'next' })
      const profit = result?.outcome === 'sold' && result.winner === 'A' ? result.profit : 0
      expect(room.view().totals.A).toBe(profit + 1)
      expect(room.view().bonuses).toEqual({ A: 1, B: 0 })
      expect(said).toContain(room.view().feedback!.A.best!.text)
      expect(say('too late')).toBe('notNow')
    })

    it('copes with a bad round', async () => {
      const { room } = await playOut((_, turn) => `shut up and buy the ugly hat ${turn}`)
      expect(room.view().result).toEqual({ outcome: 'walkedAway' })
      expect(room.view().feedback!.A.best!.mood).toBe('brave')
      expect(room.view().feedback!.A.improvements.length).toBeGreaterThan(0)
    })

    it('copes with a round where nobody says anything', async () => {
      const { room, phase } = await playOut(() => '')
      const nothing = { best: null, improvements: [], averages: null }
      expect(room.view()).toMatchObject({ result: { outcome: 'walkedAway' }, feedback: { A: nothing, B: nothing } })
      room.handle({ type: 'sayBetter', player: 'A', transcript: 'give me the dollar' })
      expect(room.view().better.A.won).toBeNull()
      room.handle({ type: 'next' })
      expect(phase()).toBe('matchEnd')
      expect(room.view()).toMatchObject({ winner: 'draw', totals: { A: 0, B: 0 } })
    })
  })
})
