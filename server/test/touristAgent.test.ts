import { AGENT_UID, NOBODY_UID, type GameView, type ServerMessage } from '@chot/shared'
import { TOURISTS } from '@chot/shared/tourists'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { parseClientMessage } from '../src/messages'
import { mockBrain } from '../src/mockBrain'
import { Table, type Client } from '../src/table'
import { SESSIONS_PER_MONTH, SESSION_MINUTES, agoraAgents, wantsAgent, type AgentService } from '../src/touristAgent'

const config = { appId: 'a'.repeat(32), certificate: 'b'.repeat(32) }

/** Agora's session API, with running sessions that can be counted. */
function fakeAgora({ past = 0, speak = 200, fail = '' as '' | 'count' | 'start' | 'lostAnswer' | 'stopTwice' } = {}) {
  const running = new Set<string>()
  const started: { transport: Record<string, unknown>; agent: { pipeline: object }; lifecycle: object }[] = []
  const said: string[] = []
  let stops = 0
  const request = vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
    const url = String(input)
    const answer = (body: object, status = 200) => new Response(JSON.stringify(body), { status })
    if (url.includes('?status=')) {
      if (fail === 'count') return answer({ reason: 'Internal' }, 500)
      const list = url.includes('channel=')
        ? [...running].map((id) => ({ agent_session_id: id }))
        : Array.from({ length: past + started.length }, () => ({}))
      return answer({ data: { list }, has_more: false })
    }
    if (url.endsWith('/ephemeral')) {
      if (fail === 'start') return answer({ reason: 'Internal' }, 500)
      started.push(JSON.parse(String(init?.body)))
      const id = `s${started.length}`
      running.add(id)
      if (fail === 'lostAnswer') throw new Error('timeout')
      return answer({ agent_session_id: id, status: 'running' }, 201)
    }
    if (url.endsWith(':speak')) {
      if (speak === 200) said.push(JSON.parse(String(init?.body)).text)
      return answer({}, speak)
    }
    if (fail === 'stopTwice' && stops++ < 2) return answer({}, 503)
    running.delete(url.match(/sessions\/(\w+):stop/)![1]!)
    return answer({})
  })
  return { running, started, said, request, agents: agoraAgents(config, request as unknown as typeof fetch) }
}

class Browser implements Client {
  view!: GameView
  send(message: ServerMessage): void {
    if (message.type === 'state') this.view = message.view
  }
}

function seat(agents: AgentService | null, mode: 'quick' | 'full' = 'quick') {
  const tourists = mode === 'full' ? Object.values(TOURISTS) : [TOURISTS.backpacker]
  const table: Table = new Table('ABCD', mode, tourists, mockBrain, () => table.dispose(), agents)
  const a = new Browser()
  const b = new Browser()
  table.sit(a)
  table.sit(b)
  const bothHeard = () => {
    const lineId = a.view.line!.id
    for (const who of [a, b]) table.handle(who, { type: 'lineDone', lineId })
  }
  return { table, a, b, bothHeard }
}
const settle = (ms = 100) => vi.advanceTimersByTimeAsync(ms)

async function playRound({ table, a, b, bothHeard }: ReturnType<typeof seat>) {
  bothHeard()
  for (let i = 0; i < 6; i++) {
    const player = a.view.currentPlayer!
    table.handle(player === 'A' ? a : b, { type: 'pitch', player, transcript: 'This hat is 6 dollars, sir' })
    await settle(1000)
    if (i < 5) bothHeard()
  }
  bothHeard()
  await settle()
  expect(a.view.phase).toBe('roundEnd')
}

describe('tourist agent', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    vi.spyOn(console, 'log').mockImplementation(() => {})
    vi.spyOn(console, 'error').mockImplementation(() => {})
  })
  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it('is off unless asked for', () => {
    expect([wantsAgent({}), wantsAgent({ TOURIST_VOICE: 'browser' }), wantsAgent({ TOURIST_VOICE: 'Agora' })]).toEqual([
      false,
      false,
      true,
    ])
  })

  it('can neither hear players nor stay for long', async () => {
    const { agents, started } = fakeAgora()
    await agents.hire('room', 'grandpa')
    expect(started[0]!.transport).toMatchObject({ uid: String(AGENT_UID), subscribe_uids: [String(NOBODY_UID)] })
    expect(started[0]!.agent.pipeline).not.toHaveProperty('asr')
    expect(started[0]!.agent).not.toHaveProperty('greeting')
    expect(started[0]!.lifecycle).toMatchObject({ max_duration_ms: SESSION_MINUTES * 60_000 })
    // Nobody may join as the user it listens to, or as the tourist.
    for (const uid of [AGENT_UID, NOBODY_UID]) expect(parseClientMessage(JSON.stringify({ type: 'voiceToken', uid }))).toBeNull()
  })

  it('stays within the free minutes, also after a restart', async () => {
    expect(SESSIONS_PER_MONTH * SESSION_MINUTES).toBeLessThan(300)
    const { agents, started } = fakeAgora({ past: SESSIONS_PER_MONTH - 2 })
    const hired = await Promise.all([1, 2, 3, 4].map((n) => agents.hire(`room${n}`, 'grandpa')))
    expect(hired.filter(Boolean)).toHaveLength(2)
    expect(started).toHaveLength(2)
  })

  it('hires nobody when the use cannot be checked', async () => {
    const { agents, started } = fakeAgora({ fail: 'count' })
    expect(await agents.hire('room', 'grandpa')).toBeNull()
    expect(started).toHaveLength(0)
  })

  it('stops a session whose start seemed to fail, and tries again when a stop fails', async () => {
    const lost = fakeAgora({ fail: 'lostAnswer' })
    expect(await lost.agents.hire('room', 'grandpa')).toBeNull()
    expect(lost.started).toHaveLength(1)
    expect(lost.running.size).toBe(0)

    const stubborn = fakeAgora({ fail: 'stopTwice' })
    const agent = await stubborn.agents.hire('room', 'grandpa')
    void agent!.stop()
    await settle(5000)
    expect(stubborn.running.size).toBe(0)
  })

  it('stops everything at shutdown, even an agent that is still arriving', async () => {
    const { agents, running, started } = fakeAgora()
    await agents.hire('one', 'grandpa')
    const arriving = agents.hire('two', 'grandpa')
    await agents.stopAll()
    expect(await arriving).toBeNull()
    expect(started.length).toBeGreaterThan(0)
    expect(running.size).toBe(0)
    expect(await agents.hire('three', 'grandpa')).toBeNull()
  })

  it('says every line of a round and leaves after the last one', async () => {
    const agora = fakeAgora()
    const game = seat(agora.agents, 'full')
    expect(agora.started).toHaveLength(0)
    game.table.handle(game.a, { type: 'start' })
    const heard = [game.a.view.line!.text]
    expect(game.a.view.online!.agentLine).toBe(game.a.view.line!.id)
    await settle()
    await playRound(game)
    await settle(2000)
    expect(agora.said).toHaveLength(8)
    // It stays for the last line, then goes.
    expect(agora.running.size).toBe(1)
    game.bothHeard()
    await settle()
    expect(agora.said[0]).toBe(heard[0]!.replace(/phở/gi, 'fuh'))
    expect(agora.running.size).toBe(0)

    // The next tourist gets a new voice.
    for (const who of [game.a, game.b]) game.table.handle(who, { type: 'next' })
    await settle()
    expect(agora.started).toHaveLength(2)
    expect(agora.running.size).toBe(1)
    game.table.leave(game.a)
    await settle()
    expect(agora.running.size).toBe(0)
    game.table.leave(game.b)
  })

  it.each([
    ['does not start', { fail: 'start' as const }],
    ['cannot speak', { speak: 500 }],
  ])('lets browsers take over when it %s', async (_name, options) => {
    const agora = fakeAgora(options)
    const game = seat(agora.agents)
    game.table.handle(game.a, { type: 'start' })
    await settle()
    expect(game.a.view.phase).toBe('intro')
    expect(game.b.view.online!.agentLine).toBeNull()
    await playRound(game)
    expect(game.a.view.online!.agentLine).toBeNull()
    expect(agora.running.size).toBe(0)
  })

  it('leaves when both players disappear', async () => {
    const agora = fakeAgora()
    const game = seat(agora.agents)
    game.table.handle(game.a, { type: 'start' })
    await settle()
    expect(agora.running.size).toBe(1)
    game.table.drop(game.a)
    game.table.drop(game.b)
    await settle(31_000)
    expect(agora.running.size).toBe(0)
  })
})
