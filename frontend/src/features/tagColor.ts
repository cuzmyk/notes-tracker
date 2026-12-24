/** Цвета плашек тегов; оттенки — переменные --tag-<цвет>-* в src/index.css. */
export const TAG_COLORS = ['purple', 'blue', 'green', 'pink', 'orange', 'teal'] as const

export type TagColor = (typeof TAG_COLORS)[number]

/**
 * Цвет тега по его имени: один и тот же тег всегда одного цвета — на карточке,
 * в фильтре и в панели прогресса. Цвет не хранится на сервере.
 */
export function tagColor(tag: string): TagColor {
  let hash = 0
  for (const char of tag) hash = (hash * 31 + char.codePointAt(0)!) >>> 0
  return TAG_COLORS[hash % TAG_COLORS.length]
}
