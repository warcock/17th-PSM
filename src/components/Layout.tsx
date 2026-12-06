import { Outlet, Link, useLocation } from 'react-router-dom'
import { useEffect, useMemo, useState } from 'react'
import Lenis from 'lenis'
import { useAuth } from '../contexts/AuthContext'
import { isDark, setTheme } from '../lib/theme'
import { usePermissions } from '../lib/permissions'
import { Sun, Moon, ChevronDown } from 'lucide-react'
import { useDatabase } from '../lib/store'
import {
  ShieldCheck, FolderOpen, FileSignature, GraduationCap, Network,
  Scale, History, ScrollText, Settings, LogOut, Landmark,
  ClipboardList, Users, Ban, ClipboardCheck, ListChecks, FileText,
  BookOpen, Link2, Archive, KeyRound,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'

interface NavItem {
  name: string
  href: string
  icon: LucideIcon
  perm: string
}

interface NavGroup {
  name: string
  items: NavItem[]
}

const navigation: NavGroup[] = [
  {
    name: 'Command',
    items: [
      { name: 'Overview', href: '/', icon: ShieldCheck, perm: 'dashboard.view' },
      { name: 'Personnel Files', href: '/personnel', icon: FolderOpen, perm: 'personnel.view' },
      { name: 'PAR Management', href: '/pars', icon: FileSignature, perm: 'par.submit' },
    ],
  },
  {
    name: 'Recruitment',
    items: [
      { name: 'Applications', href: '/applications', icon: ClipboardList, perm: 'applications.view' },
      { name: 'Trainee List', href: '/trainees', icon: Users, perm: 'trainees.view' },
      { name: 'Blacklist', href: '/blacklist', icon: Ban, perm: 'blacklist.view' },
    ],
  },
  {
    name: 'Training',
    items: [
      { name: 'Cadets', href: '/cadets', icon: GraduationCap, perm: 'cadets.manage' },
      { name: 'FTO Reports', href: '/fto-reports', icon: ClipboardCheck, perm: 'fto.reports.view' },
      { name: 'FTO Checklists', href: '/fto-checklists', icon: ListChecks, perm: 'fto.checklists.view' },
      { name: 'Practice Tests', href: '/practice-tests', icon: FileText, perm: 'practice_tests.view' },
    ],
  },
  {
    name: 'Department',
    items: [
      { name: 'Subdivisions', href: '/subdivisions', icon: Network, perm: 'subdivisions.view' },
      { name: 'Trooper SOPs', href: '/sops', icon: BookOpen, perm: 'sops.view' },
      { name: 'Resource Guide', href: '/resources', icon: Link2, perm: 'resources.view' },
      { name: 'Disciplinary Register', href: '/discipline', icon: Scale, perm: 'discipline.view' },
      { name: 'Career Activity', href: '/career', icon: History, perm: 'career.view' },
    ],
  },
  {
    name: 'Archives',
    items: [
      { name: 'Resigned Personnel', href: '/resigned', icon: Archive, perm: 'resigned.view' },
    ],
  },
  {
    name: 'Administration',
    items: [
      { name: 'Audit Log', href: '/audit', icon: ScrollText, perm: 'audit.view' },
      { name: 'Permissions', href: '/permissions', icon: KeyRound, perm: 'permissions.manage' },
      { name: 'System Settings', href: '/settings', icon: Settings, perm: 'settings.manage' },
    ],
  },
]

export default function Layout() {
  const location = useLocation()
  const { userProfile, role, signOut, isDevelopment, personnelId } = useAuth()
  const { db } = useDatabase()
  const { can } = usePermissions()

  const pendingPars = db?.pars.filter((p) => ['submitted', 'under_review', 'info_requested'].includes(p.status)).length ?? 0
  const myRank = personnelId ? db?.personnel.find((p) => p.id === personnelId)?.rank : null

  // Theme state · class is applied to <html>; persisted in localStorage.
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

  // Permission-filtered groups; empty groups are hidden entirely.
  const visibleGroups = useMemo(
    () =>
      navigation
        .map((g) => ({ ...g, items: g.items.filter((i) => can(i.perm)) }))
        .filter((g) => g.items.length > 0),
    [can]
  )

  // Collapsible groups · open by default; the group containing the active
  // route is forced open on navigation.
  const [closed, setClosed] = useState<Record<string, boolean>>({})
  useEffect(() => {
    const active = visibleGroups.find((g) => g.items.some((i) => isActive(i.href)))
    if (active) setClosed((c) => (c[active.name] ? { ...c, [active.name]: false } : c))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.pathname, visibleGroups])
  const isGroupOpen = (name: string) => !closed[name]
  const toggleGroup = (name: string) => setClosed((c) => ({ ...c, [name]: !closed[name] }))

  const current = navigation.flatMap((g) => g.items).find((n) => isActive(n.href))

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

        {/* Nav · data-lenis-prevent keeps Lenis from hijacking wheel events
            inside this nested scroller */}
        <nav data-lenis-prevent className="flex-1 overflow-y-auto px-3 pb-4 overscroll-contain">
          {visibleGroups.map((group) => {
            const open = isGroupOpen(group.name)
            return (
              <div key={group.name} className="mt-4 first:mt-1">
                <button
                  onClick={() => toggleGroup(group.name)}
                  className="eyebrow px-2.5 mb-1.5 w-full flex items-center justify-between hover:text-ink transition-colors"
                >
                  <span>{group.name}</span>
                  <ChevronDown size={11} className={`transition-transform ${open ? '' : '-rotate-90'}`} />
                </button>
                {open && group.items.map((item) => (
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
            )
          })}
        </nav>

        {/* Footer */}
        <div className="border-t border-line px-5 py-4">
          {personnelId && (
            <Link
              to={`/personnel/${personnelId}`}
              className="flex items-center gap-2 rounded-lg px-2.5 py-2 mb-3 text-[12.5px] font-medium text-inkSoft hover:text-ink hover:bg-surface/70 border border-lineSoft transition-colors"
            >
              <FolderOpen size={14} className="text-accent" />
              My personnel file
            </Link>
          )}
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-full bg-navy text-paper text-[11px] font-bold flex items-center justify-center">
              {initials}
            </div>
            <div className="min-w-0">
              <div className="text-[12.5px] font-semibold truncate">{userProfile?.display_name || 'User'}</div>
              <div className="text-[10px] uppercase tracking-micro text-muted">
                {isDevelopment ? 'Demo · Admin' : (myRank || role)}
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
                  DEMO MODE · local data
                </span>
              )}
              {myRank && (
                <span className="chip bg-navyDeep text-paper border border-navyDeep/30 hidden sm:inline-flex" title="Your rank">
                  {myRank}
                </span>
              )}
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
