import styles from './AppHeader.module.css'

export interface AppHeaderProps {
  title: string
  /** Email вошедшего пользователя; пока не загружен — не показывается. */
  userEmail?: string
  /** Передан — в шапке есть кнопка «Выйти». */
  onLogout?: () => void
}

export function AppHeader({ title, userEmail, onLogout }: AppHeaderProps) {
  return (
    <header className={styles.header}>
      <div className={styles.brand}>
        <span className={styles.logo} aria-hidden="true">
          {title.charAt(0)}
        </span>
        <h1 className={styles.title}>{title}</h1>
      </div>
      {onLogout && (
        <div className={styles.account}>
          {userEmail && <span className={styles.email}>{userEmail}</span>}
          <button type="button" className="btn" onClick={onLogout}>
            Выйти
          </button>
        </div>
      )}
    </header>
  )
}
