const test = require('node:test');
const assert = require('node:assert/strict');
const { explainCode } = require('../controllers/chatController');

const makeResponse = () => ({
  statusCode: 200,
  status(code) { this.statusCode = code; return this; },
  json(body) { this.body = body; return this; },
});

test('explainCode rejects empty code', async () => {
  const res = makeResponse();
  await explainCode({ body: { language: 'javascript', code: '   ' } }, res);
  assert.equal(res.statusCode, 400);
});

test('explainCode returns a peer review explanation focusing on pinned line', async () => {
  const previousKey = process.env.GEMINI_API_KEY;
  process.env.GEMINI_API_KEY = '';
  try {
    const res = makeResponse();
    await explainCode({
      body: {
        language: 'javascript',
        code: 'const x = 1;\nconsole.log(y);',
        output: 'ReferenceError: y is not defined',
        pinnedLine: 2,
      },
    }, res);
    assert.equal(res.statusCode, 200);
    assert.equal(res.body.pinnedLine, 2);
    assert.match(res.body.explanation, /Line 2/);
    assert.match(res.body.explanation, /ReferenceError/);
  } finally {
    process.env.GEMINI_API_KEY = previousKey;
  }
});
