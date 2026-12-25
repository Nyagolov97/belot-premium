# BELOT PREMIUM — тестова среда

## Изисквания

- Node.js (версия 20 или съвместима по-нова версия).
- npm.
- Playwright Chromium за браузърните тестове.

## Локално стартиране

От основната папка на проекта изпълнете:

```bash
npm install
python -m http.server 8000
```

Отворете http://localhost:8000. Не отваряйте `index.html` директно чрез `file://`, защото ES modules и Service Worker изискват HTTP(S) контекст.

## Тестове на правилата

```bash
npm run test:rules
```

Тази команда изпълнява:
- тестове за основните правила и точкуването;
- тестове за наддаването, контрата и реконtra;
- тестове за игровото състояние;
- AI self-play тест;
- тестове за настройките.

## Браузърни тестове

Инсталирайте браузъра за Playwright:

```bash
npx playwright install chromium
```

Стартирайте браузърните тестове:

```bash
npm run test:e2e
```

Пълна проверка:

```bash
npm test
```

## GitHub Actions

Workflow файлът е `.github/workflows/verify.yml`. Той изпълнява последователно:
1. инсталиране на npm зависимостите;
2. инсталиране на Playwright Chromium;
3. `npm run test:rules`;
4. `npm run test:e2e`;
5. качване на Playwright отчетите като artifact, включително при неуспешен тест.

Статусът на конкретна проверка се вижда в GitHub → Actions → Verify Belot Premium. Успешните unit тестове не означават автоматично, че браузърните тестове също са преминали.
