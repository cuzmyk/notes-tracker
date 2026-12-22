import { type ReactNode, useEffect, useId, useRef } from 'react'
import styles from './Sidebar.module.css'

export interface SidebarProps {
  heading: string
  /** При смене ключа фокус переходит в сайдбар: на поле с data-autofocus или на заголовок. */
  focusKey: string
  onClose: () => void
  children: ReactNode
}

export function Sidebar({ heading, focusKey, onClose, children }: SidebarProps) {
  const headingId = useId()
  const asideRef = useRef<HTMLElement>(null)

  useEffect(() => {
    const aside = asideRef.current
    const target =
      aside?.querySelector<HTMLElement>('[data-autofocus]') ?? aside?.querySelector<HTMLElement>('h2')
    target?.focus()
  }, [focusKey])

  return (
    <aside ref={asideRef} className={styles.sidebar} aria-labelledby={headingId}>
      <header className={styles.header}>
        <h2 id={headingId} tabIndex={-1} className={styles.heading}>
          {heading}
        </h2>
        <button type="button" className={styles.close} aria-label="Закрыть" onClick={onClose}>
          ×
        </button>
      </header>
      <div className={styles.content}>{children}</div>
    </aside>
  )
}
