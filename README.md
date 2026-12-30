# SMM Publisher

Автоматизация публикаций из YAML-артефактов ai-models.

## Roadmap

- 000 — VK API PoC: ожидается ответ поддержки по доступам.
- 001 — Cloudflare Workers AI / FLUX.1 Schnell: DONE: REST PoC, CLI и 7/7 тестов успешно проверены.
- 002 — контракт YAML: DONE, 17/17 тестов после 001–002.
- 003 — интеграция Design Constructor: первый визуальный тест успешен; остальные рубрики и FLUX ещё не проверены.
- 004 — планировщик публикаций: DONE, 33/33 тестов по результатам локального прогона.
- 005 — интеграция и GitHub Actions: 005.1 реализован, тесты ожидают прогона.
- 006 — ошибки и идемпотентность.
- 007 — Telegram-уведомления.

## Запуск генерации

Node.js 22.18+ (нативное выполнение TypeScript), npm. Для YAML используется библиотека yaml.

PowerShell:

```powershell
$env:CLOUDFLARE_ACCOUNT_ID = "YOUR_ACCOUNT_ID"
$env:CLOUDFLARE_API_TOKEN = "YOUR_API_TOKEN"
npm.cmd install
npm.cmd test
npm.cmd run generate -- prompt.txt output/image.jpg
```

`prompt.txt` — UTF-8 файл с промптом. Выходной файл не перезаписывается. Токен не хранить в репозитории. Для CI использовать GitHub Actions Secrets.

Модель `@cf/black-forest-labs/flux-1-schnell`, steps=4. Бесплатная квота по результатам PoC достаточна; условия и лимиты провайдера могут изменяться. Автоматические повторы генерации не выполняются, чтобы не расходовать квоту повторно. Публикация в VK пока не реализована.

## Контракт SMM (002)

Источник: `ai-models/agents/posts/posted/`. Перенос человеком в posted является разрешением на обработку. Из draft/ автоматически ничего не публикуется. Обрабатывается только статус DRAFT; остальные известные статусы пропускаются. Проверяются id (совпадает с префиксом имени), категория, title, content, image_prompt и наличие точного хештега категории в content. Отсутствие image_prompt допустимо для редакционного артефакта, но блокирует автоматическую генерацию. VK body = необязательный context_intro + content, без title и без добавления повторного хештега. markScheduled возвращает исходный YAML с заменой только значения status; вызывать исключительно после успешного планирования. Запись в ai-models будет реализована на этапе интеграции. Новые поля не вводятся.


## 003 — Cover rendering

Design Constructor revision: `a13db82997de12908618d04848c62ac7e61b97b5` (shared canvas, headless entry point). Start its local preview in a separate terminal:

```powershell
npm.cmd install
npm.cmd run build
npm.cmd run preview -- --host 127.0.0.1 --port 4173 --strictPort
```

In smm-publisher:

```powershell
npm.cmd install
npx.cmd playwright install chromium --only-shell
npm.cmd test
npm.cmd run cover -- "001_example.yaml" "background.jpg" "output/cover.jpg"
```

Use a real DRAFT artifact and JPEG background. Linux runner: `npx playwright install --with-deps chromium --only-shell`; install `fonts-noto-color-emoji` for emoji fallback if absent. The preview is temporary; CI orchestration belongs to 005. The renderer uses Noto Sans bundled with Design Constructor, centered cover fit and JPEG quality 95%. Brand settings are in config/brand.json; original ZIP and its background assets are not required. No AI API call is made by this command.

Acceptance pending: build both repositories, run tests, render all four categories and visually inspect Cyrillic, long titles and emoji. 


## 004 — Планировщик публикаций

`nextPublication(timestamps, now?, random?)` из `src/scheduler.ts` принимает Unix timestamps в секундах опубликованных и отложенных постов, возвращает будущий Unix timestamp в секундах. Сетевых вызовов нет. Интеграция получения истории VK — задача 005.

- Дата: два календарных дня после максимального timestamp, по Москве (UTC+03:00).
- Будни: 18:15–20:00; суббота и воскресенье: 12:00–18:00. Государственные праздники отдельно не учитываются.
- Случайная целая минута, обе границы включены.
- Если история пуста или целевая дата прошла, начинаем с сегодняшнего дня; если окно уже прошло, выбираем завтра. В частично прошедшем окне выбираем только будущие минуты.
- Выбранное время нужно сохранить и повторно использовать при retry (интеграция/идемпотентность 005–006).
- Playwright 1.66.1 зафиксирован после успешного локального рендеринга на Windows.

Проверка: `npm.cmd test`. Тесты планировщика не требуют браузера или VK.


## 005.1 — Ядро pipeline

PublicationPipeline принимает название проекта и стратегии PostRepository, ImageGenerator, CoverStrategy, PublicationScheduler, Publisher, Notifier через конструктор. YamlPostRepository читает только agents/posts/posted, проверяет весь батч до внешних вызовов, сортирует по ID и отклоняет дубликаты. Пустая очередь не вызывает внешние API. История дат загружается один раз, после каждого успешного сохранения статуса пополняется. Scheduler можно подключить как {next: dates => nextPublication(dates)}. CoverRenderer принимает необязательный путь к файлу бренда.

После подтверждения Publisher сохраняется только статус SCHEDULED, с проверкой исходного содержимого и заменой через временный файл. Это не распределённая блокировка. При сбое публикации или сохранения статуса требуется сверка с площадкой перед повторным запуском. Автоматический retry пока не реализован; реальную автоматическую публикацию не включать до 006.

PipelineError содержит исходную причину и FailureNotice: проект, этап, пост (если известен), причина, число завершённых и оставшихся постов, дата и внешний ID при наличии, необходимость сверки. Ошибка Notifier не маскирует исходную ошибку. Адаптеры обязаны исключать секреты из сообщений ошибок. Telegram и инфраструктурные уведомления — 007. CLI, конфигурация проекта и dry-run — последующие этапы 005; существующие правила категории и расписания пока остаются специфичными для первого проекта.

Проверка: npm.cmd test. Новые тесты используют fake-стратегии и временные локальные файлы, без сетевых запросов.
