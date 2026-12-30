# SMM Publisher

Автоматизация публикаций из YAML-артефактов ai-models.

## Roadmap

- 000 — VK API PoC: ожидается ответ поддержки по доступам.
- 001 — Cloudflare Workers AI / FLUX.1 Schnell: DONE: REST PoC, CLI и 7/7 тестов успешно проверены.
- 002 — контракт YAML: DONE, 17/17 тестов после 001–002.
- 003 — интеграция Design Constructor: первый визуальный тест успешен; остальные рубрики и FLUX ещё не проверены.
- 004 — планировщик публикаций: DONE, 33/33 тестов по результатам локального прогона.
- 005 — интеграция и GitHub Actions: 005.1 DONE (54 теста); 005.2 DONE (локальный dry-run подтверждён); 005.3 workflows, облачная проверка ожидается.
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

Источник: `ai-models/agents/posts/posted/`. Перенос человеком в posted является разрешением на обработку. Из draft/ автоматически ничего не публикуется. Обрабатывается только статус DRAFT; остальные известные статусы пропускаются. Проверяются id (совпадает с префиксом имени), категория, title, content, image_prompt и наличие точного хештега категории в content. Отсутствие image_prompt допустимо для редакционного артефакта, но блокирует автоматическую генерацию. VK body = необязательный context_intro + content, без title и без добавления повторного хештега. markScheduled возвращает исходный YAML с заменой только значения status; вызывать исключительно после успешного планирования. Локальная запись реализована в YamlPostRepository; Git-коммит статуса будет подключён на этапе интеграции. Новые поля не вводятся.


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

Use a real DRAFT artifact and JPEG background. Linux runner: `npx playwright install --with-deps chromium --only-shell`; install `fonts-noto-color-emoji` for emoji fallback if absent. The preview is temporary; CI orchestration belongs to 005. The renderer uses Noto Sans bundled with Design Constructor, centered cover fit and JPEG quality 95%. Brand settings are in `config/code-and-wallet/brand.json`; the original ZIP is not required. The standalone cover command takes an explicit JPEG background. No AI API call is made by this command.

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

PublicationPipeline принимает название проекта и стратегии PostRepository, CoverPreparation, PublicationScheduler, Publisher, Notifier через конструктор. CoverService реализует CoverPreparation и использует ImageGenerator, CoverStrategy и BackgroundProvider. YamlPostRepository читает только agents/posts/posted, проверяет весь батч до внешних вызовов, сортирует по ID и отклоняет дубликаты. Пустая очередь не вызывает внешние API. История дат загружается один раз, после каждого успешного сохранения статуса пополняется. Scheduler можно подключить как {next: dates => nextPublication(dates)}. CoverRenderer принимает необязательный путь к файлу бренда.

После подтверждения Publisher сохраняется только статус SCHEDULED, с проверкой исходного содержимого и заменой через временный файл. Это не распределённая блокировка. При сбое публикации или сохранения статуса требуется сверка с площадкой перед повторным запуском. Автоматический retry пока не реализован; реальную автоматическую публикацию не включать до 006.

PipelineError содержит исходную причину и FailureNotice: проект, этап, пост (если известен), причина, число завершённых и оставшихся постов, дата и внешний ID при наличии, необходимость сверки. Ошибка Notifier не маскирует исходную ошибку. Адаптеры обязаны исключать секреты из сообщений ошибок. Telegram и инфраструктурные уведомления — 007. CLI, загрузка конфигурации проекта и dry-run — последующие этапы 005; существующие правила категории и расписания пока остаются специфичными для первого проекта.

Проверка: npm.cmd test. Новые тесты используют fake-стратегии и временные локальные файлы, без сетевых запросов.


### Конфигурация проектов и режимы обложек

```text
config/
  code-and-wallet/
    project.json
    brand.json
    backgrounds/
      ai.jpg
      tech.jpg
      wimme.jpg
      finance.jpg
```

project.json содержит имя проекта, coverMode, путь к brand.json и маппинг категорий на JPEG-фоны относительно директории проекта. brand.json содержит настройки Design Constructor. BackgroundProvider получает базовый фон, CoverRenderer рендерит переданное изображение; ZIP и IndexedDB для автоматизации не нужны.

| coverMode | Поведение |
| --- | --- |
| auto | ИИ-фон; при ошибке генерации — базовый фон и предупреждение |
| static | Только базовый фон, без вызова ИИ |
| compare | ИИ-обложка и базовая обложка в одной отложенной публикации, в указанном порядке; при ошибке генерации — только базовая и предупреждение |

В compare человек может удалить лишнюю обложку в VK до публикации. Publisher принимает covers: Buffer[]. При успешном fallback батч продолжается; при ошибке загрузки базового фона или рендеринга — fail-fast. Notifier.warning сообщает о fallback; ошибка доставки предупреждения не останавливает батч. Реальный VK Publisher и Telegram Notifier ещё не подключены.

Режимы реализованы в CoverService; автоматическое чтение project.json и сборка зависимостей реализованы в 005.2. Пока image_prompt остаётся обязательным для YAML DRAFT. Текущая конфигурация code-and-wallet использует compare. 54 теста этапа 005.1 прошли.


## 005.2 — Локальный dry-run

Запустите локальный preview Design Constructor по инструкции 003. В smm-publisher задайте Cloudflare credentials как в 001 (для static не нужны).

```powershell
npm.cmd test
npm.cmd run publish -- --project code-and-wallet --dry-run --limit 1
```

Только posted + DRAFT. --post-id 009 выбирает конкретный пост из этой очереди, --cover-mode static|auto|compare переопределяет конфигурацию, --limit ограничивает число постов. --ai-models-root задаёт путь к репозиторию (по умолчанию соседний ai-models). --history принимает путь к JSON-массиву Unix timestamps в секундах; без него история пустая. --output задаёт корневую директорию результатов (по умолчанию output). Реальная публикация запрещена: --dry-run обязателен.

Результаты: output/code-and-wallet/009/{cover-ai.jpg,cover-static.jpg,message.txt,publication.json}, набор обложек зависит от режима и fallback. Метаданные содержат Unix timestamp, UTC ISO дату, режим, fallback и предупреждение при наличии. Повторный dry-run заменяет весь комплект поста после успешной подготовки во временной директории. При ошибке подготовки предыдущий комплект сохраняется; при ошибке установки выполняется восстановление из резервной директории. Параллельная замена одного ID блокируется локальной lock-директорией; после аварийного завершения процесса может потребоваться ручная очистка lock и восстановление backup. Ошибки dry-run не требуют сверки с VK. YAML не изменяется. Предупреждения и ошибки выводятся в консоль. При ошибке генерации (включая отсутствие credentials) применяется fallback.

Конфигурация проверяется до запуска pipeline, включая все базовые JPEG. Расписание параметризовано, пока поддерживается только Europe/Moscow (UTC+3); другие зоны отклоняются. Маппинг названий рубрик для рендерера вынесен в конфиг, правила YAML/хештегов остаются прежними. VK и Telegram не вызываются. Тесты dry-run используют fake renderer/generator; отдельный локальный прогон с реальным Design Constructor необходим для приёмки.

## 005.3 — GitHub Actions

Основной workflow: Actions → SMM dry-run → Run workflow (main). Ubuntu runner проверяет тесты, собирает закреплённую ревизию Design Constructor, запускает локальный preview и обрабатывает posted + DRAFT. Результаты доступны в Artifacts 7 дней. YAML и VK не изменяются.

Repository secrets: CLOUDFLARE_ACCOUNT_ID, CLOUDFLARE_API_TOKEN; SMM_CONTENT_TOKEN нужен для checkout приватных внешних репозиториев (fine-grained PAT, Contents: Read для ai-models и design-constructor). Для публичных репозиториев можно обойтись без него. Без Cloudflare credentials применяется fallback. В ai-models для dispatch требуется отдельный SMM_DISPATCH_TOKEN с Actions: Write только на smm-publisher. Автоматический триггер сравнивает before/after push и реагирует только на добавление YAML в posted. Ручной запуск остаётся доступен.

Параллельные запуски сериализуются через concurrency; GitHub может заменить ожидающий запуск более новым, поэтому каждый запуск сканирует всю очередь. Пока нет lock-файла npm у publisher, используется npm install. Облачная приёмка необходима.
