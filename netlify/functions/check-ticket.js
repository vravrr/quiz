const headers = {
  'Content-Type': 'application/json; charset=utf-8',
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
};

function json(statusCode, obj) {
  return { statusCode, headers, body: JSON.stringify(obj) };
}

function extractJsonObject(text) {
  const raw = String(text || '').trim();
  if (!raw) throw new Error('Пустой ответ ИИ');
  try { return JSON.parse(raw); } catch (_) {}
  const m = raw.match(/\{[\s\S]*\}/);
  if (m) return JSON.parse(m[0]);
  throw new Error('ИИ вернул не JSON');
}

function normalizeResult(result, questions, practicalPresent, practicalTask = '') {
  let grade = Number(result?.grade ?? 2);
  if (![2, 3, 4, 5].includes(grade)) grade = 2;
  const tr = Array.isArray(result?.theory_results) ? result.theory_results : [];
  const normTr = questions.map((q, i) => {
    const item = (tr[i] && typeof tr[i] === 'object') ? tr[i] : {};
    return {
      passed: Boolean(item.passed),
      feedback: String(item.feedback || (item.passed ? 'Ответ засчитан.' : 'Ответ неполный.')),
      suggestion: String(item.suggestion || ''),
      question: q,
    };
  });
  let pr = null;
  if (practicalPresent) {
    const pri = (result?.practical_result && typeof result.practical_result === 'object') ? result.practical_result : {};
    pr = {
      passed: Boolean(pri.passed),
      feedback: String(pri.feedback || (pri.passed ? 'Практика засчитана.' : 'Практика неполная.')),
      suggestion: String(pri.suggestion || ''),
      task: practicalTask,
    };
  }

  const passedTheory = normTr.filter(r => r.passed).length;
  const practicalOk = Boolean(pr && pr.passed);
  let safe = 2;
  if (passedTheory >= 2 && practicalOk) safe = 5;
  else if (passedTheory >= 2) safe = 4;
  else if (passedTheory >= 1) safe = 3;
  if (!practicalPresent && passedTheory >= 2) safe = 4;

  let gradeText = String(result?.grade_text || '').trim();
  if (!gradeText) {
    gradeText = {
      5: 'Отлично! Даны два развернутых теоретических ответа (с примерами) и решена практическая часть.',
      4: 'Хорошо. Два теоретических ответа раскрыты развернуто, с примерами.',
      3: 'Удовлетворительно. Засчитан один развернутый теоретический ответ с примером.',
      2: 'Пока не засчитано. Нужен хотя бы один развернутый теоретический ответ с примером.',
    }[safe];
  }
  if (!practicalPresent && passedTheory >= 2 && !gradeText.toLowerCase().includes('нет практической')) {
    gradeText += ' (В этом билете нет практической части, поэтому максимум по критериям — 4.)';
  }
  return { grade: safe, grade_text: gradeText, theory_results: normTr, practical_result: pr };
}

async function callAiCheck(payload) {
  const apiKey = (process.env.QUIZ_AI_API_KEY || '').trim();
  if (!apiKey) throw new Error('ИИ не настроен на сервере: добавьте переменную окружения QUIZ_AI_API_KEY в Netlify.');
  const baseUrl = (process.env.QUIZ_AI_BASE_URL || 'https://api.openai.com/v1').trim().replace(/\/$/, '');
  const model = (process.env.QUIZ_AI_MODEL || 'gpt-4.1-mini').trim();

  const discipline = payload?.discipline || '';
  const ticketNumber = payload?.ticket_number;
  const questions = Array.isArray(payload?.questions) ? payload.questions.map(q => String(q)) : [];
  const answers = Array.isArray(payload?.answers) ? payload.answers : [];
  const practicalTask = String(payload?.practical || '').trim();
  const practicalAnswer = String(payload?.practicalAnswer || '').trim();
  const hasPractical = Boolean(practicalTask);

  const reqPayload = {
    discipline,
    ticket_number: ticketNumber,
    questions: questions.map((q, i) => {
      const a = answers[i];
      const answer = (a && typeof a === 'object') ? String(a.answer || '') : String(a || '');
      return { question: q, answer };
    }),
    practical: { task: practicalTask, answer: practicalAnswer, present: hasPractical },
    grading_rules: {
      '5': 'Два теоретических вопроса раскрыты развернуто, с примером, и практическая часть решена полностью.',
      '4': 'Два теоретических вопроса раскрыты развернуто, с примером.',
      '3': 'Только один теоретический вопрос раскрыт развернуто, с примером.',
      '2': 'Ни один теоретический вопрос не раскрыт достаточно развернуто с примером.'
    }
  };

  const system = 'Ты строгий, но справедливый преподаватель. Проверяй ответы студента по экзаменационному билету. Оценивай ТОЛЬКО по переданным правилам. Ответ должен быть актуальным, точным и проверяемым: если ответ неполный/неточный — прямо укажи, что исправить. Не выдумывай факты сверх вопроса. Верни СТРОГО JSON без markdown.';
  const user = `Проверь билет и верни JSON вида:\n{\n  "grade": 2|3|4|5,\n  "grade_text": "краткое объяснение оценки",\n  "theory_results": [{"passed": true/false, "feedback": "...", "suggestion": "..."}],\n  "practical_result": {"passed": true/false, "feedback": "...", "suggestion": "..."} | null\n}\nТребования: theory_results длиной ровно по числу теоретических вопросов. passed=true только если ответ развернутый и содержит уместный пример. Если практики нет, practical_result=null. Для неполных ответов дай конкретную suggestion.\n\nДАННЫЕ:\n${JSON.stringify(reqPayload)}`;

  const response = await fetch(`${baseUrl}/chat/completions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model,
      temperature: 0.2,
      messages: [
        { role: 'system', content: system },
        { role: 'user', content: user },
      ],
      response_format: { type: 'json_object' },
    }),
  });

  const raw = await response.text();
  if (!response.ok) {
    throw new Error(`Ошибка API ИИ (${response.status}): ${raw.slice(0, 500)}`);
  }
  const data = JSON.parse(raw);
  const content = data?.choices?.[0]?.message?.content || '';
  const result = extractJsonObject(content);
  return normalizeResult(result, questions, hasPractical, practicalTask);
}

exports.handler = async (event) => {
  if (event.httpMethod === 'OPTIONS') {
    return { statusCode: 204, headers, body: '' };
  }
  if (event.httpMethod !== 'POST') {
    return json(405, { ok: false, error: 'Method not allowed' });
  }
  try {
    const payload = JSON.parse(event.body || '{}');
    const result = await callAiCheck(payload);
    return json(200, { ok: true, result });
  } catch (e) {
    return json(500, { ok: false, error: String(e?.message || e) });
  }
};
