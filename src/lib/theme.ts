import { useEffect, useState } from 'react'

const KEY = 'sasp-theme'
const EVENT = 'sasp-theme-change'

export function isDark(): boolean {
  return document.documentElement.classList.contains('dark')
}

export function setTheme(dark: boolean) {
  document.documentElement.classList.toggle('dark', dark)
  try {
    localStorage.setItem(KEY, dark ? 'dark' : 'light')
  } catch {}
  window.dispatchEvent(new Event(EVENT))
}

export function toggleTheme(): boolean {
  const next = !isDark()
  setTheme(next)
  return next
}

/** Resolve a theme token ("r g b" triplet) to a usable CSS color for canvas/SVG libs. */
export function themeColor(name: string): string {
  const v = getComputedStyle(document.documentElement).getPropertyValue(`--c-${name}`).trim()
  return v ? `rgb(${v})` : '#888'
}

/** React hook: current dark-mode state, re-renders on toggle. */
export function useTheme(): boolean {
  const [dark, setDark] = useState(isDark())
  useEffect(() => {
    const h = () => setDark(isDark())
    window.addEventListener(EVENT, h)
    return () => window.removeEventListener(EVENT, h)
  }, [])
  return dark
}
