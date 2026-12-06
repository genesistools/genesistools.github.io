// Скопировано из GenesisTools/uilang.js и ui_en.json при сборке сайта; не править здесь.
(function () {
  let l = null
  try { l = localStorage.getItem('gt.lang') } catch (e) { }
  if (l !== 'ru' && l !== 'en') l = (navigator.language || 'ru').toLowerCase().startsWith('ru') ? 'ru' : 'en'
  window.GT_UI_LANG = l
  window.addEventListener('storage', e => { if (e.key === 'gt.lang' && window.gtSetUiLang) window.gtSetUiLang(e.newValue) })
})();
window.GT_UI_EN = {
 "_": "Английские надписи интерфейса страниц программы (uilang.js): русская надпись -> английская. {} — переменная часть. Содержимое (тексты, имена) не переводится.",

 "Отмена": "Cancel",
 "Сохранить": "Save",
 "Создать": "Create",
 "Закрыть": "Close",
 "Закрыть (Esc)": "Close (Esc)",
 "Удалить": "Delete",
 "Убрать": "Remove",
 "Выбрать…": "Choose…",
 "Открыть": "Open",
 "Остановить": "Stop",
 "Точно удалить?": "Delete for sure?",
 "Название": "Title",
 "Изображение": "Image",
 "Описание": "Description",
 "Смысл": "Meaning",
 "Имя": "Name",
 "Оригинал": "Original",
 "Перевод": "Translation",
 "Варианты": "Variants",
 "Нет описания": "No description",
 "Нет описания — нажмите, чтобы добавить": "No description — click to add",
 "нажмите, чтобы править": "click to edit",
 "Enter — сохранить, Shift+Enter — новая строка": "Enter — save, Shift+Enter — new line",
 "Ж": "B",
 "К": "I",
 "Жирный (Ctrl+B)": "Bold (Ctrl+B)",
 "Курсив (Ctrl+I)": "Italic (Ctrl+I)",
 "Список (Ctrl+Shift+L)": "List (Ctrl+Shift+L)",

 "Все": "All",
 "Темы": "Themes",
 "Тема": "Theme",
 "Мозг": "Brain",
 "История": "Story",
 "история": "story",
 "карточка": "card",
 "блок": "block",
 "Новая тема": "New theme",
 "не задано": "not set",
 "topic: не задано": "topic: not set",
 "(без названия)": "(untitled)",
 "Родил": "Fathered",
 "Родил (весь блок)": "Fathered (whole block)",
 "Супруги": "Spouses",
 "Родил и супруги": "Fathered and spouses",
 "Переходит в": "Becomes",
 "Граф ИИ": "AI graph",
 "Граф ИИ · только просмотр": "AI graph · view only",
 "Граф ИИ · {} · граф человека + наработки ИИ, глав на карте: {} · только просмотр": "AI graph · {} · human graph + AI work, chapters on the map: {} · view only",
 "Мой граф": "My graph",
 "Показать всё (Esc)": "Show all (Esc)",
 "✕ Показать всё": "✕ Show all",
 "Связи: {} · предков и потомков нет": "Links: {} · no ancestors or descendants",
 "Связи: {} · предков и потомков: {}": "Links: {} · ancestors and descendants: {}",
 "Начните вводить название": "Start typing a title",
 "Название карточки…": "Card title…",
 "Название объекта…": "Object title…",
 "Ничего не найдено": "Nothing found",
 "Нет объектов темы «Мозг»": "No objects of the «Brain» theme",
 "Нечего отменять": "Nothing to undo",
 "Подпись не найдена: она удалена или изменена": "Label not found: it was deleted or changed",
 "Показать или скрыть смысл имён в тексте": "Show or hide the meaning of names in the text",
 "Запрос к ИИ о значении имени — в буфер обмена": "AI query about the name meaning — to the clipboard",
 "Запросить описание у ИИ": "Ask AI for a description",
 "запрос…": "request…",
 "получаю ответ…": "receiving the answer…",
 "Разбор имени": "Name breakdown",
 "Подкрепить": "Reinforce",
 "Нет сохранённых гипотез": "No saved hypotheses",
 "гипотеза": "hypothesis",
 "Смысл имени": "Name meaning",
 "Текст подписи": "Label text",
 "Заголовок группы": "Group title",
 "Название блока": "Block title",
 "Название space": "Space title",
 "Прозрачность фона": "Background opacity",
 "прозрачная": "transparent",
 "непрозрачная": "opaque",
 "Отображать в избранном": "Show in favorites",
 "Позиция в избранном": "Position in favorites",
 "Ярлык": "Shortcut",
 "Ярлык: {}": "Shortcut: {}",
 "Топик, в котором появится ярлык": "Topic where the shortcut will appear",
 "⤷ ярлык": "⤷ shortcut",
 "⤷ оригинал удалён": "⤷ original deleted",
 "Связь": "Link",
 "Связи": "Links",
 "Связи между ними": "Links between them",
 "Карточка": "Card",
 "Карточки": "Cards",
 "Вид": "View",
 "Группа и мозг": "Group and brain",
 "Связать с мозгом": "Link to brain",
 "Отвязать от мозга": "Unlink from brain",
 "Скопировать ширину": "Copy width",
 "Скопировать высоту": "Copy height",
 "Выровнять по верху": "Align top",
 "Выровнять по центру": "Align center",
 "Выровнять по левому краю": "Align left",
 "Выровнять по центру вертикали": "Align vertical center",
 "→ Перейти по связи": "→ Follow the link",
 "→ Открыть пространство темы": "→ Open the theme space",
 "↪︎ Перейти к оригиналу": "↪︎ Go to the original",
 "⊘ Правка — в оригинале": "⊘ Edit in the original",
 "⊘ Текст — во вкладке Мозг (двойной клик)": "⊘ Text — in the Brain tab (double click)",
 "⇄ Показать связи": "⇄ Show links",
 "⊛ Связать с мозгом": "⊛ Link to brain",
 "▦ Объединить в группу": "▦ Group together",
 "✂︎ Исключить из группы": "✂︎ Remove from group",
 "✎ Дать имя блоку": "✎ Name the block",
 "✎ Название блока…": "✎ Block title…",
 "✎ Название группы…": "✎ Group title…",
 "✎ Название…": "✎ Title…",
 "✎ Описание…": "✎ Description…",
 "✎ Смысл…": "✎ Meaning…",
 "✎ Текст…": "✎ Text…",
 "+ Крупнее": "+ Larger",
 "− Мельче": "− Smaller",
 "Шрифт {}": "Font {}",
 "✓ Шрифт {}": "✓ Font {}",
 "▭ Задать рамку темы": "▭ Set the theme frame",
 "▭ Показать рамку темы": "▭ Show the theme frame",
 "✕ Убрать рамку темы": "✕ Remove the theme frame",
 "☆ Сделать подтемой (GTools)": "☆ Make a subtheme (GTools)",
 "▣ Фон из файла…": "▣ Background from file…",
 "⎘ Фон из буфера обмена": "⎘ Background from clipboard",
 "◐ Прозрачность фона…": "◐ Background opacity…",
 "✕ Убрать фон": "✕ Remove background",
 "↑ Поднять": "↑ Bring forward",
 "↓ Опустить": "↓ Send backward",
 "↑ Поднять на слой ({})": "↑ Raise a layer ({})",
 "↓ Опустить на слой ({})": "↓ Lower a layer ({})",
 "↩︎ Вернуть к исходному размеру": "↩︎ Restore the original size",
 "Фон истории": "Story background",
 "ⓘ Тема…": "ⓘ Theme…",
 "▣ Картинка…": "▣ Image…",
 "Картинка…": "Image…",
 "⧉ Дублировать": "⧉ Duplicate",
 "Создать дубль": "Create a duplicate",
 "⤷ Создать ярлык…": "⤷ Create shortcut…",
 "✕ Убрать заголовок": "✕ Remove title",
 "✕ Убрать картинку": "✕ Remove image",
 "✕ Удалить space": "✕ Delete space",
 "✕ Удалить карточку": "✕ Delete card",
 "✕ Удалить подпись": "✕ Delete label",
 "✕ Удалить тему": "✕ Delete theme",
 "✕ Удалить ярлык": "✕ Delete shortcut",
 "✕ Удалить: {}": "✕ Delete: {}",

 "Картинки": "Images",
 "Картинки · {}": "Images · {}",
 "Подписи": "Labels",
 "Показать подписи меток на картинке": "Show marker labels on the image",
 "Инверсия": "Invert",
 "Инвертировать цвет подписей": "Invert the label color",
 "Вписать": "Fit",
 "Вписать картинку в свободное поле": "Fit the image into the free area",
 "Поиск картинки": "Find an image",
 "Свернуть список": "Collapse the list",
 "⭐ Сделать подтемой": "⭐ Make a subtheme",
 "✓ Подтема": "✓ Subtheme",
 "Сделать текущую картинку подтемой — карточкой на графе тем GTools": "Make the current image a subtheme — a card on the GTools theme graph",
 "Картинка уже подтема: её карточка — на главной странице (нажатие откроет её)": "The image is already a subtheme: its card is on the main page (click to open it)",
 "Новый объект": "New object",
 "Объект": "Object",
 "Удалить объект": "Delete object",
 "⚓ Якорь": "⚓ Anchor",
 "Сделать объект якорем графа (картинка — вырезка)": "Make the object a graph anchor (the image is a crop)",
 "Убрать якорь": "Remove anchor",
 "Убрать якорь графа": "Remove the graph anchor",
 "Сохранить (Ctrl+S)": "Save (Ctrl+S)",

 "Вставить (Ctrl+V)": "Paste (Ctrl+V)",
 "Файл…": "File…",
 "Заполнить": "Fill",
 "Вся картинка в рамке": "The whole image in the frame",
 "Рамка заполнена картинкой": "The frame is filled with the image",
 "Удалить картинку": "Delete image",
 "Удалить сохранённую картинку": "Delete the saved image",
 "Закрыть без изменений (Esc)": "Close without changes (Esc)",
 "Сохранить то, что в рамке (Enter)": "Save what is in the frame (Enter)",
 "Картинка или файл из буфера обмена": "Image or file from the clipboard",
 "Нет картинки": "No image",
 "Вставьте из буфера — Ctrl+V,": "Paste from the clipboard — Ctrl+V,",
 "откройте файл или перетащите его в окно": "open a file or drag it into the window",
 "Не удалось прочитать картинку": "Could not read the image",
 "Нужен файл картинки": "An image file is needed",
 "Горизонтальная": "Horizontal",
 "Вертикальная": "Vertical",
 "рамка {}": "frame {}",
 "Рамка {}": "Frame {}",

 "Вкладки, которые не поместились в ряд": "Tabs that did not fit in the row",
 "Закрыть временную вкладку": "Close the temporary tab",
 "Закрепить вкладку в ряду": "Pin the tab in the row",

 "В историю": "To story",
 "Создать на графе карточку истории с выделенным текстом": "Create a story card on the graph with the selected text",
 "✓ Карточка создана": "✓ Card created",

 "Оглавление": "Contents",

 "Публикация в веб": "Web publishing",
 "1. Черновая сборка": "1. Draft build",
 "2. Единицы публикации": "2. Publication units",
 "3. Сайт": "3. Site",
 "4. Сервер программы": "4. Program server",
 "Обновить из данных программы": "Update from program data",
 "Обновить список": "Refresh the list",
 "Обновить данные": "Update data",
 "Опубликовать выбранные": "Publish selected",
 "Снять с публикации": "Unpublish",
 "Снять с публикации:": "Unpublish:",
 "Опубликовать:": "Publish:",
 "Собрать и открыть": "Build and open",
 "Посмотреть у себя": "View locally",
 "Уже собранный сайт — без пересборки": "Already built site — without rebuilding",
 "Открыть сайт": "Open the site",
 "Выложить": "Deploy",
 "Выложить на сайт": "Deploy to the site",
 "Выложить для программы": "Deploy for the program",
 "Выложить опубликованное на сайт genesistools.org?": "Deploy the published data to genesistools.org?",
 "Выложить опубликованное для программы на сервер?": "Deploy the published data for the program to the server?",
 "Войти": "Sign in",
 "Журнал": "Log",
 "Единица": "Unit",
 "Что входит": "Contents",
 "Объём": "Size",
 "Опубликовано": "Published",
 "Тексты по топикам": "Texts by topic",
 "Примитивы": "Primitives",
 "Топики графа": "Graph topics",
 "Другие вкладки": "Other tabs",
 "Данные с сервера": "Data from the server",
 "Исходники для программы": "Sources for the program",
 "Примечание к публикации (что готово)": "Publication note (what is ready)",
 "Сайт из опубликованного — в браузере на этом компьютере.": "The site from the published data — in a browser on this computer.",
 "не опубликовано": "not published",
 "черновая сборка": "draft build",
 "на сервере": "on the server",
 "у вас": "on your side",
 "пароль": "password",
 "пароль сервера": "server password",
 "версия": "version",
 "загрузка…": "loading…",
 "Без": "Without",
 "· без изменений": "· no changes",
 "· есть изменения": "· has changes",
 "на сервере ещё ничего нет": "nothing on the server yet",
 "у вас данных с сервера ещё нет": "you have no data from the server yet",
 "нет черновой сборки — обновите её из данных программы": "no draft build — update it from the program data",
 "мастер-копия автора — с сервера не обновляется": "the author's master copy — not updated from the server",
 "нужны e-mail и пароль": "e-mail and password are required",
 "эти вкладки на сайте не откроются.": "these tabs will not open on the site.",
 "КБ": "KB",
 "МБ": "MB",

 "▶ Играть": "▶ Play",
 "⏸ Пауза": "⏸ Pause",
 "⏮ В начало": "⏮ To the start",
 "⏭ К окну со значимой мелодией": "⏭ To a window with a significant melody",
 "Звучание Торы": "Sound of the Torah",
 "Исполнение": "Performance",
 "Инструмент": "Instrument",
 "Скорость": "Speed",
 "Громкость": "Volume",
 "Контекст": "Context",
 "Позиция": "Position",
 "Порог": "Threshold",
 "Частоты": "Frequencies",
 "Числа": "Numbers",
 "Одна буква": "One letter",
 "Пара букв": "Letter pair",
 "Пара: прямая": "Pair: direct",
 "Пара: обратная": "Pair: reverse",
 "Буквы — частоты": "Letters — frequencies",
 "Буквы — амплитуды": "Letters — amplitudes",
 "Амплитудные уровни": "Amplitude levels",
 "Голоса регистров": "Register voices",
 "Периодические мелодии": "Periodic melodies",
 "Наложение мелодий": "Melody overlay",
 "Исходная строка": "Source line",
 "Разделить": "Split",
 "Разложить": "Decompose",
 "Считаю…": "Computing…",
 "Готово за": "Done in",
 "В начало Торы": "To the start of the Torah",
 "Все голоса": "All voices",
 "Играть только этот голос": "Play only this voice",
 "играть": "play",
 "играть только значимые мелодии": "play only significant melodies",
 "разнести мелодии по октавам (для различимости; остаток — в своём регистре)": "spread melodies over octaves (for distinctness; the remainder stays in its register)",
 "всё, что не вошло в мелодии": "everything not included in the melodies",
 "Голос": "Voice",
 "Голосов": "Voices",
 "Мелодий": "Melodies",
 "Нот": "Notes",
 "Регистр": "Register",
 "Бас": "Bass",
 "Флейта": "Flute",
 "Кларнет": "Clarinet",
 "Колокольчик": "Bell",
 "Маримба": "Marimba",
 "Орган": "Organ",
 "Струнные": "Strings",
 "Щипковый": "Plucked",
 "Бытие": "Genesis",
 "Исход": "Exodus",
 "Левит": "Leviticus",
 "Числа ": "Numbers ",
 "Второзаконие": "Deuteronomy",
 "Гц": "Hz",
 "мин": "min",
 "ч": "h",
 "с": "s",
 "букв/с": "letters/s",
 "Ритм: расстояние между нотами": "Rhythm: distance between notes",
 "Скачок (перемешанный)": "Jump (shuffled)",
 "Период ритма (перемешанный)": "Rhythm period (shuffled)",
 "Сила, z (перемеш.)": "Strength, z (shuffled)",
 "Объясняет разброса": "Explains of the spread",
 "Значима в окнах": "Significant in windows",
 "Число — одна буква (0…21)": "Number — one letter (0…21)",
 "Число — пара букв: a·22 + b (0…483)": "Number — letter pair: a·22 + b (0…483)",
 "Число — пара букв: b·22 + a (0…483)": "Number — letter pair: b·22 + a (0…483)",
 "Перейти к началу следующего окна, где первая мелодия значима": "Go to the start of the next window where the first melody is significant",
 "⚙ Анализ": "⚙ Analysis",
 "Анализ сюжета": "Plot analysis",
 "Запрос": "Request",
 "Сюжета нет: на вкладке графа нажмите ПКМ на подложке и выберите «⚙ Анализ».": "No plot yet: on the graph tab right-click a space and choose «⚙ Analysis».",
 "Уточнение для этой подложки": "Refinement for this space",
 "Например: роль отдельного персонажа или значение факта": "For example: the role of a character or the meaning of a fact",
 "Системный промт раздела": "Section system prompt",
 "свой": "custom",
 "Вернуть по умолчанию": "Restore default",
 "Копировать запрос": "Copy request",
 "Спросить ИИ": "Ask AI",
 "Собранный запрос": "Assembled request",
 "Ответ ИИ": "AI answer",
 "символов": "characters",
 "ИИ отвечает…": "AI is answering…",
 "Ответа пока нет": "No answer yet",
 "ИИ не настроен": "AI is not configured",
 " — подключение настраивается на вкладке «Система»": " — the connection is set up on the «System» tab",
 " — запрос можно скопировать во внешний ИИ": " — the request can be copied to an external AI",
 "подложка без названия": "untitled space",
 "тема": "theme",
 "персонажей": "characters",
 "историй": "stories",
 "связей": "links",
 "Запрос скопирован в буфер обмена": "Request copied to the clipboard",
 "Ответ получен": "Answer received",
 "через": "via",
 "(активное)": "(active)",
 "Подключение ИИ для запроса (подключения настраиваются на вкладке «Система»)": "AI connection for the request (connections are set up on the «System» tab)",
 "Модель для запроса": "Model for the request",
 "загрузка моделей…": "loading models…",
 "нет подключённого ИИ": "no connected AI",
 "Отменить правки": "Discard edits",
 "не сохранено — запрос собирается по сохранённому промту": "not saved — the request uses the saved prompt",
 "сохранено": "saved",
 "Просить предложения для графа": "Ask for graph proposals",
 "В конце ответа ИИ даёт блок предложений, который переносится на граф": "At the end of the answer the AI gives a proposals block that is applied to the graph",
 "Предложения": "Proposals",
 "Вставить ответ из буфера": "Paste answer from clipboard",
 "Ответ внешнего ИИ — из буфера обмена": "An external AI answer — from the clipboard",
 "Разобрать предложения": "Extract proposals",
 "Выделить из ответа предложения для графа": "Extract graph proposals from the answer",
 "Выбрать все": "Select all",
 "Перенести выбранные": "Apply selected",
 "Удалить выбранные": "Delete selected",
 "Предложений нет: получите или вставьте ответ ИИ и нажмите «Разобрать предложения».": "No proposals: get or paste an AI answer and press «Extract proposals».",
 "Смысл персонажа": "Character meaning",
 "Смысл истории": "Story meaning",
 "Было:": "Was:",
 "Новый смысл": "New meaning",
 "Новая история": "New story",
 "Текст истории": "Story text",
 "Связи:": "Links:",
 "перенесено": "applied",
 "Перенести": "Apply",
 "Ответа пока нет: нажмите «Спросить ИИ» или вставьте сюда ответ внешнего ИИ (Ctrl+V)": "No answer yet: press «Ask AI» or paste an external AI answer here (Ctrl+V)",
 "Очистить": "Clear",
 "Стереть ответ": "Erase the answer",
 "Подтема": "Subtheme",
 "✓ Создано": "✓ Created",
 "Создать на графе подложку с именами из выделенного текста": "Create a space on the graph with the names from the selected text",
 "Создать на графе историю с выделенным текстом и имена из него, связанные с ней": "Create a story on the graph with the selected text and its names linked to it",
 "↻ Переосмысление": "↻ Rethinking",
 "Переосмысление": "Rethinking",
 "Переосмысление разбора": "Rethinking the decoding",
 "Системный промт: анализ": "System prompt: analysis",
 "Системный промт: переосмысление": "System prompt: rethinking",
 "Режим: основной промт запроса": "Mode: the main prompt of the request",
 "Несохранённые правки системного промта пропадут. Переключить режим?": "Unsaved system prompt edits will be lost. Switch the mode?",
 "Анализ": "Analysis",
 "Удалить выделенные карточки": "Delete the selected cards",
 "✕ Удалить выделенные ({})": "✕ Delete selected ({})",
 "Стереть ответ и разбор": "Erase the answer and the proposals",
 "▤ Расставить": "▤ Arrange",
 "Вид карточек": "Card view",
 "Ширина карточки имени": "Name card width",
 "Ширина истории": "Story width",
 "Ширина картинки": "Image width",
 "Шрифт имени и смысла": "Name and meaning font",
 "Шрифт описания": "Description font",
 "Шрифт названия истории": "Story title font",
 "Шрифт смысла истории": "Story meaning font",
 "Подпись внизу карточки": "Card footer",
 "Ширина, заданная вручную, не меняется": "Width set by hand is not changed",
 "Карточки имён": "Name cards",
 "Истории": "Stories",
 "Общее": "General",
 "Ширина карточки": "Card width",
 "Шрифт описания имени": "Name description font",
 "Шрифт названия": "Title font",
 "Шрифт смысла": "Meaning font",
 "Шрифт текста истории": "Story text font",
 "Шрифт имени и перевода": "Name and translation font",
 "Шрифт смысла имени": "Name meaning font",
 "Шрифт заголовка подложки": "Space title font",
 "Shift+Enter — новая строка": "Shift+Enter — new line",
 "Перевод шумерского имени собирается из знаков": "The translation of a Sumerian name is assembled from its signs",
 "Слепой тест": "Blind test",
 "Системный промт: слепой тест": "System prompt: blind test",
 "Толкования исследователя скрыты: ИИ разгадывает сам и сводит к «Мозгу», потом разгадки сравниваются": "The researcher's interpretations are hidden: the AI decodes on its own and maps to «Brain»; then the decodings are compared",
 "Копировать сравнение": "Copy the comparison",
 "Сравнить с разгадкой исследователя": "Compare with the researcher's decoding",
 "Запрос сравнения слепой разгадки с разгадкой исследователя — в буфер (для внешнего ИИ)": "The request comparing the blind decoding with the researcher's — to the clipboard (for an external AI)",
 "Сравнить слепую разгадку ИИ с разгадкой исследователя: ответ допишется ниже": "Compare the AI's blind decoding with the researcher's: the answer is appended below",
 "🙈 Слепой тест": "🙈 Blind test",
 "Оценка": "Estimate",
 "Оценка: совпадение или подгон": "Estimate: match or fitting",
 "⚖ Оценка: совпадение или подгон": "⚖ Estimate: match or fitting",
 "Системный промт: оценка": "System prompt: estimate",
 "Совпадение или подгон: насколько разгадка вписывает детали сюжета, имена и их расшифровки — особенно мелкие и странные": "Match or fitting: how well the decoding accounts for plot details, names and their readings — especially small and odd ones",
 "Связь с карточкой": "Link with the card",
 "Родился от": "Born of",
 "Родился от (и супруги)": "Born of (and spouses)",
 "Получен из": "Comes from",
 "Дубль создан": "Duplicate created"
};
// Язык интерфейса страниц программы: русские надписи заменяются английскими по словарю ui_en.json (window.GT_UI_EN).
// Переводятся только надписи интерфейса (текст элементов, title, placeholder, aria-label); поля ввода и правки не трогаются.
// Подлинник хранится, поэтому смена языка обратно возвращает русские надписи. {} в ключе — переменная часть.
(function () {
  if (window.gtSetUiLang) return
  const dict = window.GT_UI_EN || {}
  const pats = []
  for (const k in dict) {
    if (k.indexOf('{}') < 0) continue
    const esc = k.split('{}').map(s => s.replace(/[.*+?^$()|[\]\\]/g, '\\$&'))
    pats.push({ re: new RegExp('^' + esc.join('(.+?)') + '$'), en: dict[k] })
  }
  const CYR = /[А-Яа-яЁё]/
  let lang = window.GT_UI_LANG === 'en' ? 'en' : 'ru'
  const origText = new WeakMap()   // текстовый узел -> русский текст
  const origAttr = new WeakMap()   // элемент -> {атрибут: русский текст}
  const ATTRS = ['title', 'placeholder', 'aria-label']

  function tr(s) {
    if (!s || !CYR.test(s)) return s
    const t = s.trim()
    if (!t) return s
    let en = dict[t]
    if (en === undefined) {
      for (const p of pats) {
        const m = t.match(p.re)
        if (m) { let i = 1; en = p.en.replace(/\{\}/g, () => m[i++]); break }
      }
    }
    if (en === undefined) return s
    const lead = s.match(/^\s*/)[0], tail = s.match(/\s*$/)[0]
    return lead + en + tail
  }

  function skip(el) {
    for (let e = el; e && e.nodeType === 1; e = e.parentElement) {
      const n = e.nodeName
      if (n === 'TEXTAREA' || n === 'SCRIPT' || n === 'STYLE' || e.isContentEditable || e.hasAttribute('data-no-tr')) return true
    }
    return false
  }

  function doText(node) {
    if (skip(node.parentElement)) return
    const cur = node.nodeValue
    if (lang === 'en') {
      const en = tr(cur)
      if (en !== cur) { origText.set(node, cur); node.nodeValue = en }
    } else if (origText.has(node)) {
      node.nodeValue = origText.get(node); origText.delete(node)
    }
  }

  function doAttrs(el) {
    for (const a of ATTRS) {
      const v = el.getAttribute(a)
      if (v == null) continue
      let o = origAttr.get(el)
      if (lang === 'en') {
        const en = tr(v)
        if (en !== v) { if (!o) origAttr.set(el, o = {}); o[a] = v; el.setAttribute(a, en) }
      } else if (o && o[a] !== undefined) {
        el.setAttribute(a, o[a]); delete o[a]
      }
    }
    if (el.nodeName === 'INPUT' && (el.type === 'button' || el.type === 'submit')) {
      const o = origAttr.get(el)
      if (lang === 'en') {
        const v = el.value, en = tr(v)
        if (en !== v) { let p = o; if (!p) origAttr.set(el, p = {}); p.value = v; el.value = en }
      } else if (o && o.value !== undefined) { el.value = o.value; delete o.value }
    }
  }

  function walk(root) {
    if (!root) return
    if (root.nodeType === 3) { doText(root); return }
    if (root.nodeType !== 1 && root.nodeType !== 9 && root.nodeType !== 11) return
    if (root.nodeType === 1) {
      if (root.nodeName === 'SCRIPT' || root.nodeName === 'STYLE') return
      doAttrs(root)
    }
    const w = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT)
    let n
    while ((n = w.nextNode())) {
      if (n.nodeType === 3) doText(n)
      else if (n.nodeName !== 'SCRIPT' && n.nodeName !== 'STYLE') doAttrs(n)
    }
  }

  let busy = false
  const obs = new MutationObserver(list => {
    if (lang !== 'en' || busy) return
    busy = true
    try {
      for (const m of list) {
        if (m.type === 'childList') m.addedNodes.forEach(walk)
        else if (m.type === 'characterData') { origText.delete(m.target); doText(m.target) }
        else if (m.type === 'attributes') {
          const o = origAttr.get(m.target); if (o) delete o[m.attributeName]
          doAttrs(m.target)
        }
      }
    } finally { obs.takeRecords(); busy = false }
  })

  function start() {
    obs.observe(document.documentElement, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTRS })
    if (lang === 'en') walk(document.documentElement)
  }

  // перевод строки для канвы и сообщений (alert, confirm)
  window.gtT = s => lang === 'en' ? tr(s) : s
  window.gtUiLang = () => lang
  window.gtSetUiLang = function (l) {
    l = l === 'en' ? 'en' : 'ru'
    if (l === lang) return
    lang = l
    busy = true
    try { walk(document.documentElement) } finally { obs.takeRecords(); busy = false }
    try { window.dispatchEvent(new CustomEvent('gt-ui-lang', { detail: lang })) } catch (e) { }
  }

  if (document.documentElement) start()
  else document.addEventListener('DOMContentLoaded', start)
})();
;
