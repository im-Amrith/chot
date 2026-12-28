import type { VoiceGrant } from '@chot/shared'
import agora from 'agora-token'

export interface VoiceConfig {
  appId: string
  /** Signs tokens. Must never leave the server. */
  certificate: string
}

/** The browser asks for a new one shortly before this runs out. */
const TOKEN_SECONDS = 10 * 60

export function readVoiceConfig(env: NodeJS.ProcessEnv): VoiceConfig | null {
  const appId = env.AGORA_APP_ID?.trim()
  const certificate = env.AGORA_APP_CERTIFICATE?.trim()
  return appId && certificate ? { appId, certificate } : null
}

/** A pass for one user in one channel. */
export function grantVoice(config: VoiceConfig, channel: string, uid: number): VoiceGrant {
  const { RtcTokenBuilder, RtcRole } = agora
  const token = RtcTokenBuilder.buildTokenWithUid(
    config.appId,
    config.certificate,
    channel,
    uid,
    RtcRole.PUBLISHER,
    TOKEN_SECONDS,
    TOKEN_SECONDS,
  )
  return { appId: config.appId, channel, token }
}
