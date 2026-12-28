import { existsSync } from 'node:fs'
import { join } from 'node:path'
import express from 'express'
import { createAiBrain, readAiConfig } from './aiBrain'
import { mockBrain } from './mockBrain'
import { attachSockets } from './sockets'
import { readVoiceConfig } from './voiceToken'

// src/ and dist/ are both two levels below the repo root.
const root = join(import.meta.dirname, '..', '..')

const envFile = join(root, '.env')
if (existsSync(envFile)) process.loadEnvFile(envFile)

const port = Number(process.env.PORT) || 3001
const app = express()

app.get('/api/health', (_req, res) => {
  res.json({ ok: true })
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

const ai = readAiConfig(process.env)
console.log(ai ? `Tourists: ${ai.model}` : 'Tourists: mock (no AI key)')

const voice = readVoiceConfig(process.env)
console.log(voice ? 'Live voice: Agora' : 'Live voice: off (no Agora keys)')

attachSockets(server, ai ? createAiBrain(ai) : mockBrain, voice)
