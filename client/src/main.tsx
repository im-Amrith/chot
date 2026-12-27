import { StrictMode, useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { MAX_PITCHES, vi } from '@chot/shared'

type ServerStatus = 'checking...' | 'connected' | 'not reachable'

function Placeholder() {
  const [status, setStatus] = useState<ServerStatus>('checking...')

  useEffect(() => {
    fetch('/api/health')
      .then((res) => setStatus(res.ok ? 'connected' : 'not reachable'))
      .catch(() => setStatus('not reachable'))
  }, [])

  return (
    <main style={{ fontFamily: 'system-ui, sans-serif', textAlign: 'center', marginTop: '20vh' }}>
      <h1>{vi.gameName}</h1>
      <p>Two market stalls. One impossible tourist. The best English closes the deal.</p>
      <p>Placeholder page. {MAX_PITCHES} pitches each, coming soon.</p>
      <p>Server: {status}</p>
    </main>
  )
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Placeholder />
  </StrictMode>,
)
