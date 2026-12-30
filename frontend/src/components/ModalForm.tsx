import type { ReactNode } from 'react'
import { useRef } from 'react'
import { X } from 'lucide-react'
import { Dialog } from 'radix-ui'
import { Drawer } from 'vaul'
import { Button } from './ui'

export function ModalForm({
  mobile,
  open,
  onOpenChange,
  trigger,
  title,
  description,
  className = '',
  children,
}: {
  mobile: boolean
  open: boolean
  onOpenChange: (next: boolean) => void
  /** Leave out when something else opens it. */
  trigger?: ReactNode
  title: string
  description?: string
  className?: string
  children: ReactNode
}) {
  const sheet = useRef<HTMLDivElement>(null)
  const backdrop = useRef<HTMLDivElement>(null)
  // The form can refuse to close. A sheet that was dragged down then has to go back up by itself.
  const changeSheet = (next: boolean) => {
    onOpenChange(next)
    if (next) return
    requestAnimationFrame(() => {
      if (sheet.current?.dataset.state !== 'open') return
      sheet.current.style.transform = ''
      backdrop.current?.style.removeProperty('opacity')
    })
  }
  const content = (heading: ReactNode, detail: ReactNode, close: ReactNode) => (
    <>
      <div className="overlay-heading">
        <div>
          {heading}
          {detail}
        </div>
        {close}
      </div>
      {children}
    </>
  )
  const closeButton = (
    <Button variant="ghost" className="icon-button" aria-label="Close">
      <X size={19} />
    </Button>
  )
  if (mobile)
    return (
      <Drawer.Root open={open} onOpenChange={changeSheet} autoFocus repositionInputs={false}>
        {trigger && <Drawer.Trigger asChild>{trigger}</Drawer.Trigger>}
        <Drawer.Portal>
          <Drawer.Overlay ref={backdrop} className="overlay-backdrop" />
          <Drawer.Content ref={sheet} className={`overlay-content bottom-sheet ${className}`}>
            <div className="sheet-handle" aria-hidden="true" />
            {content(
              <Drawer.Title className="overlay-title">{title}</Drawer.Title>,
              <Drawer.Description className={description ? 'muted' : 'sr-only'}>
                {description ?? title}
              </Drawer.Description>,
              <Drawer.Close asChild>{closeButton}</Drawer.Close>,
            )}
          </Drawer.Content>
        </Drawer.Portal>
      </Drawer.Root>
    )
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      {trigger && <Dialog.Trigger asChild>{trigger}</Dialog.Trigger>}
      <Dialog.Portal>
        <Dialog.Overlay className="overlay-backdrop" />
        <Dialog.Content className={`overlay-content dialog ${className}`}>
          {content(
            <Dialog.Title className="overlay-title">{title}</Dialog.Title>,
            <Dialog.Description className="muted">{description}</Dialog.Description>,
            <Dialog.Close asChild>{closeButton}</Dialog.Close>,
          )}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
