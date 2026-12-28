import { AGENT_UID, NOBODY_UID, momentPauseMs } from '@chot/shared'
import type { GameView, TouristId } from '@chot/shared'
import agora from 'agora-token'
import { maxLineMs } from './room'
import type { VoiceConfig } from './voiceToken'

/** A voice in the channel. It only reads out what it is given. */
export interface TouristAgent {
  /** False when it could not be told to speak. */
  speak(text: string): Promise<boolean>
  stop(): Promise<void>
}

export interface AgentService {
  /** Looks up this month's use, so the first `hire` is quick. */
  prepare(): void
  /** Null when no agent is available or the free minutes might run out. Never throws. */
  hire(channel: string, tourist: TouristId): Promise<TouristAgent | null>
  /** For when the server shuts down. */
  stopAll(): Promise<void>
}

/** Agora ends a session after this long by itself, even if our server has crashed. */
export const SESSION_MINUTES = 5
/**
 * Agora gives 300 free minutes a month. Its list of sessions does not say how long they took,
 * so each one counts as a full one: 50 x 5 = 250 at the very most.
 */
export const SESSIONS_PER_MONTH = 50
const RECOUNT_MS = 10 * 60 * 1000
const REQUEST_MS = 6000
/** Browsers wait 5 seconds for a line before they say it themselves. */
const SPEAK_MS = 3000

const nameOf = (error: unknown) => (error instanceof Error ? error.name : 'error')

const VOICES: Record<TouristId, { voice: string; speed: number }> = {
  backpacker: { voice: 'echo', speed: 1.05 },
  grandpa: { voice: 'onyx', speed: 0.9 },
  influencer: { voice: 'shimmer', speed: 1.1 },
}

/** Off unless asked for. The browser's own voices are the default. */
export function wantsAgent(env: NodeJS.ProcessEnv): boolean {
  return env.TOURIST_VOICE?.trim().toLowerCase() === 'agora'
}

const monthOf = (date: Date) => Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), 1) / 1000

/** Agora's Conversational AI agent, used as a loudspeaker: it hears nobody and never answers by itself. */
export function agoraAgents(config: VoiceConfig, request: typeof fetch = fetch): AgentService {
  const base = `https://agents.api.agora.io/v1/projects/${config.appId}/sessions`
  let count: { month: number; at: number; sessions: number } | null = null
  let counting: Promise<void> | null = null
  let closing = false
  const active = new Set<TouristAgent>()
  const hiring = new Set<Promise<unknown>>()

  const tokenFor = (channel: string) =>
    agora.ConvoAITokenBuilder.buildToken(
      config.appId,
      config.certificate,
      channel,
      String(AGENT_UID),
      2 * SESSION_MINUTES * 60,
      2 * SESSION_MINUTES * 60,
    )

  async function call(token: string, method: 'GET' | 'POST', path: string, body?: object, timeoutMs = REQUEST_MS) {
    return request(base + path, {
      method,
      headers: { authorization: `agora token="${token}"`, 'content-type': 'application/json' },
      body: body && JSON.stringify(body),
      signal: AbortSignal.timeout(timeoutMs),
    })
  }

  async function recount(): Promise<void> {
    const month = monthOf(new Date())
    if (count?.month === month && Date.now() - count.at < RECOUNT_MS) return
    counting ??= (async () => {
      const statuses = 'idle,starting,running,stopping,stopped,failed'
      const response = await call(tokenFor('count'), 'GET', `?status=${statuses}&started_after=${month}&limit=200`)
      if (!response.ok) throw new Error(`could not count sessions: ${response.status}`)
      const page = (await response.json()) as { data?: { list?: unknown[] }; has_more?: boolean }
      if (!Array.isArray(page.data?.list)) throw new Error('could not count sessions')
      const listed = page.has_more ? Infinity : page.data.list.length
      // The list may lag behind, so never count fewer than we have started ourselves.
      const sessions = Math.max(listed, count?.month === month ? count.sessions : 0)
      count = { month, at: Date.now(), sessions }
    })().finally(() => (counting = null))
    return counting
  }

  async function end(token: string, id: string): Promise<void> {
    // Keeps trying for as long as the session could still be running.
    const giveUpAt = Date.now() + SESSION_MINUTES * 60_000
    for (let waitMs = 500; Date.now() < giveUpAt; waitMs = Math.min(2 * waitMs, 15_000)) {
      const status = await call(token, 'POST', `/${id}:stop`).then((r) => r.status, nameOf)
      // 404 and 409 mean that it had already ended.
      if (status === 200 || status === 404 || status === 409) return
      console.warn(`Could not stop the tourist agent (${status}), trying again`)
      await new Promise((resolve) => setTimeout(resolve, waitMs))
    }
  }

  async function start(channel: string, tourist: TouristId): Promise<TouristAgent | null> {
    await recount()
    if (closing || !count) return null
    if (count.sessions >= SESSIONS_PER_MONTH) {
      console.warn('Tourist agent: this month\'s free sessions are used up. Using browser voices.')
      return null
    }
    // Counted before asking, because a request that seems to fail may still have worked.
    count.sessions++

    const token = tokenFor(channel)
    let id: string | undefined
    try {
      const { voice, speed } = VOICES[tourist]
      const managed = { mode: 'managed' }
      const response = await call(token, 'POST', '/ephemeral', {
        agent: {
          instructions: 'Never say anything by yourself.',
          pipeline: {
            // No `asr`: it cannot understand speech. An `llm` is required, but nothing ever triggers it.
            mode: 'cascaded',
            llm: { credential: managed, vendor: 'openai', style: 'openai', model: 'gpt-4.1-mini' },
            tts: { credential: managed, vendor: 'openai', params: { model: 'tts-1', voice, speed } },
            turn_detection: { interruption: { mode: 'off', when_off: 'ignore' } },
          },
        },
        transport: {
          type: 'rtc',
          channel,
          token,
          uid: String(AGENT_UID),
          // It must listen to exactly one user, so give it one that is never there.
          subscribe_uids: [String(NOBODY_UID)],
        },
        // The idle timer would end it at once, because that user is never there.
        lifecycle: { idle_timeout_ms: 0, max_duration_ms: SESSION_MINUTES * 60_000 },
        data_policy: { retention: 'none' },
      })
      const answer = (await response.json()) as { agent_session_id?: string; reason?: string }
      id = answer.agent_session_id
      if (!response.ok || !id) throw new Error(`Agora answered ${response.status} ${answer.reason ?? ''}`)
    } catch (error) {
      await endAllIn(token, channel)
      throw error
    }

    const sessionId = id
    const arrivedAt = Date.now()
    console.log(`Tourist agent arrived (${count.sessions} of ${SESSIONS_PER_MONTH} this month)`)
    let stopped: Promise<void> | null = null
    const agent: TouristAgent = {
      async speak(text) {
        for (let attempt = 0; attempt < 4 && !stopped; attempt++) {
          const status = await call(token, 'POST', `/${sessionId}:speak`, {
            // English voices cannot read this one, so spell it the way it sounds.
            text: text.replace(/phở/gi, 'fuh'),
            interruption: 'off',
          }, SPEAK_MS).then((r) => r.status, nameOf)
          if (status === 200) return true
          console.warn(`The tourist agent could not say a line (${status})`)
          // Only "not running yet" is worth another try. Anything else might say the line twice.
          if (status !== 409) return false
          await new Promise((resolve) => setTimeout(resolve, 300))
        }
        return false
      },
      stop() {
        stopped ??= end(token, sessionId).finally(() => {
          active.delete(agent)
          console.log(`Tourist agent left after ${Math.round((Date.now() - arrivedAt) / 1000)} s`)
        })
        return stopped
      },
    }
    active.add(agent)
    if (closing) await agent.stop()
    return closing ? null : agent
  }

  /** After a failed start we cannot know whether a session is running. */
  async function endAllIn(token: string, channel: string): Promise<void> {
    try {
      const response = await call(token, 'GET', `?status=idle,starting,running&channel=${encodeURIComponent(channel)}`)
      const page = (await response.json()) as { data?: { list?: { agent_session_id: string }[] } }
      await Promise.all((page.data?.list ?? []).map((session) => end(token, session.agent_session_id)))
    } catch {
      console.warn(`Could not check for a stray tourist agent. Agora ends any within ${SESSION_MINUTES} minutes.`)
    }
  }

  return {
    prepare() {
      recount().catch(() => {})
    },
    hire(channel, tourist) {
      const hire = start(channel, tourist).catch((error: unknown) => {
        console.warn('Tourist agent failed, using browser voices:', error instanceof Error ? error.message : error)
        return null
      })
      hiring.add(hire)
      void hire.finally(() => hiring.delete(hire))
      return hire
    },
    async stopAll() {
      closing = true
      await Promise.all([...active].map((agent) => agent.stop()))
      await Promise.all(hiring)
    },
  }
}

/** The first line of a round waits this long for the agent to arrive. */
const ARRIVAL_MS = 3000

/** Gives one game an agent for each round, and makes sure it leaves again. */
export class RoundVoice {
  /** The line the agent is saying or about to say. Browsers speak every other line themselves. */
  agentLine: number | null = null
  private round = 0
  private lineId = 0
  private momentId = 0
  private agent: Promise<TouristAgent | null> | null = null
  private leaving: ReturnType<typeof setTimeout> | undefined

  constructor(
    private readonly agents: AgentService,
    private readonly channel: string,
    /** Browsers have to say the current line after all. */
    private readonly onLost: () => void,
  ) {}

  /** To be called with every new state of the game. */
  follow({ phase, roundNumber, tourist, line, moment }: GameView): void {
    if (phase === 'lobby') return
    if (phase === 'matchEnd') return this.stop()
    if (roundNumber !== this.round) {
      this.stop()
      this.round = roundNumber
      this.agent = this.agents.hire(this.channel, tourist.id)
    }
    if (!line || line.id === this.lineId) return
    const isNewMoment = moment !== null && moment.id !== this.momentId
    this.momentId = moment?.id ?? 0
    this.lineId = line.id
    this.agentLine = this.agent ? line.id : null
    if (!this.agent) return
    void this.say(this.agent, line.id, line.text, isNewMoment ? momentPauseMs(moment) : 0)
    // Normally it leaves as soon as both players have heard the last line.
    if (phase === 'roundEnd') this.leaving = setTimeout(() => this.stop(), maxLineMs(line.text) + 3000)
  }

  /** Everybody has heard the last line of the round, or the game is over. */
  stop(): void {
    clearTimeout(this.leaving)
    const { agent } = this
    this.agent = null
    void agent?.then((hired) => hired?.stop())
  }

  private async say(hiring: Promise<TouristAgent | null>, lineId: number, text: string, delayMs: number) {
    const late = new Promise<'late'>((resolve) => setTimeout(() => resolve('late'), ARRIVAL_MS))
    const [agent] = await Promise.all([
      Promise.race([hiring, late]),
      new Promise((resolve) => setTimeout(resolve, delayMs)),
    ])
    if (this.lineId !== lineId || this.agent !== hiring) return
    const spoken = agent !== null && agent !== 'late' && (await agent.speak(text))
    if (spoken || this.lineId !== lineId) return
    // One that is only late may still say the next line. A broken one is not trusted again.
    if (agent !== 'late') this.stop()
    this.agentLine = null
    this.onLost()
  }
}
