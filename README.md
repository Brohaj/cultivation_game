# Путь Культиватора

![Tests](https://github.com/Brohaj/cultivation_game/actions/workflows/test.yml/badge.svg)

Браузерная idle-игра в мире сянься: накапливайте ци, совершайте прорывы, вступайте в секты, отправляйтесь в походы и начинайте новые жизни с накопленной кармой.

![Главный экран игры на 1280 × 720](docs/screenshots/current-ui-integration-1280.png)

**[Играть в браузере](https://brohaj.github.io/cultivation_game/)**

## Как сделано и проверено

- Разработано с Claude Code и Codex: я формулирую требования и проверяю результат, агенты помогают с реализацией; правила для них — в [CLAUDE.md](CLAUDE.md).
- Игра работает на обычных HTML, CSS и JavaScript без сборки; входная страница — `index.html`.
- После ошибки, когда перерисовка UI съедала первый клик, в `CLAUDE.md` закреплено правило использовать `deferUIRender()` и дождаться завершения нажатия.
- `npm test` проверяет логику и сохранения, `npm run test:browser` — действия и перезагрузку в Chromium; оба запускаются в CI.
- `npm run balance:simulate` моделирует четыре жизни. В CI `npm run balance:check` проверяет [пороги](docs/balance_thresholds.json) на пяти таких сериях. Локально `npm run balance:farming` сравнивает [маршруты добычи](docs/sect_farming.md), а `npm run balance:routes` проверяет [передачу трофеев между жизнями](docs/sect_routes.md).
- Вручную на текущем коде проверены экран духовного корня, начало первой жизни и обучающее окно; главный экран просмотрен на 1280 × 720. Долгое прохождение всех сект и бессмертного этапа этим не подтверждается.

Для локального запуска скачайте проект и откройте `index.html` в браузере. Прогресс хранится в браузере; экспорт и импорт доступны в настройках. Для тестов выполните `npm ci`, затем `npm test`. Браузерным тестам нужен Chromium Playwright (`npx playwright install chromium`).

История изменений — в [CHANGELOG.md](CHANGELOG.md), актуальные механики — в [docs/prototype_report.md](docs/prototype_report.md).
