import { Outlet, Link, useLocation } from 'react-router-dom'
import { useEffect, useState } from 'react'
import Lenis from 'lenis'
import { useAuth } from '../contexts/AuthContext'
import { isDark, setTheme } from '../lib/theme'
import { Sun, Moon } from 'lucide-react'
import { useDatabase } from '../lib/store'
import {
  ShieldCheck, FolderOpen, FileSignature, GraduationCap, Network,
  Scale, History, ScrollText, Settings, LogOut, Landmark,
} from 'lucide-react'

const navigation = [
  { name: 'Overview', href: '/', icon: ShieldCheck, section: 'Command' },
  { name: 'Personnel Files', href: '/personnel', icon: FolderOpen, section: 'Archive' },
  { name: 'Action Requests', href: '/pars', icon: FileSignature, section: 'Archive' },
  { name: 'Cadet Program', href: '/cadets', icon: GraduationCap, section: 'Archive' },
  { name: 'Subdivisions', href: '/subdivisions', icon: Network, section: 'Organization' },
  { name: 'Disciplinary Register', href: '/discipline', icon: Scale, section: 'Organization' },
  { name: 'Career Activity', href: '/career', icon: History, section: 'Organization' },
  { name: 'Audit Log', href: '/audit', icon: ScrollText, section: 'System' },
  { name: 'Settings', href: '/settings', icon: Settings, section: 'System' },
]

const sections = ['Command', 'Archive', 'Organization', 'System']

export default function Layout() {
  const location = useLocation()
  const { userProfile, role, signOut, isDevelopment } = useAuth()
  const { db } = useDatabase()

  const pendingPars = db?.pars.filter((p) => ['submitted', 'under_review', 'info_requested'].includes(p.status)).length ?? 0

  // Theme state — class is applied to <html>; persisted in localStorage.
  const [dark, setDark] = useState(isDark)
  const flipTheme = () => {
    const next = !dark
    setTheme(next)
    setDark(next)
  }

  // Lenis smooth scroll (respects reduced-motion)
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const lenis = new Lenis({ lerp: 0.09, wheelMultiplier: 0.9 })
    let raf = 0
    const loop = (t: number) => { lenis.raf(t); raf = requestAnimationFrame(loop) }
    raf = requestAnimationFrame(loop)
    return () => { cancelAnimationFrame(raf); lenis.destroy() }
  }, [])

  const isActive = (href: string) =>
    href === '/' ? location.pathname === '/' : location.pathname.startsWith(href)

  const current = navigation.find((n) => isActive(n.href))

  const initials = (userProfile?.display_name || 'S')
    .split(' ').map((n: string) => n[0]).slice(0, 2).join('').toUpperCase()

  return (
    <div className="flex min-h-screen bg-paper text-ink">
      {/* ── Sidebar ─────────────────────────────────────────── */}
      <aside className="w-[236px] shrink-0 bg-ivory/70 border-r border-line flex flex-col sticky top-0 h-screen">
        {/* Brand */}
        <div className="px-5 pt-6 pb-5">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-navyDeep text-paper flex items-center justify-center shadow-sm">
              <Landmark className="w-4.5 h-4.5" size={18} />
            </div>
            <div>
              <div className="font-serif font-semibold text-[17px] leading-none tracking-tight">SASP</div>
              <div className="text-[9.5px] font-semibold uppercase tracking-micro text-muted mt-1">
                Personnel Administration
              </div>
            </div>
          </div>
          <div className="mt-4 h-px bg-line" />
          <div className="mt-3 text-[10.5px] text-muted leading-relaxed">
            San Andreas State Police<br />17th Street RP · Internal Records
          </div>
        </div>

        {/* Nav */}
        <nav className="flex-1 overflow-y-auto px-3 pb-4">
          {sections.map((section) => (
            <div key={section} className="mt-4 first:mt-1">
              <div className="eyebrow px-2.5 mb-1.5">{section}</div>
              {navigation.filter((n) => n.section === section).map((item) => (
                <Link
                  key={item.name}
                  to={item.href}
                  className={`group flex items-center gap-2.5 rounded-lg px-2.5 py-[7px] mb-0.5 text-[13px] font-medium transition-colors relative ${
                    isActive(item.href)
                      ? 'bg-surface text-ink shadow-sm border border-lineSoft'
                      : 'text-inkSoft hover:text-ink hover:bg-surface/60 border border-transparent'
                  }`}
                >
                  {isActive(item.href) && (
                    <span className="absolute left-0 top-1/2 -translate-y-1/2 w-[3px] h-5 rounded-r bg-accent" />
                  )}
                  <item.icon size={15} className={isActive(item.href) ? 'text-accent' : 'text-muted group-hover:text-inkSoft'} />
                  <span className="flex-1">{item.name}</span>
                  {item.href === '/pars' && pendingPars > 0 && (
                    <span className="chip bg-amberSoft text-amber">{pendingPars}</span>
                  )}
                </Link>
              ))}
            </div>
          ))}
        </nav>

        {/* Footer */}
        <div className="border-t border-line px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-full bg-navy text-paper text-[11px] font-bold flex items-center justify-center">
              {initials}
            </div>
            <div className="min-w-0">
              <div className="text-[12.5px] font-semibold truncate">{userProfile?.display_name || 'User'}</div>
              <div className="text-[10px] uppercase tracking-micro text-muted">
                {isDevelopment ? 'Demo · Admin' : role}
              </div>
            </div>
            <button onClick={signOut} className="ml-auto p-1.5 text-muted hover:text-brick transition-colors" title="Sign out">
              <LogOut size={15} />
            </button>
          </div>
        </div>
      </aside>

      {/* ── Main ────────────────────────────────────────────── */}
      <main className="min-w-0 flex-1 grain">
        {/* Top bar */}
        <header className="sticky top-0 z-30 bg-paper/85 backdrop-blur border-b border-lineSoft">
          <div className="max-w-[1440px] mx-auto px-8 h-[58px] flex items-center justify-between">
            <div className="flex items-center gap-2 text-[12.5px] text-muted">
              <span className="font-medium text-inkSoft">SASP Records</span>
              <span className="text-line">/</span>
              <span className="text-ink font-medium">{current?.name || 'Overview'}</span>
            </div>
            <div className="flex items-center gap-3">
              <button
                onClick={flipTheme}
                className="p-2 rounded-lg text-muted hover:text-ink hover:bg-ivory transition-colors"
                title={dark ? 'Switch to light mode' : 'Switch to dark mode'}
              >
                {dark ? <Sun size={16} /> : <Moon size={16} />}
              </button>
              {isDevelopment && (
                <span className="chip bg-amberSoft text-amber border border-amber/20">
                  DEMO MODE — local data
                </span>
              )}
              <span className="chip bg-accentSoft text-accent border border-accent/15">
                {isDevelopment ? 'Administrator' : role}
              </span>
            </div>
          </div>
        </header>

        <div className="max-w-[1440px] mx-auto px-8 py-8">
          <Outlet />
        </div>
      </main>
    </div>
  )
}
