# Фронтенд

## Команды (из frontend/)

- npm run dev — dev-сервер на http://localhost:5173 (порт фиксирован)
- npm run lint · npm run typecheck · npm run test -- --run
- npm run build — сборка в dist/

## Структура

- src/main.tsx — точка входа; src/App.tsx — корневой компонент
- src/components/<Имя>/ — компоненты: <Имя>.tsx, <Имя>.test.tsx, index.ts, <Имя>.module.css при своих стилях; данные только через props
- src/pages/<Имя>/ — страницы: загружают данные через src/api/ и держат состояние
- src/api/ — единственное место доступа к данным: notesApi.ts (fetch по относительным путям /api/...), queries.ts (хуки TanStack Query), schema.d.ts (сгенерирован, руками не править); компоненты не делают запросы
- src/features/ — чистые функции с тестами рядом (formatDate, noteDraft, sidebar, reorder); лимиты полей — только из limits.ts; логику не класть в компоненты
- src/test/ — setup.ts (jest-dom, очистка, возврат fetch), makeNote(), installFakeApi() — поддельный API в памяти, renderWithQueryClient()

## Соглашения

- Только функциональные компоненты и хуки.
- Состояние — только то, что нельзя вычислить; производные данные (видимые записки, список тегов) вычисляются при отрисовке, без useState и useEffect.
- key в списках — id из данных, никогда не индекс.
- Даты — через src/features/formatDate (Intl.DateTimeFormat); библиотеки для дат не добавлять.
- Тесты проверяют поведение (что видит пользователь), а не внутреннее состояние.
- Поиск элементов в тестах — по роли и тексту, не по классам и не через querySelector; действия — через @testing-library/user-event.
- describe, it, expect импортируются из 'vitest' явно: глобальные функции выключены.
- Стили — CSS Modules: <Имя>.module.css рядом с компонентом; глобальные стили только в src/index.css.
- Без UI-библиотек и CSS-фреймворков.
- Тексты интерфейса — на русском.
- id, createdAt, updatedAt и position ставит только notesApi: в компонентах нет new Date() и crypto.randomUUID().

## Сайдбар и формы

- Режим сайдбара — одно значение SidebarMode из src/features/sidebar.ts (closed, view, create, edit; в view и edit — только noteId, не копия записки); переходы — только через sidebarTransition. Флаги isOpen/isEditing не заводить.
- Черновик формы хранится отдельно от режима; после сохранения просмотр берёт записку из свежего списка.
- Подтверждения (удаление, уход из формы с несохранёнными изменениями) — window.confirm, тексты из docs/spec.md.
- При закрытии сайдбара фокус возвращается на элемент, который его открыл; если его нет (записку удалили) — на «Новая записка».
- Ошибка у поля появляется после ухода с поля или после попытки сохранить, а не при каждом нажатии клавиши.

## Перетаскивание (docs/adr/0002)

- Только @dnd-kit/react, версия зафиксирована в package.json; импорты — из '@dnd-kit/react' и '@dnd-kit/react/sortable'.
- Пакеты @dnd-kit/core, @dnd-kit/sortable, @dnd-kit/utilities не использовать.
- Примеры кода сверять с официальной документацией нового API (dndkit.com/react) и типами в node_modules/@dnd-kit/react.
- Когда перестановка выключена, useSortable не вызывать вовсе, даже с disabled: без ручки dnd-kit делает «кнопкой» сам элемент (role, tabindex, aria-disabled) и потом эти атрибуты не снимает.
- Жест в jsdom не проверяется: соседей считает features/reorder, кэш при перестановке — useMoveNote; их и тестировать; мышь, касание и клавиатуру — руками в браузере.
