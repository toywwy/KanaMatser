import { StrictMode } from 'react'
import { Capacitor } from '@capacitor/core'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, HashRouter } from 'react-router-dom'
import { App } from './App'
import { PreferencesProvider } from './preferences'
import './styles.css'

const native = Capacitor.isNativePlatform()
const Router = native ? HashRouter : BrowserRouter

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Router><PreferencesProvider><App /></PreferencesProvider></Router>
  </StrictMode>,
)

if (!native && import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    void navigator.serviceWorker.register('/sw.js').catch(error => console.warn('오프라인 준비에 실패했어요.', error))
  })
}
