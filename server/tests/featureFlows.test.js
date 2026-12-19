const test = require('node:test');
const assert = require('node:assert/strict');
const { pageOptions, pageResult } = require('../utils/pagination');
const { getStats } = require('../controllers/statsController');
const { createComment } = require('../controllers/commentController');
const { changeMessage } = require('../controllers/messageActions');
const Project = require('../models/Project');
const Note = require('../models/Note');
const User = require('../models/User');
const Comment = require('../models/Comment');
const Message = require('../models/Message');
const Chat = require('../models/Chat');

const response = () => ({ code: 200, status(code) { this.code = code; return this; }, json(body) { this.body = body; return this; } });
const id = '507f1f77bcf86cd799439011';
const other = '507f1f77bcf86cd799439012';

test('pagination returns one extra result as a next-page signal', () => {
  const options = pageOptions({ page: '2', limit: '2' });
  assert.equal(options.skip, 2);
  assert.deepEqual(pageResult([1, 2, 3], options), { items: [1, 2], page: 2, hasMore: true });
  assert.equal(pageOptions({}), null);
  assert.equal(pageOptions({ page: '-1', limit: '999' }).limit, 100);
});

test('campus stats return live model counts', async (t) => {
  t.mock.method(Project, 'countDocuments', async () => 7);
  t.mock.method(Note, 'countDocuments', async () => 4);
  t.mock.method(User, 'countDocuments', async () => 12);
  const res = response();
  await getStats({}, res);
  assert.deepEqual(res.body, { projects: 7, notes: 4, students: 12 });
});

test('comments can be posted to a project', async (t) => {
  t.mock.method(Project, 'findById', async () => ({ owner: id }));
  const created = { _id: other, text: 'Useful project', populate: async function () { return this; } };
  t.mock.method(Comment, 'create', async (data) => {
    assert.equal(data.itemType, 'project');
    assert.equal(data.text, 'Useful project');
    return created;
  });
  const res = response();
  await createComment({ params: { type: 'project', id }, body: { text: ' Useful project ' }, user: { _id: id } }, res);
  assert.equal(res.code, 201);
  assert.equal(res.body._id, other);
});

test('editing a message returns the saved text and latest preview', async (t) => {
  const message = { _id: id, chatId: other, text: 'Before', save: async () => {}, populate: async function () { return this; } };
  t.mock.method(Message, 'findOne', (query) => query.senderId ? Promise.resolve(message) : { sort: async () => message });
  t.mock.method(Chat, 'findById', async () => ({ _id: other, participants: [id] }));
  const res = response();
  await changeMessage({ method: 'PUT', params: { id }, body: { text: 'After' }, user: { _id: id }, app: { get: () => null } }, res);
  assert.equal(res.body.message.text, 'After');
  assert.ok(res.body.message.editedAt);
});
