const formatter = new Intl.DateTimeFormat('ru-RU', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
})

/** Дата для карточки: «25 окт. 2026 г.». */
export function formatDate(iso: string): string {
  return formatter.format(new Date(iso))
}
