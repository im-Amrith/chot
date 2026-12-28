import type { GameView, PlayerId, ServerMessage } from '@chot/shared'
import { TOURISTS } from '@chot/shared/tourists'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mockBrain } from '../src/mockBrain'
import type { RoomMessage } from '../src/room'
import { Table, type Client } from '../src/table'
import { grantVoice, readVoiceConfig } from '../src/voiceToken'

class Browser implements Client {
  view: GameView | null = null
  key = ''
  errors: string[] = []
  live: string[] = []
  log: ServerMessage[] = []
  send(message: ServerMessage): void {
    this.log.push(message)
    if (message.type === 'state') this.view = message.view
    if (message.type === 'seat') this.key = message.key
    if (message.type === 'error') this.errors.push(message.error)
    if (message.type === 'live') this.live.push(message.text)
  }
}

const SAID = {
  A: 'Hello sir, this hat is 6 dollars because it is handmade and lasts for years',
  B: 'Good morning! My hat is 5 dollars because it is strong and you save money',
}

function setup() {
  const onEmpty = vi.fn()
  const table = new Table('ABCD', 'quick', [TOURISTS.backpacker], mockBrain, onEmpty)
  const a = new Browser()
  const b = new Browser()
  expect(table.sit(a)).toBe('A')
  expect(table.sit(b)).toBe('B')
  const phase = () => table.room.view().phase
  const lineDone = (who: Browser) =>
    table.handle(who, { type: 'lineDone', lineId: table.room.view().line?.id ?? -1 })
  const bothHeard = () => {
    lineDone(a)
    lineDone(b)
  }
  const start = () => {
    expect(table.handle(a, { type: 'start' })).toBeNull()
    bothHeard()
    expect(phase()).toBe('waiting')
  }
  const pitch = async (player: PlayerId, transcript = SAID[player]) => {
    const who = player === 'A' ? a : b
    expect(table.handle(who, { type: 'recordStart', player })).toBeNull()
    expect(table.handle(who, { type: 'pitch', player, transcript })).toBeNull()
    await vi.advanceTimersByTimeAsync(1000)
  }
  const playRound = async () => {
    start()
    for (let i = 0; i < 6; i++) {
      await pitch(i % 2 ? 'B' : 'A', SAID[i % 2 ? 'B' : 'A'] + ' really'.repeat(i))
      bothHeard()
    }
    expect(phase()).toBe('roundEnd')
  }
  return { table, a, b, phase, lineDone, bothHeard, start, pitch, playRound, onEmpty }
}

describe('Table', () => {
  beforeEach(() => void vi.useFakeTimers())
  afterEach(() => void vi.useRealTimers())

  it('tells each browser which stall is theirs, and turns a third away', () => {
    const { table, a, b } = setup()
    expect(a.view?.online).toMatchObject({ you: 'A', seats: { A: 'here', B: 'here' } })
    expect(b.view?.online?.you).toBe('B')
    expect(table.sit(new Browser())).toBeNull()
  })

  it('never shows a player the key of the other stall', () => {
    const { a, b } = setup()
    expect(a.key).not.toBe(b.key)
    expect(JSON.stringify(a.log)).not.toContain(b.key)
    expect(JSON.stringify(b.log)).not.toContain(a.key)
  })

  it('lets only the host start, and only when the rival is here', () => {
    const { table, a, b, phase } = setup()
    expect(table.handle(b, { type: 'start' })).toBe('notNow')
    table.leave(b)
    expect(table.handle(a, { type: 'start' })).toBe('paused')
    expect(phase()).toBe('lobby')
  })

  it("refuses every move made for the rival's stall", () => {
    const { table, b, start } = setup()
    start()
    const moves: RoomMessage[] = [
      { type: 'recordStart', player: 'A' },
      { type: 'pitch', player: 'A', transcript: 'Buy this for 1 dollar' },
      { type: 'recordCancel', player: 'A' },
      { type: 'chot', player: 'A' },
      { type: 'cutIn', player: 'A' },
      { type: 'sayBetter', player: 'A', transcript: 'x' },
    ]
    for (const move of moves) expect(table.handle(b, move)).toBe('notYourTurn')
    expect(table.room.view().players.A.pitchesUsed).toBe(0)
  })

  it('refuses a stranger who has no stall', () => {
    const { table } = setup()
    expect(table.handle(new Browser(), { type: 'start' })).toBe('roomNotFound')
  })

  it('opens the microphone only after the tourist has finished on both devices', () => {
    const { table, a, b, phase, lineDone } = setup()
    table.handle(a, { type: 'start' })
    lineDone(a)
    lineDone(a)
    expect(phase()).toBe('intro')
    lineDone(b)
    expect(phase()).toBe('waiting')
  })

  it('does not count an old line as the new one', async () => {
    const { table, a, b, phase, start, pitch, lineDone } = setup()
    start()
    const old = table.room.view().line!.id
    await pitch('A')
    table.handle(b, { type: 'lineDone', lineId: old })
    lineDone(a)
    expect(phase()).toBe('reply')
  })

  it('moves on by itself if one device never reports', async () => {
    const { table, a, phase, lineDone } = setup()
    table.handle(a, { type: 'start' })
    lineDone(a)
    await vi.advanceTimersByTimeAsync(30_000)
    expect(phase()).toBe('waiting')
  })

  it("shows the rival a player's words, only during that player's pitch", () => {
    const { table, a, b, start } = setup()
    start()
    table.relay(a, 'too early')
    table.handle(a, { type: 'recordStart', player: 'A' })
    table.relay(a, 'Hello sir')
    table.relay(b, 'me too')
    expect(b.live).toEqual(['Hello sir'])
    expect(a.live).toEqual([])
  })

  it('pauses while a player is away and continues when they return', async () => {
    const { table, a, b, phase, start } = setup()
    start()
    table.drop(b)
    expect(a.view?.online).toMatchObject({ seats: { B: 'away' }, holdMs: 30_000 })
    expect(table.handle(a, { type: 'recordStart', player: 'A' })).toBe('paused')
    expect(table.handle(a, { type: 'pitch', player: 'A', transcript: 'x' })).toBe('paused')
    await vi.advanceTimersByTimeAsync(29_000)
    // The place is still taken, even while they are away.
    expect(table.sit(new Browser())).toBeNull()
    const again = new Browser()
    expect(table.comeBack(b.key, again)).toBe('B')
    expect(again.view?.online?.you).toBe('B')
    await vi.advanceTimersByTimeAsync(60_000)
    expect(a.view?.online).toMatchObject({ seats: { A: 'here', B: 'here' }, holdMs: null })
    expect(phase()).toBe('waiting')
    expect(table.handle(a, { type: 'recordStart', player: 'A' })).toBeNull()
  })

  it('gives the stall up after 30 seconds', async () => {
    const { table, a, b, start } = setup()
    start()
    table.drop(b)
    await vi.advanceTimersByTimeAsync(30_000)
    expect(a.view?.online?.seats.B).toBe('gone')
    expect(table.comeBack(b.key, new Browser())).toBeNull()
    expect(table.sit(new Browser())).toBeNull()
  })

  it('returns the turn when a player drops in the middle of a pitch', () => {
    const { table, a, phase, start } = setup()
    start()
    table.handle(a, { type: 'recordStart', player: 'A' })
    table.drop(a)
    expect(phase()).toBe('waiting')
    expect(table.room.view().players.A.pitchesUsed).toBe(0)
  })

  it('keeps a pitch that was being spoken when the rival dropped', () => {
    const { table, a, b, phase, start } = setup()
    start()
    table.handle(a, { type: 'recordStart', player: 'A' })
    table.drop(b)
    expect(table.handle(a, { type: 'pitch', player: 'A', transcript: SAID.A })).toBeNull()
    expect(phase()).toBe('judging')
  })

  it('does not wait for the voice of a device that has gone', () => {
    const { table, a, b, phase, lineDone } = setup()
    table.handle(a, { type: 'start' })
    lineDone(a)
    table.drop(b)
    expect(phase()).toBe('waiting')
  })

  it('moves the stall to a second tab and tells the first', () => {
    const { table, a } = setup()
    const tab = new Browser()
    expect(table.comeBack(a.key, tab)).toBe('A')
    expect(a.errors).toEqual(['replaced'])
    expect(table.handle(a, { type: 'start' })).toBe('roomNotFound')
    // The old tab closing must not disconnect the new one.
    table.drop(a)
    expect(tab.view?.online?.seats.A).toBe('here')
  })

  it("frees the rival's stall in the lobby, but ends the game later on", () => {
    const { table, a, b } = setup()
    const oldKey = b.key
    table.leave(b)
    expect(a.view?.online?.seats.B).toBe('empty')
    const c = new Browser()
    expect(table.sit(c)).toBe('B')
    expect(c.key).not.toBe(oldKey)
    table.handle(a, { type: 'start' })
    table.leave(c)
    expect(a.view?.online?.seats.B).toBe('gone')
  })

  it('closes the room once nobody is left', async () => {
    const { table, a, b, onEmpty } = setup()
    table.leave(b)
    expect(onEmpty).not.toHaveBeenCalled()
    table.drop(a)
    await vi.advanceTimersByTimeAsync(29_000)
    expect(onEmpty).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(1000)
    expect(onEmpty).toHaveBeenCalledOnce()
  })

  it('moves on from the feedback when both are ready, or after a while', async () => {
    const first = setup()
    await first.playRound()
    first.table.handle(first.a, { type: 'next' })
    first.table.handle(first.a, { type: 'next' })
    expect(first.phase()).toBe('roundEnd')
    expect(first.b.view?.online?.ready).toEqual({ A: true, B: false })
    first.table.handle(first.b, { type: 'next' })
    expect(first.phase()).toBe('matchEnd')

    const second = setup()
    await second.playRound()
    second.table.handle(second.b, { type: 'next' })
    await vi.advanceTimersByTimeAsync(45_000)
    expect(second.phase()).toBe('matchEnd')
  })

  it('never sends the hidden budget', async () => {
    const { a, b, playRound } = setup()
    await playRound()
    expect(JSON.stringify([a.log, b.log])).not.toMatch(/"budget"/)
  })
})

describe('voice tokens', () => {
  const config = { appId: 'a'.repeat(32), certificate: 'c'.repeat(32) }

  it('needs both keys', () => {
    expect(readVoiceConfig({ AGORA_APP_ID: 'x', AGORA_APP_CERTIFICATE: ' ' })).toBeNull()
    expect(readVoiceConfig({ AGORA_APP_ID: 'x', AGORA_APP_CERTIFICATE: 'y' })).not.toBeNull()
  })

  it('grants a token without the certificate in it', () => {
    const grant = grantVoice(config, 'chot-ABCD', 7)
    expect(grant).toMatchObject({ appId: config.appId, channel: 'chot-ABCD' })
    expect(grant.token.startsWith('007')).toBe(true)
    expect(JSON.stringify(grant)).not.toContain(config.certificate)
    expect(grantVoice(config, 'chot-ABCD', 8).token).not.toBe(grant.token)
  })
})
