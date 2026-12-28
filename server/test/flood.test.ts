import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { WebSocket } from 'ws'
import { mockBrain } from '../src/mockBrain'
import { attachSockets } from '../src/sockets'

/** A visitor from the internet, as Railway's proxy presents them. */
async function connect(port: number, ip: string) {
  const socket = new WebSocket(`ws://localhost:${port}/ws`, { headers: { 'x-real-ip': ip } })
  const inbox: { type: string; error?: string; code?: string; seat?: { code: string } }[] = []
  socket.on('message', (data) => inbox.push(JSON.parse(String(data))))
  await new Promise((resolve) => socket.once('open', resolve))
  const until = async (done: () => boolean) => {
    for (let i = 0; i < 200 && !done(); i++) await new Promise((resolve) => setTimeout(resolve, 10))
    expect(done()).toBe(true)
  }
  const ask = async (message: object, count = 1) => {
    const before = inbox.length
    for (let i = 0; i < count; i++) socket.send(JSON.stringify(message))
    await until(() => inbox.length >= before + count)
    return inbox.slice(before)
  }
  return { socket, ask, until }
}

describe('a public link', () => {
  let server: Server
  let port: number

  beforeEach(async () => {
    process.env.RAILWAY_ENVIRONMENT_NAME = 'test'
    server = createServer()
    attachSockets(server, () => mockBrain, null)
    await new Promise<void>((resolve) => server.listen(0, resolve))
    port = (server.address() as AddressInfo).port
  })
  afterEach(() => {
    delete process.env.RAILWAY_ENVIRONMENT_NAME
    server.closeAllConnections()
    server.close()
  })

  it('refuses a right code from somebody who has been guessing, and lets others in', async () => {
    const host = await connect(port, '1.1.1.1')
    const [first] = await host.ask({ type: 'create', mode: 'quick' })
    const code = JSON.stringify(first).match(/"code":"([A-Z]{4})"/)![1]
    const guesser = await connect(port, '2.2.2.2')
    const answers = await guesser.ask({ type: 'join', code: 'IIII' }, 31)
    expect(answers.filter((m) => m.error === 'roomNotFound')).toHaveLength(30)
    expect(answers.at(-1)!.error).toBe('slowDown')
    expect((await guesser.ask({ type: 'join', code }))[0]!.error).toBe('slowDown')
    const friend = await connect(port, '3.3.3.3')
    expect((await friend.ask({ type: 'join', code }))[0]!.type).toBe('state')
  })

  it('stops a visitor who keeps opening games, and drops one who floods it', async () => {
    const visitor = await connect(port, '4.4.4.4')
    const answers = await visitor.ask({ type: 'create', mode: 'quick' }, 41)
    expect(answers.at(-1)!.error).toBe('slowDown')
    expect(answers.filter((m) => m.type === 'state')).toHaveLength(40)
    for (let i = 0; i < 400; i++) visitor.socket.send('nonsense')
    await visitor.until(() => visitor.socket.readyState === WebSocket.CLOSED)
  })
})
