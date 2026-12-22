# Фронтенд

## Команды (из frontend/)

- npm run dev — dev-сервер на http://localhost:5173 (порт фиксирован)
- npm run lint · npm run typecheck · npm run test -- --run
- npm run build — сборка в dist/
- npm run gen:api — типы src/api/schema.d.ts из ../docs/openapi.json; npm run check:api — проверка, что они свежие
- Бэк для разработки: docker compose up -d --build из корня — бэк на :8000 (см. backend/AGENTS.md); /api проксирует Vite. Войти можно demo@example.com с паролем из DEMO_PASSWORD или зарегистрироваться

## Структура

- src/main.tsx — точка входа (BrowserRouter, QueryClientProvider); src/App.tsx — корневой компонент: маршруты /login, /register, / (защищённый — RequireAuth) и шапка
- src/components/<Имя>/ — компоненты: <Имя>.tsx, <Имя>.test.tsx, index.ts, <Имя>.module.css при своих стилях; данные только через props
- src/pages/<Имя>/ — страницы: загружают данные через src/api/ и держат состояние (BoardPage, LoginPage, RegisterPage)
- src/api/ — единственное место доступа к данным: client.ts (apiFetch — единственный вызов fetch, пути относительные /api/...), session.ts (токен и отметка «сессия истекла»), notesApi.ts и authApi.ts (ресурсы и их ошибки), queries.ts (хуки TanStack Query), schema.d.ts (сгенерирован, руками не править); компоненты не делают запросы
- src/features/ — чистые функции с тестами рядом (formatDate, noteDraft, credentials, returnPath, sidebar, reorder); лимиты полей — только из limits.ts; логику не класть в компоненты
- src/test/ — setup.ts (jest-dom, очистка, возврат fetch, очистка localStorage и sessionStorage), makeNote(), installFakeApi() — поддельный API в памяти (с опцией users — вход и записки у каждого свои), renderWithQueryClient()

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
- Типы данных API — только из src/api/schema.d.ts (псевдонимы в notesApi.ts); ручных интерфейсов записки не заводить.
- Данные сервера — только через хуки из src/api/queries.ts; ответ сервера не копировать в useState. После мутации инвалидируются ключи notes и tags.
- 422 от сервера показывается у полей формы (NoteValidationError, CredentialsValidationError → fieldErrors), остальные ошибки — общим сообщением.
- openapi-typescript объявляет peer typescript ^5; в package.json стоит overrides на typescript проекта. При обновлении пакета проверь, что npm run gen:api и typecheck проходят.
- id, createdAt, updatedAt и position ставит только notesApi: в компонентах нет new Date() и crypto.randomUUID().

## Вход и сессия (docs/adr/0004)

- fetch вызывается только в apiFetch (src/api/client.ts): токен в заголовке, сбой сети, 401 — там и только там. Новые запросы — тоже через неё, без своего fetch.
- Токен читают и меняют только функции src/api/session.ts; компоненты получают его хуками useToken и useSessionExpired, а не из localStorage.
- 401 на запрос с текущим токеном заканчивает сессию с отметкой «истекла»; 401 на запрос со старым токеном сессию не трогает. Вход и регистрация идут с auth: false: их 401 — неверные данные.
- Кэш запросов принадлежит одному пользователю: при любой смене токена (вход, выход, 401, соседняя вкладка) он очищается целиком (useClearCacheOnSessionChange). Ключи с id пользователя не заводить.
- Вход — форма application/x-www-form-urlencoded (username, password), не JSON; регистрация — JSON и сразу вход.
- На /login уводит только RequireAuth; страницы сами токен не проверяют. Это удобство: записки защищает бэк.
- Сообщение о неверном входе одно на любой случай — «Неверный email или пароль»; какое поле не подошло, не говорим.
- Сценарий «вошла Алиса, вышла, вошёл Боб — от Алисы ни кадра» держит тест App.test.tsx; при правках сессии и кэша он должен оставаться зелёным.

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
