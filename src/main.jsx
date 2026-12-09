import React from 'react'
import ReactDOM from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import './index.css'

const root = ReactDOM.createRoot(document.getElementById('root'))
const standaloneLab = import.meta.env.VITE_RULES_LAB_STANDALONE === 'true'

async function startApp() {
  if (standaloneLab) {
    // Isolated local-only preview: no auth, Supabase client, or real participant data.
    const { default: Vote2027Page } = await import('./pages/Vote2027Page')
    root.render(
      <React.StrictMode>
        <BrowserRouter><Vote2027Page standalone /></BrowserRouter>
      </React.StrictMode>
    )
    return
  }

  const [{ default: App }, { AuthProvider }, { default: ParticleCanvas }] = await Promise.all([
    import('./App'),
    import('./contexts/AuthContext'),
    import('./components/ParticleCanvas'),
  ])
  root.render(
    <React.StrictMode>
      <BrowserRouter>
        <AuthProvider>
          <ParticleCanvas />
          <App />
        </AuthProvider>
      </BrowserRouter>
    </React.StrictMode>
  )
}

startApp()
