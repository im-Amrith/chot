import { existsSync } from 'node:fs'
import { join } from 'node:path'
import express from 'express'
import { createAiBrain, readAiConfig } from './aiBrain'
import { cappedFetch, readLimits, shareBrain } from './limits'
import { mockBrain } from './mockBrain'
import { attachSockets } from './sockets'
import { SESSIONS_PER_MONTH, SESSION_MINUTES, agoraAgents, wantsAgent } from './touristAgent'
import { readVoiceConfig } from './voiceToken'

// src/ and dist/ are both two levels below the repo root.
const root = join(import.meta.dirname, '..', '..')

const envFile = join(root, '.env')
if (existsSync(envFile)) process.loadEnvFile(envFile)

const port = Number(process.env.PORT) || 3001
const app = express()

const ai = readAiConfig(process.env)
const voice = readVoiceConfig(process.env)
const limits = readLimits(process.env)

/** For the host's health check. Also shows whether the keys were found, but never the keys. */
app.get('/api/health', (_req, res) => {
  res.json({ ok: true, ai: ai !== null, voice: voice !== null })
})

// After `npm run build`, `npm start` serves the client too.
app.use(express.static(join(root, 'client', 'dist')))

const server = app.listen(port, (error) => {
  if (error) {
    console.error(`Could not start on port ${port}: ${error.message}`)
    process.exit(1)
  }
  console.log(`Server listening on http://localhost:${port}`)
})

console.log(
  ai
    ? `Tourists: ${ai.model}, at most ${limits.aiPerDay} AI requests a day and ${limits.aiPerVisitor} pitches per visitor`
    : 'Tourists: mock (no AI key)',
)
console.log(voice ? 'Live voice: Agora' : 'Live voice: off (no Agora keys)')

const agents = voice && wantsAgent(process.env) ? agoraAgents(voice) : null
if (agents) {
  console.log(`Tourist voice: Agora agent, at most ${SESSIONS_PER_MONTH} sessions of ${SESSION_MINUTES} minutes a month`)
} else console.log('Tourist voice: browser')

const brain = ai ? createAiBrain(ai, { fetch: cappedFetch(limits.aiPerDay) }) : mockBrain
attachSockets(server, shareBrain(brain, limits.aiPerVisitor), voice, agents)

// In a container Node ignores this signal unless told otherwise, and the host would have to wait.
// Agents are stopped first, because Agora counts every minute they stay.
for (const signal of ['SIGTERM', 'SIGINT'] as const) {
  process.once(signal, () => {
    setTimeout(() => process.exit(0), 5000).unref()
    void Promise.resolve(agents?.stopAll()).finally(() => process.exit(0))
  })
}
