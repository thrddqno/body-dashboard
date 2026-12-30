import { useEffect, useRef, useState } from 'react'
import { useBlocker } from 'react-router-dom'
import { Confirm } from '../components/Confirm'

/**
 * Asks before changes are lost: on every navigation, including the phone's back button, and when the browser
 * reloads or closes the tab. The router allows one of these on a page.
 */
export function useUnsavedChanges(dirty: boolean, text: string) {
  const released = useRef(false)
  const [leave, setLeave] = useState<(() => void) | null>(null)
  const blocker = useBlocker(() => dirty && !released.current)
  useEffect(() => {
    if (!dirty) {
      released.current = false
      return
    }
    const warn = (event: BeforeUnloadEvent) => event.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty])

  /** Call when the changes are stored, before leaving. */
  const release = () => {
    released.current = true
  }
  return {
    release,
    /** For closing or cancelling a form without leaving the page. */
    ask: (go: () => void) => (dirty ? setLeave(() => go) : go()),
    question: (
      <Confirm
        open={blocker.state === 'blocked' || leave !== null}
        title="Leave without saving?"
        text={text}
        action="Leave"
        cancel="Keep editing"
        close={() => {
          setLeave(null)
          blocker.reset?.()
        }}
        go={() => {
          release()
          setLeave(null)
          leave?.()
          blocker.proceed?.()
        }}
      />
    ),
  }
}
