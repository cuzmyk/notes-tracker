import { useId } from 'react'
import type { TagProgress } from '../../features/progress'
import { tagColor } from '../../features/tagColor'
import styles from './ProgressPanel.module.css'

export interface ProgressPanelProps {
  /** Теги по алфавиту: сколько записок с тегом в «Готово» из всех (features/progress). */
  items: TagProgress[]
}

/** Панель «Прогресс» (docs/spec.md, «Прогресс по тегам»). */
export function ProgressPanel({ items }: ProgressPanelProps) {
  const headingId = useId()
  return (
    <section className={styles.panel} aria-labelledby={headingId}>
      <h2 id={headingId} className={styles.heading}>
        Прогресс
      </h2>
      {items.length === 0 ? (
        <p className={styles.empty}>Тегов пока нет</p>
      ) : (
        <ul className={styles.list}>
          {items.map(({ tag, done, total }) => (
            <li key={tag} className={styles.item} data-color={tagColor(tag)}>
              <div className={styles.row}>
                <span className={styles.tag}>{tag}</span>
                <span className={styles.count} aria-hidden="true">
                  {done}/{total}
                </span>
              </div>
              <div
                className={styles.track}
                role="progressbar"
                aria-label={`${tag}: готово ${done} из ${total}`}
                aria-valuemin={0}
                aria-valuemax={total}
                aria-valuenow={done}
              >
                <div className={styles.bar} style={{ width: total ? `${(done / total) * 100}%` : 0 }} />
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
