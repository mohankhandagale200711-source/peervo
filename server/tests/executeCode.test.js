const test = require('node:test');
const assert = require('node:assert/strict');
const { executeCode } = require('../controllers/chatController');

const makeResponse = () => ({
  statusCode: 200,
  status(code) { this.statusCode = code; return this; },
  json(body) { this.body = body; return this; },
});

test('executeCode runs TypeScript locally when Node supports type stripping', async () => {
  const res = makeResponse();
  await executeCode({
    body: {
      language: 'typescript',
      code: 'const n: number = 21 * 2;\nconsole.log("TS_OK", n);',
    },
  }, res);
  assert.equal(res.statusCode, 200);
  assert.equal(res.body.isError, false);
  assert.match(res.body.output, /TS_OK 42/);
});

test('executeCode runs Python locally with stdin', async () => {
  const res = makeResponse();
  await executeCode({
    body: {
      language: 'python',
      code: 'val = input().strip()\nprint("PY_OK", int(val) + 1)',
      stdin: '41\n',
    },
  }, res);
  assert.equal(res.statusCode, 200);
  assert.equal(res.body.isError, false);
  assert.match(res.body.output, /PY_OK 42/);
});

test('executeCode runs SQL queries locally via SQLite', async () => {
  const res = makeResponse();
  await executeCode({
    body: {
      language: 'sql',
      code: 'CREATE TABLE Students (id INT, name TEXT);\nINSERT INTO Students VALUES (1, "Alice");\nSELECT name FROM Students;',
    },
  }, res);
  assert.equal(res.statusCode, 200);
  assert.equal(res.body.isError, false);
  assert.match(res.body.output, /Alice/);
});
