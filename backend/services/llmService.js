/**
 * Optional LLM integration service.
 * Keeps API keys strictly server-side in environment variables.
 * Falls back cleanly to deterministic mode when no API key is configured.
 */

const isLlmConfigured = () => {
  const provider = (process.env.LLM_PROVIDER || 'none').toLowerCase();
  if (provider === 'openai' && process.env.OPENAI_API_KEY) return 'openai';
  if (provider === 'gemini' && process.env.GEMINI_API_KEY) return 'gemini';
  if (process.env.OPENAI_API_KEY && provider === 'none') return 'openai';
  if (process.env.GEMINI_API_KEY && provider === 'none') return 'gemini';
  return null;
};

const callOpenAI = async ({ systemPrompt, userPrompt, jsonMode = false }) => {
  const model = process.env.OPENAI_MODEL || 'gpt-4o-mini';
  const body = {
    model,
    temperature: 0.2,
    messages: [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userPrompt },
    ],
  };
  if (jsonMode) {
    body.response_format = { type: 'json_object' };
  }

  const res = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${process.env.OPENAI_API_KEY}`,
    },
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`OpenAI API error (${res.status}): ${errText}`);
  }
  const data = await res.json();
  return data.choices?.[0]?.message?.content || '';
};

const callGemini = async ({ systemPrompt, userPrompt, jsonMode = false }) => {
  const model = process.env.GEMINI_MODEL || 'gemini-2.0-flash';
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${process.env.GEMINI_API_KEY}`;

  const body = {
    systemInstruction: { parts: [{ text: systemPrompt }] },
    contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
    generationConfig: {
      temperature: 0.2,
      ...(jsonMode ? { responseMimeType: 'application/json' } : {}),
    },
  };

  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Gemini API error (${res.status}): ${errText}`);
  }
  const data = await res.json();
  return data.candidates?.[0]?.content?.parts?.[0]?.text || '';
};

const generateLlmResponse = async ({ systemPrompt, userPrompt, jsonMode = false }) => {
  const provider = isLlmConfigured();
  if (!provider) {
    return { available: false, provider: 'deterministic-demo', content: null };
  }

  try {
    const raw =
      provider === 'openai'
        ? await callOpenAI({ systemPrompt, userPrompt, jsonMode })
        : await callGemini({ systemPrompt, userPrompt, jsonMode });

    if (jsonMode) {
      try {
        return { available: true, provider, content: JSON.parse(raw) };
      } catch {
        const cleaned = raw.replace(/```json|```/g, '').trim();
        return { available: true, provider, content: JSON.parse(cleaned) };
      }
    }
    return { available: true, provider, content: raw };
  } catch (err) {
    console.warn(`[VendorIQ LLM] Fallback to deterministic mode (${err.message})`);
    return { available: false, provider: 'deterministic-demo', content: null, error: err.message };
  }
};

module.exports = { isLlmConfigured, generateLlmResponse };
