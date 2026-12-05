import './styles/index.css'

import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import { OverlayApp } from './screens/overlay/Overlay'

window.addEventListener('error', (e) =>
  window.downq.win.log('error js', e.message, `${e.filename}:${e.lineno}`)
)
window.addEventListener('unhandledrejection', (e) =>
  window.downq.win.log('promesa rechazada', String(e.reason?.message ?? e.reason))
)

createRoot(document.getElementById('root')!).render(
  <StrictMode>{location.hash === '#overlay' ? <OverlayApp /> : <App />}</StrictMode>
)
