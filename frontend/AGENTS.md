# Фронтенд

## Команды (из frontend/)

- npm run dev — dev-сервер на http://localhost:5173 (порт фиксирован)
- npm run lint · npm run typecheck · npm run test -- --run
- npm run build — сборка в dist/

## Структура

- src/main.tsx — точка входа; src/App.tsx — корневой компонент
- src/components/<Имя>/ — компоненты: <Имя>.tsx, <Имя>.test.tsx, index.ts, <Имя>.module.css при своих стилях; данные только через props
- src/pages/<Имя>/ — страницы: загружают данные через src/api/ и держат состояние
- src/api/ — единственное место доступа к данным (notesApi, notes.json, types.ts); компоненты не делают запросы и не импортируют JSON
- src/features/ — чистые функции с тестами рядом (filter, formatDate); логику не класть в компоненты
- src/test/ — setup.ts (jest-dom, очистка) и makeNote() для тестовых записок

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

## Перетаскивание (docs/adr/0002)

- Только @dnd-kit/react, версия зафиксирована в package.json; импорты — из '@dnd-kit/react' и '@dnd-kit/react/sortable'.
- Пакеты @dnd-kit/core, @dnd-kit/sortable, @dnd-kit/utilities не использовать.
- Примеры кода сверять с официальной документацией нового API (dndkit.com/react) и типами в node_modules/@dnd-kit/react.
