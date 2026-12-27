/**
 * Measures how loud the microphone is, only to draw the level bars.
 * Speech recognition has its own access, so the game works without this.
 */
let stream: MediaStream | null = null
let context: AudioContext | null = null
let analyser: AnalyserNode | null = null
let opening: Promise<void> | null = null

function setListening(on: boolean): void {
  for (const track of stream?.getTracks() ?? []) track.enabled = on
}

/** Opens the microphone, muted until `startLevel`. Throws if it is blocked or missing. */
export function openMicrophone(): Promise<void> {
  opening ??= (async () => {
    // Voice processing can make Windows turn the tourist's voice down.
    const audio = { echoCancellation: false, noiseSuppression: false, autoGainControl: false }
    stream = await navigator.mediaDevices.getUserMedia({ audio })
    setListening(false)
    context = new AudioContext()
    analyser = context.createAnalyser()
    analyser.fftSize = 512
    context.createMediaStreamSource(stream).connect(analyser)
  })()
  opening.catch(() => (opening = null))
  return opening
}

export function closeMicrophone(): void {
  for (const track of stream?.getTracks() ?? []) track.stop()
  void context?.close()
  stream = null
  context = null
  analyser = null
  opening = null
}

/** Reports the level, 0 to 1, on every frame until the returned function is called. */
export function startLevel(onLevel: (level: number) => void): () => void {
  let frame = 0
  let stopped = false
  let shown = 0
  const samples = new Uint8Array(512)

  const measure = () => {
    if (stopped) return
    if (analyser) {
      analyser.getByteTimeDomainData(samples)
      let sum = 0
      for (const sample of samples) sum += ((sample - 128) / 128) ** 2
      const loudness = Math.min(1, Math.sqrt(sum / samples.length) * 6)
      // Jump up at once, fall slowly.
      shown = Math.max(loudness, shown * 0.88)
      onLevel(shown)
    }
    frame = requestAnimationFrame(measure)
  }

  // After a page refresh the microphone is not open yet.
  openMicrophone()
    .then(() => {
      if (stopped) return
      setListening(true)
      void context?.resume()
    })
    .catch(() => {})
  measure()

  return () => {
    stopped = true
    cancelAnimationFrame(frame)
    setListening(false)
  }
}
