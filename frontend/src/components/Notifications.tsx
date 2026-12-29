import { useRef } from 'react'
import type { KeyboardEvent } from 'react'
import { Toaster, toast } from 'sonner'

export function Notifications({ theme, mobile }: { theme: 'light' | 'dark'; mobile: boolean }) {
  const previousFocus = useRef<HTMLElement | null>(null)

  function handleKeys(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === 'Escape') {
      event.preventDefault()
      event.stopPropagation()
      toast.dismiss()
      if (previousFocus.current?.isConnected) previousFocus.current.focus({ preventScroll: true })
      return
    }
    if (event.key !== 'Tab') return
    const buttons = Array.from(
      event.currentTarget.querySelectorAll<HTMLButtonElement>(
        '[data-sonner-toast][data-visible="true"][data-removed="false"] button:not(:disabled)',
      ),
    )
    if (!buttons.length) return
    const index = buttons.indexOf(document.activeElement as HTMLButtonElement)
    const next = event.shiftKey ? (index <= 0 ? buttons.length - 1 : index - 1) : (index + 1) % buttons.length
    event.preventDefault()
    buttons[next]?.focus()
  }

  return (
    <div
      onKeyDown={handleKeys}
      onFocus={(event) => {
        if (event.relatedTarget instanceof HTMLElement && !event.currentTarget.contains(event.relatedTarget)) {
          previousFocus.current = event.relatedTarget
        }
      }}
    >
      <Toaster
        theme={theme}
        closeButton
        position={mobile ? 'top-center' : 'bottom-right'}
        visibleToasts={2}
        mobileOffset={{
          top: 'calc(12px + var(--safe-area-inset-top, env(safe-area-inset-top, 0px)))',
          left: 12,
          right: 12,
        }}
        toastOptions={{ className: 'app-toast' }}
      />
    </div>
  )
}
