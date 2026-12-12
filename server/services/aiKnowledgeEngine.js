/**
 * Official Peervo AI Engine - Powered by Google Gemini Flash
 */

const getAiAnswer = async (userPrompt) => {
  const prompt = (userPrompt || '').trim();
  if (!prompt) return 'Please ask a question!';

  const geminiApiKey = (process.env.GEMINI_API_KEY || '').trim();

  // 1. Direct REST Call to Official Gemini API
  if (geminiApiKey) {
    const models = ['gemini-3.8-flash', 'gemini-3.7-flash', 'gemini-3.6-flash', 'gemini-3.5-flash', 'gemini-2.0-flash'];
    const systemPrompt = 'You are Peervo AI, an expert, brilliant, and friendly AI tutor for computer science, engineering, coding, math, general knowledge, career preparation, and academic studies. Always provide accurate, structured, complete answers with clean markdown headings, explanations, and well-formatted code blocks with comments.';
    const fullPrompt = `${systemPrompt}\n\nUser Question: ${prompt}`;

    for (const model of models) {
      try {
        const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${geminiApiKey}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ parts: [{ text: fullPrompt }] }],
          }),
          signal: AbortSignal.timeout(20000),
        });

        const data = await res.json();
        if (!res.ok) {
          console.warn(`Gemini (${model}) HTTP ${res.status}: ${data?.error?.message || 'Request failed'}`);
          continue;
        }

        const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
        if (text && text.trim()) {
          return text.trim();
        }
      } catch (err) {
        console.warn(`Gemini (${model}) error:`, err.message);
      }
    }
  } else {
    console.warn('Peervo AI: GEMINI_API_KEY is not configured; returning fallback response.');
  }

  // 2. Fallback response if key is missing or Gemini API is unavailable
  return `### 🤖 Peervo AI (Offline Fallback)

Live AI responses require \`GEMINI_API_KEY\` to be configured on the backend server.

In the meantime, for **"${prompt}"**:
1. Break the problem into smaller inputs, core logic, and edge cases.
2. Verify variable types, boundary conditions, and error handling.
3. Test small examples in the **Code Playground** before integrating.`;
};

module.exports = { getAiAnswer };
