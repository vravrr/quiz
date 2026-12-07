
const DISCIPLINE_NAMES = {
  "+Экзаменационные билеты ИИ.pdf": "Искусственный интеллект (МДК 02.03)",
  "Microsoft Word - +Экзаменационные билеты МДК 02.02 Поддержка и тестирование программных модулей НОВЫЕ.pdf": "Поддержка и тестирование программных модулей (МДК 02.02)",
  "Microsoft Word - +Экзаменационные билеты Технологии разработки программного обеспечения НОВЫЕ.pdf": "Технологии разработки ПО (МДК 02.01)",
  "АЛГО 12РПО.pdf": "Основы алгоритмизации и программирования",
  "ОС 12РПО.pdf": "Операционные системы",
};

const state = {
  ticketsByDisc: {},
  testsByDisc: {},
  disciplines: [],
  currentDiscipline: null,
  mode: 'all',
  queue: [],
  currentTicket: null,
  currentTest: null,
  testBank: [],
  answeredCount: 0,
  correctCount: 0,
  history: [], // {label, grade, ok}
  checking: false,
  aiAvailable: false,
};

const $ = (id) => document.getElementById(id);
const screens = {
  home: $('screen-home'),
  practice: $('screen-practice'),
  test: $('screen-test'),
  results: $('screen-results'),
};

function showScreen(name) {
  Object.entries(screens).forEach(([k, el]) => el.classList.toggle('active', k === name));
  document.querySelectorAll('.nav-btn').forEach(btn => btn.classList.toggle('active', btn.dataset.nav === (name === 'practice' || name === 'test' ? 'practice' : name)));
  if (name === 'home') {
    $('pageTitle').textContent = 'Подготовка к экзаменам';
    $('pageSubtitle').textContent = 'Выберите дисциплину и режим. Всё разложено по карточкам — спокойно, понятно, по одному шагу.';
  }
}
function setHeader(title, subtitle) {
  $('pageTitle').textContent = title;
  $('pageSubtitle').textContent = subtitle;
}

function esc(s) {
  return String(s ?? '')
    .replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}
function normalizeText(s){ return String(s||'').replace(/\s+/g,' ').trim(); }
function wordCount(s){ const m = normalizeText(s).match(/[\p{L}\p{N}]+/gu); return m ? m.length : 0; }
function hasExample(s){
  const t = String(s||'').toLowerCase();
  return /(например|пример|к примеру|допустим|say|например:|e\.g\.|for example|if\s*\(|def\s+|class\s+|select\s+|insert\s+|create\s+|function|int\s+main)/.test(t);
}

function getPracticalTemplate(taskText, discipline='') {
  const t = (taskText || '').toLowerCase();
  const task = (taskText || '').trim();
  if (t.includes('рефактор')) {
    return `Задание: ${task}

# Исходный код для рефакторинга (улучшите структуру, имена, обработку ошибок, уберите дублирование):
def calc(a,b,c):
    if c=="+":
        return a+b
    elif c=="-":
        return a-b
    elif c=="*":
        return a*b
    elif c=="/":
        if b==0:
            print("error")
            return None
        return a/b
    else:
        print("error")
        return None

result = calc(10, 5, "+")
print(result)
result2 = calc(10, 0, "/")
print(result2)

# Напишите улучшенный (отрефакторенный) вариант ниже:
`;
  }
  if (t.includes('техническое задание') || t.includes(' тз')) {
    return `Задание: ${task}

Заполните ТЗ по пунктам:
1. Название проекта: ...
2. Цель и назначение: ...
3. Целевая аудитория: ...
4. Функциональные требования: ...
5. Нефункциональные требования (производительность, безопасность, удобство): ...
6. Ограничения и допущения: ...
7. Интерфейс/платформа: ...
8. Входные/выходные данные: ...
9. Критерии приёмки: ...
`;
  }
  if (t.includes('тест') && t.includes('кейс')) {
    return `Задание: ${task}

Пример объекта тестирования (можно выбрать свой): форма входа (логин, пароль, кнопка "Войти").

Оформите тест-кейсы:
ID: TC-001
Название: ...
Предусловия: ...
Шаги:
1) ...
2) ...
Ожидаемый результат: ...
Фактический результат: ...
Статус: Pass/Fail

Составьте не менее 2-3 тест-кейсов (позитивный и негативный).
`;
  }
  if (t.includes('баг') && t.includes('репорт')) {
    return `Задание: ${task}

Контекст: в приложении "Калькулятор" при делении на 0 приложение закрывается.

Оформите баг-репорт:
ID: BUG-001
Заголовок: ...
Окружение (ОС/версия): ...
Шаги воспроизведения:
1) ...
2) ...
Фактический результат: ...
Ожидаемый результат: ...
Серьёзность/Priority: ...
Вложение/скрин: (при наличии)
`;
  }
  if (t.includes('интеграцион') && t.includes('тест')) {
    return `Задание: ${task}

Объект тестирования (пример): модуль авторизации + модуль базы данных + модуль профиля пользователя.

Составьте план/сценарии интеграционного тестирования:
1. Цель тестирования: ...
2. Интегрируемые модули/интерфейсы: ...
3. Сценарии интеграции:
   - Сценарий 1: ввод логина/пароля -> запрос в БД -> открытие профиля
   - Сценарий 2: ...
4. Тестовые данные: ...
5. Ожидаемые результаты: ...
6. Критерии завершения: ...
7. Вывод: ...
`;
  }
  if (t.includes('системн') && t.includes('тест')) {
    return `Задание: ${task}

Объект тестирования (пример): веб-приложение интернет-магазин (поиск, корзина, оформление заказа).

Составьте план системного тестирования:
1. Цель: ...
2. Объект/область тестирования: ...
3. Виды проверок (функциональные, UI, производительность, безопасность): ...
4. Тестовые сценарии и ожидаемые результаты: ...
5. Окружение: ...
6. Критерии начала/окончания: ...
7. Риски и отчёт: ...
`;
  }
  if (t.includes('диаграмм') && (t.includes('вариант') || t.includes('use case'))) {
    return `Задание: ${task}

Опишите диаграмму вариантов использования текстом (или ASCII):
Акторы: Гость, Пользователь, Администратор
Варианты использования:
- Гость: просмотр каталога, регистрация, вход
- Пользователь: оформление заказа, просмотр истории, выход
- Администратор: управление товарами, просмотр заказов

Связи: include/extend (укажите при необходимости).
Пример:
Пользователь --> (Оформить заказ)
(Оформить заказ) --> (Оплатить заказ) <<include>>
`;
  }
  if (t.includes('диаграмм') || (t.includes('бд') && t.includes('связ'))) {
    return `Задание: ${task}

Опишите модель данных/диаграмму (ER/классов) для предметной области:
Сущности: Пользователь, Заказ, Товар, Категория ...
Атрибуты: ...
Связи:
- Пользователь 1---* Заказ
- Заказ *---* Товар

Можно оформить текстом или ASCII-схемой.
`;
  }
  if (t.includes('декомпоз')) {
    return `Задание: ${task}

Выполните декомпозицию (разбейте на подзадачи):
1. Анализ требований
   1.1 ...
   1.2 ...
2. Проектирование
   2.1 ...
3. Реализация
4. Тестирование
5. Внедрение и сопровождение
`;
  }
  if (t.includes('интерфейс') && t.toLowerCase().includes('c++')) {
    return `Задание: ${task}

Напишите пример консольного интерфейса (C++/псевдокод):
- меню (1. Добавить, 2. Показать, 0. Выход)
- обработка выбора пользователя
- проверка ввода

Пример:
#include <iostream>
using namespace std;
int main() {
    int choice = -1;
    while (choice != 0) {
        cout << "1. Добавить\\n2. Показать\\n0. Выход\\n> ";
        cin >> choice;
        // ...
    }
    return 0;
}
`;
  }
  if (t.includes('оптимиз')) {
    return `Задание: ${task}

Покажите неоптимизированный фрагмент и оптимизированный вариант.

Пример (неоптимально):
result = ""
for i in range(10000):
    result = result + str(i) + ","

Оптимизированный вариант (объясните почему лучше):
parts = []
for i in range(10000):
    parts.append(str(i))
result = ",".join(parts)
`;
  }
  return `Задание: ${task}

Опишите решение по шагам / напишите код / оформите документ (в зависимости от задания).
Если нужен код — вставьте его ниже. Если нужен документ/план — распишите структуру и содержание.
`;
}

function evaluateTheoryAnswer(question, answer) {
  const text = normalizeText(answer);
  const wc = wordCount(text);
  const ex = hasExample(text);
  const qWords = (normalizeText(question).toLowerCase().match(/[\p{L}\p{N}]{4,}/gu) || []);
  const uniq = Array.from(new Set(qWords)).slice(0, 8);
  const lower = text.toLowerCase();
  const overlap = uniq.filter(w => lower.includes(w)).length;
  let passed = false;
  let feedback = '';
  if (wc < 18) feedback = 'Ответ слишком короткий. Добавьте определение, суть и небольшой пример.';
  else if (!ex) feedback = 'Ответ есть, но не хватает примера. Добавьте конкретный пример.';
  else if (overlap < 1 && wc < 35) feedback = 'Ответ общий и слабо раскрывает вопрос. Уточните по сути вопроса и добавьте пояснение.';
  else { passed = true; feedback = 'Ответ засчитан: достаточно развернуто и есть пример.'; }
  return {passed, feedback, question};
}

function evaluatePracticalAnswer(task, answer) {
  const text = normalizeText(answer);
  const wc = wordCount(text);
  const lower = text.toLowerCase();
  const hasCode = /[{};=]|def\s+|class\s+|#include|function|select|insert|create|if\s+|for\s+|while\s+|print/.test(answer || '');
  const hasSteps = /(\n\s*[-*]|\n\s*\d+[\.)]|шаг|пункт|тест|ожидаемый|фактический|запрос|результат)/.test(lower);
  let passed = false;
  let feedback = '';
  if (wc < 10) feedback = 'Практическая часть не решена или слишком кратко.';
  else if (hasCode || hasSteps || wc >= 35) { passed = true; feedback = 'Практическая часть засчитана (есть решение/структурированный ответ).'; }
  else feedback = 'Практическая часть выглядит неполной. Добавьте решение, код или пошаговые действия.';
  return {passed, feedback, task};
}

function gradeTicket(theoryResults, practicalResult, hasPractical) {
  const passedTheory = theoryResults.filter(r=>r.passed).length;
  const practicalOk = !!(practicalResult && practicalResult.passed);
  let grade = 2;
  let text = '';
  if (passedTheory >= 2 && practicalOk) {
    grade = 5; text = 'Отлично! Даны два развернутых теоретических ответа (с примерами) и решена практическая часть.';
  } else if (passedTheory >= 2) {
    if (hasPractical && !practicalOk) { grade = 4; text = 'Хорошо. Два теоретических ответа засчитаны, но практическая часть не засчитана (или неполная).'; }
    else { grade = 4; text = 'Хорошо! Даны два развернутых теоретических ответа с примерами.'; }
  } else if (passedTheory >= 1) {
    grade = 3; text = 'Удовлетворительно. Засчитан один развернутый теоретический ответ с примером.';
  } else {
    grade = 2; text = 'Пока не засчитано. Нужен хотя бы один развернутый теоретический ответ с примером.';
  }
  if (!hasPractical && passedTheory >= 2) {
    grade = 4; text = 'Хорошо! Даны два развернутых теоретических ответа с примерами. (В этом билете нет практической части, поэтому максимум по критериям — 4.)';
  }
  return {grade, text, passedTheory, practicalOk};
}

function updateStats() {
  $('statDiscipline').textContent = state.currentDiscipline || 'не выбрана';
  const modeMap = {all:'Все билеты', repeat:'Повторение', test:'Тест'};
  $('statMode').textContent = modeMap[state.mode] || '—';
  $('statAnswered').textContent = String(state.answeredCount);
  const graded = state.history.filter(h => typeof h.grade === 'number');
  if (graded.length) {
    const avg = graded.reduce((a,b)=>a+b.grade,0)/graded.length;
    $('statAvg').textContent = avg.toFixed(2);
  } else {
    $('statAvg').textContent = '—';
  }
}

function renderDisciplines() {
  const root = $('disciplineList');
  root.innerHTML = '';
  state.disciplines.forEach((name, idx) => {
    const count = (state.ticketsByDisc[name] || []).length;
    const testCount = (state.testsByDisc[name] || []).length;
    const id = `disc_${idx}`;
    const label = document.createElement('label');
    label.className = 'discipline-card';
    label.innerHTML = `
      <input type="radio" name="discipline" value="${esc(name)}" ${idx===0?'checked':''}>
      <div class="d-name">${esc(name)}</div>
      <div class="discipline-meta">
        <span class="badge">${count} билетов</span>
        <span class="badge">${testCount} тест</span>
      </div>`;
    root.appendChild(label);
  });
  root.addEventListener('change', (e) => {
    if (e.target && e.target.name === 'discipline') {
      state.currentDiscipline = e.target.value;
      updateStats();
    }
  });
  state.currentDiscipline = state.disciplines[0] || null;
}

function getSelectedMode() {
  const el = document.querySelector('input[name="mode"]:checked');
  return el ? el.value : 'all';
}

function startSession() {
  const discEl = document.querySelector('input[name="discipline"]:checked');
  state.currentDiscipline = discEl ? discEl.value : state.disciplines[0];
  state.mode = getSelectedMode();
  state.answeredCount = 0;
  state.correctCount = 0;
  state.history = [];
  state.queue = [];
  state.currentTicket = null;
  state.currentTest = null;

  if (!state.currentDiscipline) return;
  if (state.mode === 'test') {
    const bank = (state.testsByDisc[state.currentDiscipline] || []).map(q => ({...q, options:[...q.options]}));
    if (!bank.length) { alert('Для этой дисциплины не найден тест.'); return; }
    shuffle(bank);
    state.testBank = bank;
    state.queue = bank.map(q => ({...q, options:[...q.options]}));
    updateStats();
    showTest();
    nextTestQuestion();
    return;
  }

  const tickets = (state.ticketsByDisc[state.currentDiscipline] || []).map(t => ({
    number: t.number,
    questions: [...(t.questions||[])],
    practical: t.practical || ''
  }));
  if (!tickets.length) { alert('Для этой дисциплины не найдены билеты.'); return; }
  shuffle(tickets);
  state.queue = tickets;
  updateStats();
  showPractice();
  nextTicket();
}

function shuffle(arr){
  for(let i=arr.length-1;i>0;i--){ const j=Math.floor(Math.random()*(i+1)); [arr[i],arr[j]]=[arr[j],arr[i]]; }
  return arr;
}

function showPractice(){
  showScreen('practice');
  setHeader(state.currentDiscipline || 'Тренировка', state.mode === 'repeat' ? 'Режим: Повторение билетов. Отвечайте развернуто и добавляйте пример.' : 'Режим: Все билеты. Отвечайте развернуто и добавляйте пример.');
  updateStats();
}
function showTest(){
  showScreen('test');
  const total = (state.testBank||[]).length;
  setHeader(state.currentDiscipline || 'Тест', `Режим: Тест · ${total} вопросов · выберите один вариант ответа. Оценка не ставится.`);
  updateStats();
}

function nextTicket(){
  if (!state.queue.length) {
    if (state.mode === 'repeat') {
      const tickets = (state.ticketsByDisc[state.currentDiscipline] || []).map(t => ({number:t.number, questions:[...(t.questions||[])], practical:t.practical||''}));
      shuffle(tickets);
      state.queue = tickets;
    } else {
      showResults();
      return;
    }
  }
  state.currentTicket = state.queue.shift();
  renderTicket();
}

function renderTicket(){
  const t = state.currentTicket;
  if (!t) return;
  const total = (state.ticketsByDisc[state.currentDiscipline] || []).length;
  $('practiceBadge').textContent = `Билет № ${t.number}`;
  $('practiceProgress').textContent = state.mode === 'all'
    ? `Отвечено: ${state.answeredCount} из ${total} | Осталось: ${state.queue.length}`
    : `Отвечено в этой сессии: ${state.answeredCount} | Режим повторения`;
  $('practiceTitle').textContent = `Билет № ${t.number}`;

  const qRoot = $('ticketQuestions');
  qRoot.innerHTML = '';
  (t.questions || []).forEach((q, i) => {
    const el = document.createElement('div');
    el.className = 'q-card';
    el.innerHTML = `
      <div class="q-label">Вопрос ${i+1}</div>
      <div class="q-text">${esc(q)}</div>
      <div class="q-hint">Напишите развернутый ответ и добавьте небольшой пример.</div>
      <textarea class="answer" data-qindex="${i}" placeholder="Введите ответ..."></textarea>`;
    qRoot.appendChild(el);
  });

  const pRoot = $('ticketPractical');
  pRoot.innerHTML = '';
  if (t.practical) {
    const el = document.createElement('div');
    el.className = 'q-card';
    el.innerHTML = `
      <div class="q-label">Практическая часть</div>
      <div class="q-text"><strong>${esc(t.practical)}</strong></div>
      <div class="q-hint">В поле ниже есть шаблон (если он нужен). Дополните или перепишите решение.</div>
      <textarea class="answer code" id="practicalAnswer"></textarea>`;
    pRoot.appendChild(el);
    $('practicalAnswer').value = getPracticalTemplate(t.practical, state.currentDiscipline);
  }
  $('ticketResult').innerHTML = '';
  $('checkTicketBtn').disabled = false;
}

async function checkTicket(){
  const t = state.currentTicket;
  if (!t || state.checking) return;
  const answers = (t.questions || []).map((q, i) => {
    const ta = document.querySelector(`textarea[data-qindex="${i}"]`);
    return { question: q, answer: ta ? ta.value : '' };
  });
  const practicalAnswer = t.practical ? (($('practicalAnswer') && $('practicalAnswer').value) || '') : '';
  state.checking = true;
  $('checkTicketBtn').disabled = true;
  $('checkTicketBtn').textContent = 'Проверяем через ИИ...';
  $('ticketResult').innerHTML = `<div class="result-box"><div class="result-text">ИИ проверяет ответ онлайн. Это может занять несколько секунд...</div></div>`;
  try {
    const result = await evaluateTicketWithAI({
      discipline: state.currentDiscipline,
      ticketNumber: t.number,
      questions: t.questions || [],
      answers,
      practical: t.practical || '',
      practicalAnswer
    });
    const g = { grade: result.grade, text: result.grade_text, passedTheory: result.theory_results.filter(r=>r.passed).length, practicalOk: result.practical_result ? !!result.practical_result.passed : false };
    state.answeredCount += 1;
    state.history.push({ label: `Билет №${t.number}`, grade: g.grade, ok: g.grade >= 3 });
    if (g.grade >= 3) state.correctCount += 1;
    updateStats();
    renderTicketResult(g, result.theory_results, result.practical_result, result.source || 'AI');
  } catch (e) {
    console.error(e);
    $('ticketResult').innerHTML = `<div class="result-box bad"><div class="result-grade">Ошибка</div><div class="result-text">Не удалось получить проверку от онлайн-ИИ. ${esc(e.message || e)}</div><div class="result-details"><div class="detail bad">Проверьте подключение к серверу ИИ (/api/check-ticket) и настройку API-ключа на сервере. Локальная автопроверка отключена, чтобы не показывать непроверенные ответы.</div></div></div>`;
    $('checkTicketBtn').disabled = false;
  } finally {
    state.checking = false;
    $('checkTicketBtn').textContent = 'Проверить ответ (ИИ онлайн)';
  }
}

async function evaluateTicketWithAI(payload) {
  const cfg = window.QUIZ_CONFIG || {};
  const url = cfg.aiApiUrl || '/api/check-ticket';
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.ok) {
    throw new Error(data.error || ('HTTP ' + res.status));
  }
  return data.result;
}

function renderTicketResult(g, theoryResults, practicalResult, source='AI'){
  const boxClass = g.grade >= 4 ? 'good' : (g.grade === 3 ? 'mid' : 'bad');
  const details = [];
  theoryResults.forEach((r, i) => {
    const suggestion = r.suggestion || (!r.passed ? 'Раскройте определение, суть и добавьте конкретный пример по теме вопроса.' : '');
    details.push(`<div class="detail ${r.passed ? 'good':'bad'}">${r.passed ? '✅':'❌'} Вопрос ${i+1}: ${esc(r.feedback || '')}${suggestion ? `<span class="small">${esc(suggestion)}</span>`:''}</div>`);
  });
  if (practicalResult) {
    const suggestion = practicalResult.suggestion || (!practicalResult.passed ? 'Добавьте решение/код/пошаговые действия и итоговый результат.' : '');
    details.push(`<div class="detail ${practicalResult.passed ? 'good':'bad'}">${practicalResult.passed ? '✅':'❌'} Практика: ${esc(practicalResult.feedback || '')}${suggestion ? `<span class="small">${esc(suggestion)}</span>`:''}</div>`);
  }
  const nextLabel = (state.mode === 'all' && state.queue.length === 0) ? 'Показать итоги' : 'Следующий билет';
  $('ticketResult').innerHTML = `
    <div class="result-box ${boxClass}">
      <div class="result-grade">Оценка: ${g.grade}</div>
      <div class="result-text">${esc(g.text || '')}</div>
      <div class="result-details">${details.join('')}</div>
      <div class="detail"><span class="small">Источник проверки: ${esc(source === 'AI' ? 'онлайн-ИИ' : source)}. Формулировка проверки может отличаться, но оценка выставляется по заданным критериям (5/4/3).</span></div>
      <div class="result-actions">
        <button class="primary-btn" id="nextTicketBtn">${nextLabel}</button>
        <button class="ghost-btn" id="toResultsBtn">Итоги</button>
      </div>
    </div>`;
  $('nextTicketBtn').onclick = nextTicket;
  $('toResultsBtn').onclick = showResults;
}

function skipTicket(){
  if (!state.currentTicket) return;
  if (!confirm('Пропустить этот билет без оценки?')) return;
  if (state.mode === 'repeat') state.queue.push(state.currentTicket);
  nextTicket();
}

// ---------- Test mode ----------
function nextTestQuestion(){
  if (!state.queue.length) {
    const bank = (state.testBank || []).map(q => ({...q, options:[...q.options]}));
    shuffle(bank);
    state.queue = bank.map(q => ({...q, options:[...q.options]}));
  }
  state.currentTest = state.queue.shift();
  renderTestQuestion();
}

function renderTestQuestion(){
  const item = state.currentTest;
  if (!item) return;
  const total = (state.testBank||[]).length;
  const done = state.answeredCount;
  $('testBadge').textContent = `Вопрос ${done + 1} из ${total}`;
  $('testProgress').textContent = `Отвечено: ${done} | Верных: ${state.correctCount} | В базе: ${total}`;
  $('testQuestion').textContent = item.question;
  const root = $('testOptions');
  root.innerHTML = '';
  const letters = ['A','B','C','D','E','F'];
  item.options.forEach((opt, idx) => {
    const btn = document.createElement('button');
    btn.className = 'option-btn';
    btn.textContent = `${letters[idx]}. ${opt}`;
    btn.onclick = () => answerTest(idx);
    root.appendChild(btn);
  });
  $('testFeedback').innerHTML = '';
  $('nextTestBtn').disabled = true;
}

function answerTest(choiceIndex){
  const item = state.currentTest;
  if (!item) return;
  const buttons = Array.from(document.querySelectorAll('.option-btn'));
  if (buttons.some(b => b.disabled)) return;
  const correct = Number(item.answer_index);
  const letters = ['A','B','C','D','E','F'];
  state.answeredCount += 1;
  const isCorrect = choiceIndex === correct;
  if (isCorrect) state.correctCount += 1;
  state.history.push({ label: `Тест: ${item.question.slice(0, 52)}${item.question.length>52?'…':''}`, grade: null, ok: isCorrect });
  updateStats();

  buttons.forEach((btn, i) => {
    btn.disabled = true;
    btn.classList.remove('correct','wrong','neutral');
    if (i === correct) btn.classList.add('correct');
    else if (i === choiceIndex) btn.classList.add('wrong');
    else btn.classList.add('neutral');
  });

  if (isCorrect) {
    $('testFeedback').innerHTML = `
      <div class="feedback-box good">
        <div class="feedback-title">Верно</div>
        <div>Правильный ответ: <strong>${letters[correct]}. ${esc(item.options[correct])}</strong></div>
      </div>`;
    launchConfetti();
  } else {
    $('testFeedback').innerHTML = `
      <div class="feedback-box bad">
        <div class="feedback-title">Неверно</div>
        <div>Правильный ответ: <strong>${letters[correct]}. ${esc(item.options[correct])}</strong></div>
      </div>`;
  }
  $('nextTestBtn').disabled = false;
}

// ---------- Results ----------
function showResults(){
  showScreen('results');
  setHeader('Итоги сессии', 'Результат вашей тренировки по дисциплине.');
  $('resultsSubtitle').textContent = state.currentDiscipline ? `Дисциплина: ${state.currentDiscipline}` : 'Когда вы начнёте отвечать, здесь появится статистика.';
  $('sumAnswered').textContent = String(state.answeredCount);
  $('sumCorrect').textContent = String(state.correctCount);
  const graded = state.history.filter(h => typeof h.grade === 'number');
  $('sumAvg').textContent = graded.length ? (graded.reduce((a,b)=>a+b.grade,0)/graded.length).toFixed(2) : '—';
  const root = $('historyList');
  root.innerHTML = '';
  if (!state.history.length) {
    root.classList.add('empty');
    root.textContent = 'Пока нет ответов.';
  } else {
    root.classList.remove('empty');
    state.history.slice().reverse().forEach(h => {
      const div = document.createElement('div');
      div.className = 'history-item';
      if (typeof h.grade === 'number') div.textContent = `${h.label} — оценка ${h.grade}`;
      else div.textContent = `${h.label} — ${h.ok ? 'верно' : 'неверно'}`;
      root.appendChild(div);
    });
  }
  updateStats();
}

// ---------- Confetti ----------
function launchConfetti(){
  const canvas = $('confettiCanvas');
  const ctx = canvas.getContext('2d');
  const dpr = window.devicePixelRatio || 1;
  const w = window.innerWidth, h = window.innerHeight;
  canvas.width = Math.floor(w * dpr); canvas.height = Math.floor(h * dpr);
  canvas.style.width = w + 'px'; canvas.style.height = h + 'px';
  ctx.setTransform(dpr,0,0,dpr,0,0);
  const colors = ['#E7C88F','#DCCFAE','#9BC7A3','#E7A8A1','#F5F2EB','#B9D8BF','#C9BA95','#D8A7B1','#A9C7A1','#F0D9A8'];
  const pieces = Array.from({length: 160}, () => ({
    x: Math.random()*w,
    y: -20 - Math.random()*h*0.4,
    vx: (Math.random()-0.5)*5,
    vy: 2 + Math.random()*4,
    g: 0.05 + Math.random()*0.12,
    s: 6 + Math.random()*8,
    r: Math.random()*Math.PI*2,
    vr: (Math.random()-0.5)*0.2,
    color: colors[Math.floor(Math.random()*colors.length)],
    shape: Math.random() > 0.5 ? 'rect' : 'circle'
  }));
  let start = null;
  function frame(ts){
    if (!start) start = ts;
    const elapsed = ts - start;
    ctx.clearRect(0,0,w,h);
    pieces.forEach(p => {
      p.vy += p.g; p.x += p.vx; p.y += p.vy; p.r += p.vr; p.vx *= 0.995;
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.r); ctx.fillStyle = p.color;
      if (p.shape === 'rect') ctx.fillRect(-p.s/2, -p.s/2, p.s, p.s*0.6);
      else { ctx.beginPath(); ctx.arc(0,0,p.s*0.35,0,Math.PI*2); ctx.fill(); }
      ctx.restore();
    });
    if (elapsed < 1800) requestAnimationFrame(frame);
    else ctx.clearRect(0,0,w,h);
  }
  requestAnimationFrame(frame);
}

// ---------- Data loading ----------
async function loadData(){
  const [ticketsRes, testsRes] = await Promise.all([
    fetch('tickets.json'),
    fetch('tests.json')
  ]);
  if (!ticketsRes.ok) throw new Error('Не удалось загрузить tickets.json');
  if (!testsRes.ok) throw new Error('Не удалось загрузить tests.json');
  const rawTickets = await ticketsRes.json();
  const rawTests = await testsRes.json();

  const ticketsByDisc = {};
  for (const [key, tickets] of Object.entries(rawTickets)) {
    const name = DISCIPLINE_NAMES[key] || key;
    ticketsByDisc[name] = (tickets || []).map(t => ({
      number: t.number,
      questions: (t.questions || []).map(q => String(q).trim()).filter(Boolean),
      practical: String(t.practical || '').trim()
    })).sort((a,b)=>a.number-b.number);
  }
  const testsByDisc = {};
  for (const [key, items] of Object.entries(rawTests)) {
    const name = DISCIPLINE_NAMES[key] || key;
    testsByDisc[name] = (items || []).filter(it => it && it.question && Array.isArray(it.options) && it.options.length >= 2 && typeof it.answer_index === 'number')
      .map(it => ({question: String(it.question).trim(), options: it.options.map(o=>String(o).trim()), answer_index: Number(it.answer_index)}));
  }
  state.ticketsByDisc = ticketsByDisc;
  state.testsByDisc = testsByDisc;
  state.disciplines = Object.keys(ticketsByDisc);
}

function setAiStatus(text, kind='warn') {
  const el = $('aiStatus');
  if (!el) return;
  el.textContent = text;
  el.className = 'stat-v ' + (kind === 'ok' ? 'ai-status-ok' : kind === 'bad' ? 'ai-status-bad' : 'ai-status-warn');
}

async function checkAIHealth() {
  const cfg = window.QUIZ_CONFIG || {};
  const url = cfg.aiHealthUrl || cfg.aiApiUrl || '/api/health';
  try {
    const res = await fetch(url, { method: 'GET' });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const data = await res.json().catch(() => ({}));
    state.aiAvailable = !!data.ok;
    if (state.aiAvailable) setAiStatus('онлайн', 'ok');
    else setAiStatus('не настроен', 'warn');
  } catch (e) {
    state.aiAvailable = false;
    setAiStatus('офлайн / не подключен', 'bad');
  }
}

function bindUI(){
  const toggle = $('mobileMenuToggle');
  const panels = $('sidebarPanels');
  if (toggle && panels) {
    toggle.addEventListener('click', () => {
      const open = panels.classList.toggle('open');
      toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
      toggle.textContent = open ? 'Закрыть' : 'Меню';
    });
  }
  document.querySelectorAll('.nav-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const nav = btn.dataset.nav;
      if (nav === 'home') showScreen('home');
      else if (nav === 'results') showResults();
      else if (nav === 'practice') {
        if (state.mode === 'test' && state.currentTest) showTest();
        else if ((state.mode === 'all' || state.mode === 'repeat') && state.currentTicket) showPractice();
        else showScreen('home');
      }
      if (window.innerWidth <= 860 && panels && toggle) { panels.classList.remove('open'); toggle.setAttribute('aria-expanded','false'); toggle.textContent='Меню'; }
    });
  });
  $('startBtn').addEventListener('click', startSession);
  $('checkTicketBtn').addEventListener('click', checkTicket);
  $('skipTicketBtn').addEventListener('click', skipTicket);
  $('nextTestBtn').addEventListener('click', nextTestQuestion);
  $('backHomeFromPractice').addEventListener('click', () => showScreen('home'));
  $('backHomeFromTest').addEventListener('click', () => showScreen('home'));
  $('resultsHomeBtn').addEventListener('click', () => showScreen('home'));
  $('restartBtn').addEventListener('click', () => { showScreen('home'); });
}

async function main(){
  bindUI();
  checkAIHealth();
  try {
    await loadData();
    renderDisciplines();
    updateStats();
  } catch (e) {
    console.error(e);
    const root = $('disciplineList');
    root.innerHTML = `<div class="history-item">Ошибка загрузки данных: ${esc(e.message)}<br><br>Если вы открыли файл напрямую, запустите локальный сервер (см. README в папке web).</div>`;
  }
}

main();
