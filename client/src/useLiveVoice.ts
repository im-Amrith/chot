import { useCallback, useEffect, useRef, useState } from 'react'
import type { VoiceGrant } from '@chot/shared'
import { agoraVoice, type LiveVoiceCall, type TouristLineOptions, type VoiceStatus } from './liveVoice'

interface Options {
  /** The room to talk in, or null to stay out. */
  room: string | null
  withMic: boolean
  ducked: boolean
  getGrant: (uid: number) => Promise<VoiceGrant | null>
}

/** Keeps the live call going for as long as the two players share a room. */
export function useLiveVoice({ room, withMic, ducked, getGrant }: Options) {
  const [status, setStatus] = useState<VoiceStatus>('off')
  const call = useRef<LiveVoiceCall | null>(null)
  const latest = useRef({ withMic, ducked })
  latest.current = { withMic, ducked }

  useEffect(() => {
    if (!room) return
    const mine = agoraVoice.join({ withMic: latest.current.withMic, getGrant, onStatus: setStatus })
    mine.setDucked(latest.current.ducked)
    call.current = mine
    return () => {
      mine.leave()
      call.current = null
      setStatus('off')
    }
  }, [room, getGrant])

  useEffect(() => call.current?.setDucked(ducked), [ducked])

  const releaseMic = useCallback(() => call.current?.releaseMic() ?? false, [])
  const hearTourist = useCallback(
    (options: TouristLineOptions) => call.current?.hearTourist(options) ?? Promise.resolve(false),
    [],
  )
  const hushTourist = useCallback(() => call.current?.hushTourist(), [])
  return { status, releaseMic, hearTourist, hushTourist }
}
