import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../contexts/AuthContext'
import { isDevelopmentMode } from '../lib/supabase'
import { isDark, setTheme } from '../lib/theme'
import {
  Landmark, Sun, Moon,
} from 'lucide-react'

export default function Login() {
  const { signIn, isDevelopment } = useAuth()
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [dark, setDark] = useState(isDark)

  const dev = isDevelopmentMode || isDevelopment

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      await signIn(email || 'demo@sasp.local', password || 'demo')
      navigate('/')
    } catch (err: any) {
      setError(err.message || 'Sign-in failed')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="min-h-screen relative bg-navyDeep flex items-center justify-center p-4 sm:p-6 overflow-hidden">
      {/* backdrop · precinct photo */}
      <div
        className="absolute inset-0 bg-cover bg-center"
        style={{ backgroundImage: 'url(/login-bg.webp)' }}
        aria-hidden="true"
      />
      <div className="absolute inset-0 bg-navyDeep/70" aria-hidden="true" />
      <div className="absolute inset-0 pointer-events-none shadow-[inset_0_0_220px_rgb(5_15_28/0.7)]" aria-hidden="true" />

      {/* theme toggle */}
      <button
        onClick={() => { const n = !dark; setTheme(n); setDark(n) }}
        className="absolute top-5 right-5 z-10 p-2.5 rounded-xl border border-cream/20 bg-cream/10 text-cream/80 hover:text-cream transition-colors"
        title={dark ? 'Switch to light mode' : 'Switch to dark mode'}
      >
        {dark ? <Sun size={17} /> : <Moon size={17} />}
      </button>

      {/* centered sign-in card */}
      <div className="relative w-full max-w-sm">
        <div className="rounded-md border border-cream/15 bg-surface shadow-[0_24px_80px_rgb(0_0_0/0.45)] p-6 sm:p-8">
          <div className="flex items-center gap-3 mb-7">
            <div className="w-11 h-11 rounded-lg bg-navyDeep text-cream flex items-center justify-center">
              <Landmark size={20} />
            </div>
            <div>
              <div className="text-[17px] font-semibold tracking-tight">SASP Personnel</div>
              <div className="text-[10px] uppercase tracking-micro text-muted">San Andreas State Police</div>
            </div>
          </div>

          <div className="eyebrow mb-2">Restricted system</div>
          <h2 className="text-[24px] font-semibold tracking-tight mb-1.5">Sign in</h2>
          <p className="text-[13px] text-muted mb-6">Authorized SASP personnel only. All access is logged.</p>

          <form onSubmit={submit} className="space-y-4">
            <div>
              <label className="label">Email</label>
              <input className="input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="name@sasp.local" autoComplete="email" />
            </div>
            <div>
              <label className="label">Password</label>
              <input className="input" type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="••••••••" autoComplete="current-password" />
            </div>
            {error && <div className="text-[12.5px] text-brick bg-brickSoft/60 border border-brick/20 rounded-lg px-3.5 py-2.5">{error}</div>}
            <button type="submit" className="btn-primary w-full justify-center py-2.5" disabled={busy}>
              {busy ? 'Signing in…' : 'Sign in'}
            </button>
          </form>

          {dev && (
            <div className="mt-6 rounded-xl border border-amber/25 bg-amberSoft/50 px-4 py-3.5">
              <div className="text-[11px] font-semibold uppercase tracking-micro text-amber mb-1">Demo mode</div>
              <p className="text-[12px] text-amber/90 leading-relaxed mb-2.5">
                No Supabase credentials configured. You can enter with any credentials · the demo workspace loads with seeded roster data stored locally in this browser.
              </p>
              <button
                onClick={async () => { await signIn('demo@sasp.local', 'demo'); navigate('/') }}
                className="text-[12.5px] font-semibold text-amber underline underline-offset-2 hover:text-ink transition-colors"
              >
                Enter demo workspace →
              </button>
            </div>
          )}
        </div>

        <div className="mt-5 text-center text-[10.5px] text-cream/50">
          17th Street RP · San Andreas State Police · Internal use only
        </div>
      </div>
    </div>
  )
}
