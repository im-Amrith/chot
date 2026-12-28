import { FIRST_RESERVED_UID } from '@chot/shared'
import type { ClientMessage } from '@chot/shared'
import { z } from 'zod'

const player = z.enum(['A', 'B'])

const tourist = z.enum(['backpacker', 'grandpa', 'influencer']).optional()

const clientMessage: z.ZodType<ClientMessage> = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('create'),
    mode: z.enum(['quick', 'full']),
    touristId: tourist,
  }),
  z.object({ type: z.literal('createOnline'), mode: z.enum(['quick', 'full']), touristId: tourist }),
  z.object({
    type: z.literal('joinOnline'),
    code: z.string().max(8),
    key: z.string().max(64).optional(),
  }),
  z.object({ type: z.literal('leave') }),
  z.object({ type: z.literal('voiceToken'), uid: z.int().min(1).max(FIRST_RESERVED_UID - 1) }),
  z.object({ type: z.literal('live'), text: z.string().transform((text) => text.slice(0, 500)) }),
  z.object({ type: z.literal('join'), code: z.string().max(8) }),
  z.object({ type: z.literal('start') }),
  z.object({ type: z.literal('recordStart'), player }),
  z.object({ type: z.literal('recordCancel'), player }),
  z.object({
    type: z.literal('pitch'),
    player,
    // Far more than 12 seconds of speech.
    transcript: z.string().transform((text) => text.slice(0, 500)),
  }),
  z.object({ type: z.literal('chot'), player }),
  z.object({ type: z.literal('cutIn'), player }),
  z.object({ type: z.literal('lineDone'), lineId: z.number() }),
  z.object({
    type: z.literal('sayBetter'),
    player,
    transcript: z.string().transform((text) => text.slice(0, 500)),
  }),
  z.object({ type: z.literal('next') }),
])

export function parseClientMessage(raw: string): ClientMessage | null {
  try {
    return clientMessage.parse(JSON.parse(raw))
  } catch {
    return null
  }
}
