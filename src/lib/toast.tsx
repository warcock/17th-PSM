import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from 'react'
import SwipeToast, { type SwipeToastCloseReason } from '../components/SwipeToast'

export interface ToastOptions {
  description?: ReactNode
  icon?: ReactNode
  actionLabel?: ReactNode
  onAction?: () => void
  duration?: number
  closeButton?: boolean
}

interface ToastItem {
  id: number
  title: ReactNode
  description?: ReactNode
  icon?: ReactNode
  actionLabel?: ReactNode
  onAction?: () => void
  duration: number
  closeButton: boolean
}

type ToastFn = (title: ReactNode, opts?: ToastOptions) => void

const ToastContext = createContext<ToastFn>(() => {})

export function useToast(): ToastFn {
  return useContext(ToastContext)
}

const MAX_TOASTS = 4

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([])
  const idRef = useRef(0)

  const push = useCallback<ToastFn>((title, opts = {}) => {
    const id = ++idRef.current
    setToasts((t) => [
      ...t.slice(-(MAX_TOASTS - 1)),
      {
        id,
        title,
        description: opts.description,
        icon: opts.icon,
        actionLabel: opts.actionLabel,
        onAction: opts.onAction,
        duration: opts.duration ?? 4000,
        closeButton: opts.closeButton ?? true,
      },
    ])
  }, [])

  const dismiss = useCallback((id: number) => {
    setToasts((t) => t.filter((x) => x.id !== id))
  }, [])

  return (
    <ToastContext.Provider value={push}>
      {children}
      <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-[99999] flex flex-col items-center">
        {toasts.map((t) => (
          <SwipeToast
            key={t.id}
            inline
            open
            title={t.title}
            description={t.description}
            icon={t.icon}
            actionLabel={t.actionLabel}
            onAction={t.onAction}
            duration={t.duration}
            closeButton={t.closeButton}
            background="rgb(var(--c-navyDeep))"
            color="rgb(var(--c-cream))"
            fuseColor="rgb(var(--c-cream))"
            width={480}
            radius={8}
            className="swipe-toast--compact"
            onClose={(_reason: SwipeToastCloseReason) => dismiss(t.id)}
          />
        ))}
      </div>
    </ToastContext.Provider>
  )
}
