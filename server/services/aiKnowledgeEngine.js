/**
 * Official Peervo AI Engine - Powered by Google Gemini Flash
 */

const callGemini = async (fullPrompt) => {
  const geminiApiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!geminiApiKey) return null;

  const models = ['gemini-3.5-flash-lite', 'gemini-3.8-flash'];
  for (const model of models) {
    try {
      const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${geminiApiKey}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: fullPrompt }] }],
        }),
        signal: AbortSignal.timeout(10000),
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
  return null;
};

const getAiAnswer = async (userPrompt) => {
  const prompt = (userPrompt || '').trim();
  if (!prompt) return 'Please ask a question!';

  const systemPrompt = 'You are Peervo AI, an expert, brilliant, and friendly AI tutor for computer science, engineering, coding, math, general knowledge, career preparation, and academic studies. Always provide accurate, structured, complete answers with clean markdown headings, explanations, and well-formatted code blocks with comments.';
  const aiText = await callGemini(`${systemPrompt}\n\nUser Question: ${prompt}`);
  if (aiText) return aiText;

  const hasKey = Boolean((process.env.GEMINI_API_KEY || '').trim());
  if (!hasKey) {
    console.warn('Peervo AI: GEMINI_API_KEY is not configured; returning fallback response.');
  }

  // 2. Fallback response if key is missing or Gemini API is unavailable
  return `### 🤖 Peervo AI (${hasKey ? 'Temporary Fallback' : 'Offline Fallback'})

${hasKey
    ? 'Peervo AI could not reach the Gemini service right now. Please try again in a moment.'
    : 'Live AI responses require `GEMINI_API_KEY` to be configured on the backend server.'}

In the meantime, for **"${prompt}"**:
1. Break the problem into smaller inputs, core logic, and edge cases.
2. Verify variable types, boundary conditions, and error handling.
3. Test small examples in the **Code Playground** before integrating.`;
};

const getCodeExplanation = async ({ language = 'javascript', code, output = '', pinnedLine = null, question = '' }) => {
  const lines = String(code || '').split('\n');
  const validPin = Number.isInteger(pinnedLine) && pinnedLine >= 1 && pinnedLine <= lines.length ? pinnedLine : null;
  const focusLineText = validPin ? lines[validPin - 1] : '';

  const promptParts = [
    'You are Peervo AI Tutor inside a Live Peer Code Review session.',
    'Explain clearly and concisely so students understand WHY, not just what to copy-paste.',
    `Language: ${language}`,
    validPin ? `Pinned Line ${validPin}: ${focusLineText}` : null,
    question ? `Peer Review Question: ${question}` : null,
    output ? `Latest Console / Compiler Output:\n${String(output).slice(0, 3000)}` : null,
    `Code:\n\`\`\`${language}\n${String(code).slice(0, 12000)}\n\`\`\``,
    'Provide: (1) What the code/pinned line does, (2) Why any error or bug occurs (if output shows an error), and (3) A concise hint or fix.',
  ].filter(Boolean);

  const aiText = await callGemini(promptParts.join('\n\n'));
  if (aiText) return aiText;

  const hasError = /error|exception|traceback|syntaxerror|typeerror|referenceerror|failed/i.test(output);
  const summaryLines = [
    `### Peer Review Explanation (${language})`,
    validPin ? `- **Focus (Line ${validPin}):** \`${focusLineText.trim() || '(blank line)'}\`` : `- **Lines:** ${lines.length} line(s) reviewed`,
    hasError
      ? `- **Observed Error:** \`${output.split('\n')[0].slice(0, 180)}\``
      : '- **Status:** No runtime/compiler error detected in the latest output.',
    '- **Next Step:** Check variable initialization, boundary conditions, and types around the highlighted line. Configure `GEMINI_API_KEY` on the server for full AI-generated walkthroughs.',
  ];
  return summaryLines.join('\n');
};

module.exports = { getAiAnswer, getCodeExplanation };
