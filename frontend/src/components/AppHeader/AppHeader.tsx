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
      <h1 className={styles.title}>{title}</h1>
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
