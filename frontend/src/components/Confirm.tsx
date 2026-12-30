import { mobileMedia, useMedia } from '../hooks/useMedia'
import { ModalForm } from './ModalForm'
import { Button } from './ui'

export function Confirm(props: {
  open: boolean
  title: string
  text: string
  action: string
  cancel?: string
  close: () => void
  go: () => void
}) {
  const mobile = useMedia(mobileMedia)
  return (
    <ModalForm
      mobile={mobile}
      open={props.open}
      onOpenChange={(next) => !next && props.close()}
      title={props.title}
      description={props.text}
    >
      <div className="form-footer">
        <Button onClick={props.close}>{props.cancel ?? 'Cancel'}</Button>
        <Button variant="primary" onClick={props.go}>
          {props.action}
        </Button>
      </div>
    </ModalForm>
  )
}
