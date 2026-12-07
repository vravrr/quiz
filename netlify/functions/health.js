const headers = {
  'Content-Type': 'application/json; charset=utf-8',
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
};

exports.handler = async (event) => {
  if (event.httpMethod === 'OPTIONS') {
    return { statusCode: 204, headers, body: '' };
  }

  const apiKey = (process.env.QUIZ_AI_API_KEY || '').trim();
  const model = (process.env.QUIZ_AI_MODEL || 'gpt-4.1-mini').trim();
  return {
    statusCode: 200,
    headers,
    body: JSON.stringify({ ok: Boolean(apiKey), model, mode: 'online-ai' }),
  };
};
