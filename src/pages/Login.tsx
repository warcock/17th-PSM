import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../contexts/AuthContext'
import { isDevelopmentMode } from '../lib/supabase'
import { isDark, setTheme } from '../lib/theme'
import { Landmark, ShieldCheck, FolderOpen, FileSignature, Sun, Moon } from 'lucide-react'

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
    <div className="min-h-screen bg-paper grain flex relative">
      {/* theme toggle */}
      <button
        onClick={() => { const n = !dark; setTheme(n); setDark(n) }}
        className="absolute top-5 right-5 z-10 p-2.5 rounded-xl border border-line bg-surface text-muted hover:text-ink transition-colors"
        title={dark ? 'Switch to light mode' : 'Switch to dark mode'}
      >
        {dark ? <Sun size={17} /> : <Moon size={17} />}
      </button>
      {/* left — brand panel */}
      <div className="hidden lg:flex w-[46%] bg-navyDeep text-paper flex-col justify-between p-12 relative overflow-hidden">
        <div className="absolute inset-0 opacity-[0.06]" style={{ backgroundImage: 'radial-gradient(circle at 1px 1px, #f5f1e8 1px, transparent 0)', backgroundSize: '26px 26px' }} />
        <div className="relative">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-paper/10 border border-paper/20 flex items-center justify-center">
              <Landmark size={20} />
            </div>
            <div>
              <div className="font-serif text-[22px] font-semibold tracking-tight">SASP</div>
              <div className="text-[10px] uppercase tracking-micro text-paper/60">Personnel Administration</div>
            </div>
          </div>
        </div>
        <div className="relative">
          <h1 className="font-serif text-[42px] font-medium leading-[1.08] tracking-tight max-w-md">
            The department's memory, <span className="italic text-paper/80">kept in order.</span>
          </h1>
          <p className="text-paper/60 text-[14px] mt-5 max-w-sm leading-relaxed">
            Personnel files, action requests, and organizational records for the San Andreas State Police — designed as a modern institutional archive.
          </p>
        </div>
        <div className="relative flex gap-6 text-[11px] uppercase tracking-micro text-paper/50">
          <span className="flex items-center gap-1.5"><FolderOpen size={13} /> Dossiers</span>
          <span className="flex items-center gap-1.5"><FileSignature size={13} /> PAR workflow</span>
          <span className="flex items-center gap-1.5"><ShieldCheck size={13} /> Audited</span>
        </div>
      </div>

      {/* right — form */}
      <div className="flex-1 flex items-center justify-center p-8">
        <div className="w-full max-w-sm">
          <div className="lg:hidden flex items-center gap-3 mb-8">
            <div className="w-10 h-10 rounded-xl bg-navyDeep text-paper flex items-center justify-center"><Landmark size={18} /></div>
            <div className="font-serif text-[20px] font-semibold">SASP Personnel</div>
          </div>

          <div className="eyebrow mb-2">Restricted system</div>
          <h2 className="font-serif text-[28px] font-semibold tracking-tight mb-1.5">Sign in</h2>
          <p className="text-[13px] text-muted mb-7">Authorized SASP personnel only. All access is logged.</p>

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
                No Supabase credentials configured. You can enter with any credentials — the demo workspace loads with seeded roster data stored locally in this browser.
              </p>
              <button
                onClick={async () => { await signIn('demo@sasp.local', 'demo'); navigate('/') }}
                className="text-[12.5px] font-semibold text-amber underline underline-offset-2 hover:text-ink transition-colors"
              >
                Enter demo workspace →
              </button>
            </div>
          )}

          <div className="mt-8 text-[10.5px] text-muted leading-relaxed">
            17th Street RP · San Andreas State Police · Internal use only
          </div>
        </div>
      </div>
    </div>
  )
}
