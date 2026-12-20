const test = require('node:test');
const assert = require('node:assert/strict');

test('call signals match the active conversation and support older servers', async () => {
  const { matchesCallChat } = await import('../../client/src/utils/callIceBuffer.js');
  assert.equal(matchesCallChat({ chatId: 'first' }, 'first'), true);
  assert.equal(matchesCallChat({ chatId: 'second' }, 'first'), false);
  assert.equal(matchesCallChat({ chatId: 'first' }, null), false);
  assert.equal(matchesCallChat({ candidate: 'legacy' }, 'first'), true);
});

test('notification refresh retains arrivals during the request without duplicates', async () => {
  const { mergeNotificationArrivals } = await import('../../client/src/utils/notificationResults.js');
  const previous = [{ _id: 'new' }, { _id: 'old' }];
  const fetched = [{ _id: 'new' }, { _id: 'old', read: true }];
  assert.deepEqual(mergeNotificationArrivals(previous, fetched, new Set(['new'])), [
    { _id: 'new' }, { _id: 'old', read: true },
  ]);
  assert.deepEqual(mergeNotificationArrivals(previous, fetched, new Set()), fetched);
});
