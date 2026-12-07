#!/usr/bin/env python3
# Local/static-host companion server for the web version.
# Serves the web folder and provides /api/check-ticket for ONLINE AI grading.

import json
import os
import re
import urllib.request
import urllib.error
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent
CONFIG_PATH = BASE_DIR / 'ai_config.json'


def load_config():
    cfg = {
        'base_url': os.environ.get('QUIZ_AI_BASE_URL', '').strip(),
        'api_key': os.environ.get('QUIZ_AI_API_KEY', '').strip(),
        'model': os.environ.get('QUIZ_AI_MODEL', '').strip(),
    }
    if CONFIG_PATH.exists():
        try:
            file_cfg = json.loads(CONFIG_PATH.read_text(encoding='utf-8'))
            for k in ('base_url', 'api_key', 'model'):
                if not cfg.get(k) and str(file_cfg.get(k, '')).strip():
                    cfg[k] = str(file_cfg.get(k)).strip()
        except Exception:
            pass
    if not cfg['base_url']:
        cfg['base_url'] = 'https://api.openai.com/v1'
    if not cfg['model']:
        cfg['model'] = 'gpt-4.1-mini'
    return cfg


def extract_json_object(text):
    text = (text or '').strip()
    if not text:
        raise ValueError('Пустой ответ ИИ')
    try:
        return json.loads(text)
    except Exception:
        pass
    m = re.search(r'\{.*\}', text, flags=re.S)
    if m:
        return json.loads(m.group(0))
    raise ValueError('ИИ вернул не JSON')


def normalize_result(result, questions, practical_present, practical_task=''):
    grade = int(result.get('grade', 2))
    if grade not in (2,3,4,5):
        grade = 2
    tr = result.get('theory_results') or []
    norm_tr = []
    for i, q in enumerate(questions):
        item = tr[i] if i < len(tr) and isinstance(tr[i], dict) else {}
        norm_tr.append({
            'passed': bool(item.get('passed')),
            'feedback': str(item.get('feedback') or ('Ответ засчитан.' if item.get('passed') else 'Ответ неполный.')),
            'suggestion': str(item.get('suggestion') or ''),
            'question': q,
        })
    pr = None
    if practical_present:
        pri = result.get('practical_result') if isinstance(result.get('practical_result'), dict) else {}
        pr = {
            'passed': bool(pri.get('passed')),
            'feedback': str(pri.get('feedback') or ('Практика засчитана.' if pri.get('passed') else 'Практика неполная.')),
            'suggestion': str(pri.get('suggestion') or ''),
            'task': practical_task,
        }
    passed_theory = sum(1 for r in norm_tr if r['passed'])
    practical_ok = bool(pr and pr['passed'])
    if passed_theory >= 2 and practical_ok:
        safe = 5
    elif passed_theory >= 2:
        safe = 4
    elif passed_theory >= 1:
        safe = 3
    else:
        safe = 2
    if not practical_present and passed_theory >= 2:
        safe = 4
    grade = safe
    grade_text = str(result.get('grade_text') or '').strip() or {
        5: 'Отлично! Даны два развернутых теоретических ответа (с примерами) и решена практическая часть.',
        4: 'Хорошо. Два теоретических ответа раскрыты развернуто, с примерами.',
        3: 'Удовлетворительно. Засчитан один развернутый теоретический ответ с примером.',
        2: 'Пока не засчитано. Нужен хотя бы один развернутый теоретический ответ с примером.',
    }[grade]
    if not practical_present and passed_theory >= 2 and 'нет практической' not in grade_text.lower():
        grade_text += ' (В этом билете нет практической части, поэтому максимум по критериям — 4.)'
    return {'grade': grade, 'grade_text': grade_text, 'theory_results': norm_tr, 'practical_result': pr}


def call_ai_check(payload):
    cfg = load_config()
    api_key = cfg.get('api_key', '').strip()
    if not api_key:
        raise RuntimeError('ИИ не настроен на сервере: задайте QUIZ_AI_API_KEY или web/ai_config.json')
    base_url = (cfg.get('base_url') or 'https://api.openai.com/v1').rstrip('/')
    model = cfg.get('model') or 'gpt-4.1-mini'

    discipline = payload.get('discipline') or ''
    ticket_number = payload.get('ticket_number')
    questions = payload.get('questions') or []
    answers = payload.get('answers') or []
    practical_task = (payload.get('practical') or '').strip()
    practical_answer = (payload.get('practicalAnswer') or '').strip()
    has_practical = bool(practical_task)

    req_payload = {
        'discipline': discipline,
        'ticket_number': ticket_number,
        'questions': [
            {'question': (q if isinstance(q, str) else str(q)), 'answer': (answers[i].get('answer','') if i < len(answers) and isinstance(answers[i], dict) else (answers[i] if i < len(answers) else ''))}
            for i, q in enumerate(questions)
        ],
        'practical': {'task': practical_task, 'answer': practical_answer, 'present': has_practical},
        'grading_rules': {
            '5': 'Два теоретических вопроса раскрыты развернуто, с примером, и практическая часть решена полностью.',
            '4': 'Два теоретических вопроса раскрыты развернуто, с примером.',
            '3': 'Только один теоретический вопрос раскрыт развернуто, с примером.',
            '2': 'Ни один теоретический вопрос не раскрыт достаточно развернуто с примером.'
        }
    }

    system = (
        'Ты строгий, но справедливый преподаватель. Проверяй ответы студента по экзаменационному билету. '
        'Оценивай ТОЛЬКО по переданным правилам. Ответ должен быть актуальным, точным и проверяемым: '
        'если ответ неполный/неточный — прямо укажи, что исправить. '
        'Не выдумывай факты сверх вопроса. Верни СТРОГО JSON без markdown.'
    )
    user = (
        'Проверь билет и верни JSON вида:\n'
        '{\n'
        '  "grade": 2|3|4|5,\n'
        '  "grade_text": "краткое объяснение оценки",\n'
        '  "theory_results": [{"passed": true/false, "feedback": "...", "suggestion": "..."}],\n'
        '  "practical_result": {"passed": true/false, "feedback": "...", "suggestion": "..."} | null\n'
        '}\n'
        'Требования: theory_results длиной ровно по числу теоретических вопросов. '
        'passed=true только если ответ развернутый и содержит уместный пример. '
        'Если практики нет, practical_result=null. Для неполных ответов дай конкретную suggestion.\n\n'
        f'ДАННЫЕ:\n{json.dumps(req_payload, ensure_ascii=False)}'
    )

    body = {
        'model': model,
        'temperature': 0.2,
        'messages': [
            {'role': 'system', 'content': system},
            {'role': 'user', 'content': user},
        ],
        'response_format': {'type': 'json_object'},
    }

    req = urllib.request.Request(
        base_url + '/chat/completions',
        data=json.dumps(body).encode('utf-8'),
        headers={'Content-Type': 'application/json', 'Authorization': f'Bearer {api_key}'},
        method='POST',
    )
    try:
        with urllib.request.urlopen(req, timeout=90) as resp:
            raw = resp.read().decode('utf-8', errors='replace')
    except urllib.error.HTTPError as e:
        detail = e.read().decode('utf-8', errors='replace') if hasattr(e, 'read') else str(e)
        raise RuntimeError(f'Ошибка API ИИ ({e.code}): {detail[:500]}')
    except Exception as e:
        raise RuntimeError(f'Не удалось подключиться к онлайн-ИИ: {e}')

    data = json.loads(raw)
    content = (((data.get('choices') or [{}])[0]).get('message') or {}).get('content', '')
    result = extract_json_object(content)
    normalized = normalize_result(result, questions, has_practical, practical_task)
    return normalized


class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(BASE_DIR), **kwargs)

    def _send_json(self, status, obj):
        body = json.dumps(obj, ensure_ascii=False).encode('utf-8')
        self.send_response(status)
        self.send_header('Content-Type', 'application/json; charset=utf-8')
        self.send_header('Content-Length', str(len(body)))
        self.send_header('Access-Control-Allow-Origin', '*')
        self.send_header('Access-Control-Allow-Headers', 'Content-Type, Authorization')
        self.send_header('Access-Control-Allow-Methods', 'GET, POST, OPTIONS')
        self.end_headers()
        self.wfile.write(body)

    def do_OPTIONS(self):
        self.send_response(204)
        self.send_header('Access-Control-Allow-Origin', '*')
        self.send_header('Access-Control-Allow-Headers', 'Content-Type, Authorization')
        self.send_header('Access-Control-Allow-Methods', 'GET, POST, OPTIONS')
        self.end_headers()

    def do_GET(self):
        if self.path == '/api/health':
            cfg = load_config()
            return self._send_json(200, {'ok': bool(cfg.get('api_key')), 'model': cfg.get('model'), 'mode': 'online-ai'})
        return super().do_GET()

    def do_POST(self):
        if self.path != '/api/check-ticket':
            return self._send_json(404, {'ok': False, 'error': 'Not found'})
        try:
            length = int(self.headers.get('Content-Length') or '0')
            raw = self.rfile.read(length) if length > 0 else b'{}'
            payload = json.loads(raw.decode('utf-8') or '{}')
            result = call_ai_check(payload)
            return self._send_json(200, {'ok': True, 'result': result})
        except Exception as e:
            return self._send_json(500, {'ok': False, 'error': str(e)})


def main():
    port = int(os.environ.get('PORT', '8000'))
    host = os.environ.get('HOST', '0.0.0.0')
    server = ThreadingHTTPServer((host, port), Handler)
    print(f'Quiz web server running on http://{host}:{port}')
    print('API: POST /api/check-ticket  |  GET /api/health')
    server.serve_forever()


if __name__ == '__main__':
    main()
