# SMM Publisher

Автоматизация публикаций из YAML-артефактов ai-models.

## Roadmap

- 000 — VK API PoC: ожидается ответ поддержки по доступам.
- 001 — Cloudflare Workers AI / FLUX.1 Schnell: REST PoC успешен, адаптер реализован; ожидается запуск CLI и тестов.
- 002 — контракт YAML (id из префикса имени файла; SCHEDULED после успешного планирования).
- 003 — интеграция Design Constructor.
- 004 — планировщик публикаций.
- 005 — интеграция и GitHub Actions.
- 006 — ошибки и идемпотентность.
- 007 — Telegram-уведомления.

## Запуск генерации

Node.js 22.18+ (нативное выполнение TypeScript), npm. Внешние зависимости отсутствуют.

PowerShell:

```powershell
$env:CLOUDFLARE_ACCOUNT_ID = "YOUR_ACCOUNT_ID"
$env:CLOUDFLARE_API_TOKEN = "YOUR_API_TOKEN"
npm test
npm run generate -- prompt.txt output/image.jpg
```

`prompt.txt` — UTF-8 файл с промптом. Выходной файл не перезаписывается. Токен не хранить в репозитории. Для CI использовать GitHub Actions Secrets.

Модель `@cf/black-forest-labs/flux-1-schnell`, steps=4. Бесплатная квота по результатам PoC достаточна; условия и лимиты провайдера могут изменяться. Автоматические повторы генерации не выполняются, чтобы не расходовать квоту повторно. Публикация в VK пока не реализована.
