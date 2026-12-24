import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import { registerSW } from 'virtual:pwa-register'
import './index.css'
import App from './App.jsx'

const errorLog = []
let errorLogTimer = null

function reportClientError(payload) {
  errorLog.push(payload)
  if (errorLogTimer) return
  errorLogTimer = setTimeout(async () => {
    errorLogTimer = null
    const events = errorLog.splice(0, errorLog.length)
    try {
      await fetch('/api/client-errors', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ events }),
        keepalive: true,
      })
    } catch {
      /* never let error reporting break the app */
    }
  }, 2000)
}

window.addEventListener('error', (event) => {
  reportClientError({
    message: String(event.message || 'Unknown error'),
    stack: event.error instanceof Error ? event.error.stack : undefined,
    path: window.location.pathname,
  })
})

window.addEventListener('unhandledrejection', (event) => {
  reportClientError({
    message: String(event.reason?.message || event.reason || 'Unhandled rejection'),
    stack: event.reason instanceof Error ? event.reason.stack : undefined,
    path: window.location.pathname,
  })
})

const updateSW = registerSW({
  immediate: true,
  onNeedRefresh() {
    window.__PWA_UPDATE__ = updateSW
    window.dispatchEvent(
      new CustomEvent('app-update-available', {
        detail: { updateSW },
      }),
    )
  },
})

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </StrictMode>,
)
