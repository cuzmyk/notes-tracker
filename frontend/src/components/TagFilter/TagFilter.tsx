import styles from './TagFilter.module.css'

export interface TagFilterProps {
  tags: string[]
  selectedTags: string[]
  onToggle: (tag: string) => void
  onReset: () => void
}

export function TagFilter({ tags, selectedTags, onToggle, onReset }: TagFilterProps) {
  if (tags.length === 0) {
    return null
  }

  return (
    <div role="group" aria-label="Фильтр по тегам" className={styles.filter}>
      <ul className={styles.tags}>
        {tags.map((tag) => (
          <li key={tag}>
            <button
              type="button"
              className={styles.tag}
              aria-pressed={selectedTags.includes(tag)}
              onClick={() => onToggle(tag)}
            >
              {tag}
            </button>
          </li>
        ))}
      </ul>
      {selectedTags.length > 0 && (
        <button type="button" className={styles.reset} onClick={onReset}>
          Сбросить
        </button>
      )}
    </div>
  )
}
