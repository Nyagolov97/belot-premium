BELOT PREMIUM — CSS корекция на прозореца с резултатите

Активният файл е score-overlay-fix.css.

Той се зарежда от index.html след css/main.css:

<link rel="stylesheet" href="css/main.css?v=75">
<link rel="stylesheet" href="css/score-overlay-fix.css?v=75">

Причина за корекцията:
В основния CSS има по-старо позициониране на .deal-result-overlay. Част от старите стойности (например transform, width и max-height) могат да останат активни при по-късното правило за overlay на цялата площ.

score-overlay-fix.css нулира конфликтните стойности и задава контейнера да покрива игровото поле, като центрира самия резултатен панел.

Важно:
- Не копирай съдържанието на този файл ръчно в main.css.
- Не премахвай stylesheet link-а от index.html.
- При промяна на CSS версията обнови и query параметрите в index.html и Service Worker asset списъка.
- Корекцията засяга само визуалното позициониране, не правилата или точкуването на играта.
