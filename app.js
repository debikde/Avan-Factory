const state = {
  batches: [],
  logs: [],
  bookPages: [],
  currentBookPage: 0,
  currentView: 'panel',
};

const BOOK_PAGE_MAX_CHARS = 1700;

const qs = (selector) => document.querySelector(selector);
const qsa = (selector) => [...document.querySelectorAll(selector)];

const entrance = qs('#entrance');
const factory = qs('#factory');
const consolePanel = qs('#consolePanel');
const screenContent = qs('#screenContent');
const batchesList = qs('#batchesList');
const batchesView = qs('#batchesView');
const batchViewer = qs('#batchViewer');
const batchViewerContent = qs('#batchViewerContent');
const sideConsoleButton = qs('#sideConsoleButton');

function escapeHtml(value) {
  return String(value)
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;')
      .replaceAll('"', '&quot;')
      .replaceAll("'", '&#039;');
}

function normalizeBookText(text) {
  return String(text)
      .replace(/\r\n/g, '\n')
      .replace(/\r/g, '\n')
      .replace(/\t/g, ' ')
      .replace(/[ ]{2,}/g, ' ')
      .replace(/\n{4,}/g, '\n\n\n')
      .trim();
}

function splitBookIntoPages(text, maxChars = BOOK_PAGE_MAX_CHARS) {
  const normalizedText = normalizeBookText(text);

  if (!normalizedText) {
    return ['Книга производства пока не загружена.'];
  }

  /*
    Если когда-нибудь захочется вручную отметить страницы,
    можно поставить в txt разделитель:
    === PAGE ===

    Но если разделителя нет, текст автоматически режется
    на страницы по абзацам.
  */
  if (normalizedText.includes('=== PAGE ===')) {
    const markedPages = normalizedText
        .split(/\n?\s*=== PAGE ===\s*\n?/g)
        .map((page) => page.trim())
        .filter(Boolean);

    return markedPages.length ? markedPages : ['Книга производства пока не загружена.'];
  }

  const paragraphs = normalizedText
      .split(/\n{2,}/g)
      .map((paragraph) => paragraph.trim())
      .filter(Boolean);

  const pages = [];
  let currentPage = '';

  paragraphs.forEach((paragraph) => {
    const nextPage = currentPage
        ? `${currentPage}\n\n${paragraph}`
        : paragraph;

    if (nextPage.length <= maxChars) {
      currentPage = nextPage;
      return;
    }

    if (currentPage) {
      pages.push(currentPage);
      currentPage = '';
    }

    /*
      Если один абзац сам по себе очень длинный,
      режем его по предложениям, чтобы не получить
      гигантскую страницу.
    */
    if (paragraph.length > maxChars) {
      const sentences = paragraph
          .split(/(?<=[.!?…])\s+/g)
          .map((sentence) => sentence.trim())
          .filter(Boolean);

      let sentencePage = '';

      sentences.forEach((sentence) => {
        const nextSentencePage = sentencePage
            ? `${sentencePage} ${sentence}`
            : sentence;

        if (nextSentencePage.length <= maxChars) {
          sentencePage = nextSentencePage;
          return;
        }

        if (sentencePage) {
          pages.push(sentencePage);
        }

        sentencePage = sentence;
      });

      if (sentencePage) {
        currentPage = sentencePage;
      }

      return;
    }

    currentPage = paragraph;
  });

  if (currentPage) {
    pages.push(currentPage);
  }

  return pages.length ? pages : ['Книга производства пока не загружена.'];
}

function setClock() {
  const el = qs('#screenClock');
  if (!el) return;

  el.textContent = new Date().toLocaleTimeString('ru-RU', {
    hour12: false,
  });
}

setInterval(setClock, 1000);
setClock();

async function loadTextFile(path, fallbackText = '') {
  try {
    const response = await fetch(path);

    if (!response.ok) {
      return fallbackText;
    }

    return await response.text();
  } catch (error) {
    console.warn(`Не удалось загрузить файл: ${path}`, error);
    return fallbackText;
  }
}

async function loadData() {
  const [batches, logs, bookText] = await Promise.all([
    fetch('data/batches.json').then((res) => res.json()),
    fetch('data/logs.json').then((res) => res.json()),
    loadTextFile(
        'data/book.txt',
        'Книга производства пока не загружена. Добавьте файл data/book.txt, чтобы вывести текст книги на экран пульта.'
    ),
  ]);

  state.batches = batches;
  state.logs = logs;
  state.bookPages = splitBookIntoPages(bookText);
}

function totalProducts() {
  return state.batches.reduce((sum, batch) => sum + batch.itemsCount, 0);
}

function renderStatusScreen() {
  const lastLog = state.logs.at(-1);

  screenContent.innerHTML = `
    <h2>ПУЛЬТ ЦИФРОВОГО ПРОИЗВОДСТВА</h2>
    <table>
      <tr><td>PRODUCTION STATUS</td><td class="warn">ARCHIVE MODE / НЕ АКТИВНО</td></tr>
      <tr><td>ПАРТИЙ ПРОДУКЦИИ</td><td>${state.batches.length.toString().padStart(4, '0')}</td></tr>
      <tr><td>ЕДИНИЦ ПРОДУКЦИИ</td><td>${totalProducts().toString().padStart(4, '0')}</td></tr>
      <tr><td>ЛОГОВ В КНИГЕ</td><td>${state.logs.length.toString().padStart(4, '0')}</td></tr>
      <tr><td>СТРАНИЦ КНИГИ</td><td>${state.bookPages.length.toString().padStart(4, '0')}</td></tr>
      <tr><td>ПОСЛЕДНЯЯ ЗАПИСЬ</td><td>${lastLog ? lastLog.id : 'NONE'}</td></tr>
      <tr><td>ТИП ВЫДАЧИ</td><td>DIGITAL PATTERN / RECEIPT TRACE</td></tr>
    </table>
    <p style="margin-top:14px">Система принимает изображения, строит композиционный профиль, выпускает паттерн и добавляет запись в книгу фабрики.</p>
    <p class="warn">В режиме экспозиции производство остановлено. Архив доступен для осмотра.</p>
  `;
}

function renderLogsScreen() {
  screenContent.innerHTML = `
    <h2>ОТЧЁТЫ РАБОТЫ / MACHINE LOGBOOK</h2>
    ${state.logs.map((log) => `
      <p>
        <span class="warn">[${escapeHtml(log.id)}]</span> ${escapeHtml(log.time)}<br>
        SOURCE: ${escapeHtml(log.source)}<br>
        STATUS: ${escapeHtml(log.status)}<br>
        ${escapeHtml(log.message)}
      </p>
    `).join('')}
  `;
}

function renderBookScreen(pageIndex = state.currentBookPage) {
  const totalPages = state.bookPages.length || 1;
  const safePageIndex = Math.min(Math.max(pageIndex, 0), totalPages - 1);
  const pageText = state.bookPages[safePageIndex] || 'Книга производства пока не загружена.';

  state.currentBookPage = safePageIndex;

  const paragraphs = escapeHtml(pageText)
      .split(/\n{2,}/g)
      .map((paragraph) => paragraph.trim())
      .filter(Boolean)
      .map((paragraph) => `<p>${paragraph.replaceAll('\n', '<br>')}</p>`)
      .join('');

  screenContent.innerHTML = `
    <h2>КНИГА ПРОИЗВОДСТВА</h2>

    <div class="book-meta">
      <span>DOCUMENT: ARTIST BOOK</span>
      <span>PAGE ${String(safePageIndex + 1).padStart(2, '0')} / ${String(totalPages).padStart(2, '0')}</span>
    </div>

    <div class="book-page">
      ${paragraphs}
    </div>

    <div class="book-controls">
      <button type="button" data-book-page="prev" ${safePageIndex === 0 ? 'disabled' : ''}>← ПРЕД.</button>
      <button type="button" data-book-page="next" ${safePageIndex === totalPages - 1 ? 'disabled' : ''}>СЛЕД. →</button>
    </div>
  `;

  qsa('[data-book-page]').forEach((button) => {
    button.addEventListener('click', () => {
      const direction = button.dataset.bookPage;

      if (direction === 'prev') {
        renderBookScreen(state.currentBookPage - 1);
      }

      if (direction === 'next') {
        renderBookScreen(state.currentBookPage + 1);
      }

      screenContent.scrollTo({
        top: 0,
        behavior: 'smooth',
      });
    });
  });
}

function renderStartScreen() {
  screenContent.innerHTML = `
    <h2>ЗАПУСК ОТКЛОНЁН</h2>
    <p class="redline">PRODUCTION LINE IS OFFLINE.</p>
    <p>Фабрика находится в архивном режиме. Новая партия не может быть выпущена в момент просмотра.</p>
    <p>Доступны: отчёты работы, книга производства, склад продукции.</p>
  `;
}

function renderDecorativeScreen(type = 'nodes') {
  screenContent.innerHTML = `
    <h2>${type === 'gate' ? 'ЗАСЛОНКА' : 'ПРОВЕРКА УЗЛОВ'}</h2>
    <p>MODULE A: OK</p>
    <p>MODULE B: OK</p>
    <p>PRINTER BAY 01: RESERVED</p>
    <p>PRINTER BAY 02: RESERVED</p>
    <p>ARCHIVE OUTPUT: AVAILABLE</p>
    <p class="warn">Действие декоративное. Фактическое производство не запускается.</p>
  `;
}

function showFactory() {
  entrance.classList.remove('is-visible');
  factory.classList.add('is-visible');
  renderStatusScreen();
  location.hash = '#factory';
}

function stowPanelAndShowBatches() {
  state.currentView = 'batches';

  batchViewer.hidden = true;
  batchesView.hidden = false;

  renderBatches();

  window.scrollTo({
    top: 0,
    behavior: 'smooth',
  });

  requestAnimationFrame(() => {
    factory.classList.add('is-products-open');
  });
}

function openPanel() {
  state.currentView = 'panel';

  factory.classList.remove('is-products-open');
  batchViewer.hidden = true;

  renderStatusScreen();

  window.scrollTo({
    top: 0,
    behavior: 'smooth',
  });

  setTimeout(() => {
    if (state.currentView === 'panel') {
      batchesView.hidden = true;
    }
  }, 750);
}

function declarationText(batch) {
  return `
    <div class="declaration__head">
      <div class="eac">EAC</div>
      <h2>Декларация о соответствии партии продукции</h2>
      <div class="qr" aria-hidden="true"></div>
    </div>
    <p><strong>Заявитель:</strong> АЛГОРИТМИЧЕСКАЯ ФАБРИКА ПАТТЕРНОВ</p>
    <p><strong>Объект декларирования:</strong> ${escapeHtml(batch.title)}, цифровые орнаментальные изображения и чековые следы производства.</p>
    <p><strong>Номер декларации:</strong> ${escapeHtml(batch.declarationNumber)}</p>
    <p><strong>Дата выпуска:</strong> ${escapeHtml(batch.date)}</p>
    <p><strong>Источник сырья:</strong> ${escapeHtml(batch.source)}</p>
    <p><strong>Количество единиц продукции:</strong> ${escapeHtml(batch.itemsCount)}</p>
    <p><strong>Статус:</strong> ${escapeHtml(batch.status)}</p>
    <p><strong>Соответствует требованиям:</strong> изображения приняты системой, упрощены, стандартизированы и выданы в формате паттерна.</p>
  `;
}

function renderBatches() {
  batchesList.innerHTML = state.batches.map((batch) => `
    <article class="batch-card" id="${escapeHtml(batch.id)}">
      <div class="declaration">
        ${declarationText(batch)}
        <div class="box-area">
          <a class="ship-box" href="${escapeHtml(batch.archiveUrl)}" download>
            <span>ВЫГРУЗИТЬ ПАРТИЮ</span>
          </a>
          <button class="inspect-button" type="button" data-open-batch="${escapeHtml(batch.id)}">ОСМОТРЕТЬ ПАРТИЮ</button>
        </div>
      </div>
    </article>
  `).join('');

  qsa('[data-open-batch]').forEach((button) => {
    button.addEventListener('click', () => openBatch(button.dataset.openBatch));
  });
}

function getLogForProduct(product) {
  return state.logs.find((log) => log.id === product.logId);
}

function openBatch(batchId) {
  const batch = state.batches.find((item) => item.id === batchId);
  if (!batch) return;

  batchesView.hidden = true;
  batchViewer.hidden = false;

  batchViewerContent.innerHTML = `
    <div class="production-tape">
      ${batch.items.map((product) => {
    const log = getLogForProduct(product);

    return `
          <article class="product">
            <div class="product__meta">
              <span>${escapeHtml(product.title)}</span>
              <span>${log ? escapeHtml(log.id) : 'NO LOG'}</span>
            </div>
            <img src="${escapeHtml(product.image)}" loading="lazy" alt="${escapeHtml(product.title)}" />
            <div class="product__actions">
              <a href="${escapeHtml(product.image)}" download>ЗАБРАТЬ ИЗОБРАЖЕНИЕ</a>
            </div>
          </article>
        `;
  }).join('')}
    </div>
  `;

  window.scrollTo({
    top: 0,
    behavior: 'smooth',
  });
}

function bindEvents() {
  qs('#enterButton').addEventListener('click', showFactory);
  qs('#receiptPull').addEventListener('click', stowPanelAndShowBatches);
  sideConsoleButton.addEventListener('click', openPanel);

  qs('#backToBatches').addEventListener('click', () => {
    batchViewer.hidden = true;
    batchesView.hidden = false;
    renderBatches();

    window.scrollTo({
      top: 0,
      behavior: 'smooth',
    });
  });

  qsa('.key').forEach((button) => {
    button.addEventListener('click', () => {
      const action = button.dataset.action;

      if (action === 'logs') renderLogsScreen();
      if (action === 'book') renderBookScreen();
      if (action === 'status') renderStatusScreen();
      if (action === 'start') renderStartScreen();
      if (action === 'reset') renderDecorativeScreen('reset');

      if (action === 'help') {
        screenContent.innerHTML = `
          <h2>HELP</h2>
          <p>ОТЧЁТЫ РАБОТЫ — открыть логи фабрики.</p>
          <p>КНИГА ПРОИЗВОДСТВА — открыть документацию проекта.</p>
          <p>ПОСМОТРЕТЬ ПРОДУКЦИЮ — убрать пульт и перейти к партиям.</p>
        `;
      }

      if (action === 'decorative') renderDecorativeScreen('nodes');
      if (action === 'decorative2') renderDecorativeScreen('gate');
    });
  });
}

async function init() {
  await loadData();
  bindEvents();
  renderStatusScreen();
  renderBatches();
}

init().catch((error) => {
  console.error(error);

  screenContent.innerHTML = `
    <h2>ERROR</h2>
    <p class="redline">Не удалось загрузить данные фабрики.</p>
    <p>${escapeHtml(error.message || error)}</p>
  `;
});