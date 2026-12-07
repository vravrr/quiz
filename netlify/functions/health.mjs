const headers = {
  'Content-Type': 'application/json; charset=utf-8',
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
};

export default async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers });
  }

  const ownKey = (process.env.QUIZ_AI_API_KEY || '').trim();
  const gatewayKey = (process.env.OPENAI_API_KEY || '').trim();
  const model = (process.env.QUIZ_AI_MODEL || 'gpt-4.1-mini').trim();
  const provider = ownKey ? 'custom' : gatewayKey ? 'netlify-ai-gateway' : 'none';
  return new Response(
    JSON.stringify({ ok: Boolean(ownKey || gatewayKey), model, provider, mode: 'online-ai' }),
    { status: 200, headers },
  );
};
