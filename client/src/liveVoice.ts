import type { VoiceGrant } from '@chot/shared'
import type { IAgoraRTCClient, IMicrophoneAudioTrack, IRemoteAudioTrack } from 'agora-rtc-sdk-ng'

export type VoiceStatus =
  | 'off'
  | 'connecting'
  /** Both directions work. */
  | 'on'
  /** We hear the rival, but have no microphone to send. */
  | 'listenOnly'
  /** The browser wants a click before it plays sound. */
  | 'needsClick'
  /** Trying again. The game carries on without it. */
  | 'failed'
  /** The server has no Agora keys. */
  | 'unavailable'

export interface LiveVoiceOptions {
  withMic: boolean
  /** Fetches a short-lived pass from our server. Null when live voice is not set up. */
  getGrant(uid: number): Promise<VoiceGrant | null>
  onStatus(status: VoiceStatus): void
}

/** One stay in a voice channel. */
export interface LiveVoiceCall {
  /** Turns the rival down, so the tourist or this player's own microphone is not disturbed. */
  setDucked(ducked: boolean): void
  /** Gives the microphone up to speech recognition. True if we were using it. */
  releaseMic(): boolean
  leave(): void
}

/** Two players hearing each other. Swap `agoraVoice` for another implementation to change the service. */
export interface LiveVoice {
  join(options: LiveVoiceOptions): LiveVoiceCall
}

const FULL_VOLUME = 100
const DUCKED_VOLUME = 12
const RETRY_MS = 5000

export const agoraVoice: LiveVoice = {
  join({ withMic, getGrant, onStatus }) {
    // A new one for every stay, so a refresh cannot clash with the connection it replaces.
    const uid = 1 + Math.floor(Math.random() * (2 ** 31 - 2))
    let left = false
    let wantsMic = withMic
    let ducked = false
    let client: IAgoraRTCClient | null = null
    let mic: IMicrophoneAudioTrack | null = null
    let retry: ReturnType<typeof setTimeout> | undefined
    const remote = new Set<IRemoteAudioTrack>()

    const report = (status: VoiceStatus) => {
      if (!left) onStatus(status)
    }
    const reportConnected = () => report(mic ? 'on' : 'listenOnly')

    function closeMic(): void {
      mic?.close()
      mic = null
    }

    function hangUp(): void {
      const old = client
      client = null
      closeMic()
      remote.clear()
      old?.removeAllListeners()
      void old?.leave().catch(() => {})
    }

    function tryAgain(error: unknown): void {
      if (left) return
      console.warn('Live voice failed, trying again:', error)
      hangUp()
      report('failed')
      clearTimeout(retry)
      retry = setTimeout(() => void connect(), RETRY_MS)
    }

    async function openMic(own: IAgoraRTCClient): Promise<void> {
      const { default: AgoraRTC } = await import('agora-rtc-sdk-ng')
      const track = await AgoraRTC.createMicrophoneAudioTrack({
        encoderConfig: 'speech_standard',
        AEC: true,
        ANS: true,
        AGC: true,
      }).catch((error: unknown) => {
        console.warn('Live voice has no microphone:', error)
        return null
      })
      if (!track) return
      if (client !== own || !wantsMic) return track.close()
      mic = track
      // For example, when headphones are unplugged. Move to whatever is there now.
      track.on('track-ended', () => {
        if (mic !== track) return
        void own
          .unpublish(track)
          .catch(() => {})
          .then(() => {
            if (mic !== track) return
            closeMic()
            return openMic(own)
          })
          .then(() => client === own && reportConnected())
          .catch(tryAgain)
      })
      await own.publish(track)
    }

    async function connect(): Promise<void> {
      report('connecting')
      let own: IAgoraRTCClient | null = null
      try {
        // Only two-device games download the SDK.
        const { default: AgoraRTC } = await import('agora-rtc-sdk-ng')
        const grant = await getGrant(uid)
        if (left) return
        if (!grant) return report('unavailable')
        AgoraRTC.setLogLevel(3)
        AgoraRTC.onAutoplayFailed = () => {
          report('needsClick')
          // The SDK starts playing by itself after any click or key.
          const clicked = () => {
            removeEventListener('pointerdown', clicked)
            removeEventListener('keydown', clicked)
            if (client) reportConnected()
          }
          addEventListener('pointerdown', clicked)
          addEventListener('keydown', clicked)
        }

        const joined = AgoraRTC.createClient({ mode: 'rtc', codec: 'vp8' })
        own = joined
        client = joined
        joined.on('user-published', (user, mediaType) => {
          if (mediaType !== 'audio') return
          joined.subscribe(user, 'audio').then((track) => {
            if (client !== joined) return
            remote.add(track)
            track.setVolume(ducked ? DUCKED_VOLUME : FULL_VOLUME)
            track.play()
          }, (error: unknown) => {
            // The rival may have gone again already.
            console.warn('Could not hear the rival:', error)
          })
        })
        joined.on('user-unpublished', (user) => {
          if (user.audioTrack) remote.delete(user.audioTrack)
        })
        joined.on('token-privilege-will-expire', () => {
          getGrant(uid)
            .then((next) => (next ? joined.renewToken(next.token) : undefined))
            // If this fails, the token runs out and we join again below.
            .catch((error: unknown) => console.warn('Could not renew the voice token:', error))
        })
        joined.on('token-privilege-did-expire', () => {
          if (client === joined) tryAgain('token expired')
        })
        await joined.join(grant.appId, grant.channel, grant.token, uid)
        if (client !== joined) {
          await joined.leave()
          return
        }
        joined.on('connection-state-change', (state, _before, reason) => {
          if (client !== joined) return
          if (state === 'RECONNECTING') report('connecting')
          else if (state === 'CONNECTED') reportConnected()
          else if (state === 'DISCONNECTED') tryAgain(reason ?? 'disconnected')
        })
        if (wantsMic) await openMic(joined)
        if (client === joined) reportConnected()
      } catch (error) {
        // A failure of a call we have already left does not matter.
        if (own === null || client === own) tryAgain(error)
      }
    }

    void connect()

    return {
      setDucked(on) {
        ducked = on
        for (const track of remote) track.setVolume(on ? DUCKED_VOLUME : FULL_VOLUME)
      },
      releaseMic() {
        wantsMic = false
        const track = mic
        if (!track) return false
        mic = null
        const own = client
        void own?.unpublish(track).catch(() => {})
        track.close()
        reportConnected()
        return true
      },
      leave() {
        left = true
        clearTimeout(retry)
        hangUp()
      },
    }
  },
}
