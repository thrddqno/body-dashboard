import { useQuery } from '@tanstack/react-query'
import { Command } from 'cmdk'
import { ArrowRight, Dumbbell, Moon, Scale, Search, X } from 'lucide-react'
import { Dialog } from 'radix-ui'
import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { queries } from '../api/queries'
import { sections, youPages } from '../app/navigation'
import { workoutLogUrl } from '../features/workouts/links'
import { localDate } from '../utils/format'
import { Button } from './ui'

/** Every page and tab, and the two forms that have no page of their own in the menu. */
const pages = [
  { to: '/progress?new', label: 'Log weight', icon: Scale },
  { to: '/daily-log', label: 'Log sleep, steps and food', icon: Moon },
  ...sections.flatMap(({ to, label, icon, tabs }) =>
    tabs ? tabs.map((tab) => ({ to: tab.to, label: `${label}: ${tab.label}`, icon })) : [{ to, label, icon }],
  ),
  ...youPages,
]

export function QuickActions() {
  const [open, setOpen] = useState(false)
  const trigger = useRef<HTMLButtonElement>(null)
  const returnFocus = useRef<HTMLElement | null>(null)
  const navigate = useNavigate()
  const dashboard = useQuery({ ...queries.dashboard(), enabled: open })
  const shortcut = /Mac|iPhone|iPad/.test(navigator.platform) ? '⌘ K' : 'Ctrl K'

  useEffect(() => {
    function shortcutPressed(event: KeyboardEvent) {
      if ((!event.metaKey && !event.ctrlKey) || event.key.toLowerCase() !== 'k' || event.repeat) return
      if (!open && document.querySelector('[role="dialog"][data-state="open"]')) return
      event.preventDefault()
      if (!open)
        returnFocus.current =
          document.activeElement instanceof HTMLElement && document.activeElement !== document.body
            ? document.activeElement
            : trigger.current
      setOpen(!open)
    }
    document.addEventListener('keydown', shortcutPressed)
    return () => document.removeEventListener('keydown', shortcutPressed)
  }, [open])

  function go(path: string) {
    setOpen(false)
    void navigate(path)
  }

  return (
    <Dialog.Root
      open={open}
      onOpenChange={(next) => {
        if (next) returnFocus.current = trigger.current
        setOpen(next)
      }}
    >
      <Dialog.Trigger asChild>
        <Button ref={trigger} variant="ghost" aria-label="Quick actions">
          <Search size={18} aria-hidden="true" />
          <kbd aria-hidden="true">{shortcut}</kbd>
        </Button>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="overlay-backdrop" />
        <Dialog.Content
          className="overlay-content dialog command-dialog"
          onCloseAutoFocus={(event) => {
            event.preventDefault()
            if (returnFocus.current?.isConnected) returnFocus.current.focus()
          }}
        >
          <div className="overlay-heading">
            <div>
              <Dialog.Title className="overlay-title">Quick actions</Dialog.Title>
              <Dialog.Description className="sr-only">Search destinations and workout actions.</Dialog.Description>
            </div>
            <Dialog.Close asChild>
              <Button variant="ghost" className="icon-button" aria-label="Close">
                <X size={18} />
              </Button>
            </Dialog.Close>
          </div>
          <Command label="Search quick actions" loop>
            <Command.Input autoFocus className="control" placeholder="Search actions" />
            <Command.List>
              <Command.Empty>No matching actions.</Command.Empty>
              <Command.Item
                onSelect={() => go(workoutLogUrl(dashboard.data?.today.date ?? localDate()))}
                value="Start today's workout"
                disabled={dashboard.isPending}
              >
                <Dumbbell size={17} aria-hidden="true" />
                Start today’s workout
                <ArrowRight size={15} aria-hidden="true" />
              </Command.Item>
              {pages.map(({ to, label, icon: Icon }) => (
                <Command.Item key={to} value={label} onSelect={() => go(to)}>
                  <Icon size={17} aria-hidden="true" />
                  {label}
                  <ArrowRight size={15} aria-hidden="true" />
                </Command.Item>
              ))}
            </Command.List>
          </Command>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
