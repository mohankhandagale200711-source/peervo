const test = require('node:test');
const assert = require('node:assert/strict');
const { allParticipantsHaveRead } = require('../utils/markChatMessagesRead');

test('a group message stays unread until every recipient has read it', () => {
  const participants = ['sender', 'one', 'two'];
  assert.equal(allParticipantsHaveRead({ senderId: 'sender', readBy: ['one'] }, participants), false);
  assert.equal(allParticipantsHaveRead({ senderId: 'sender', readBy: ['one', 'two'] }, participants), true);
});

test('a direct message is read once its recipient reads it', () => {
  assert.equal(allParticipantsHaveRead({ senderId: 'sender', readBy: ['recipient'] }, ['sender', 'recipient']), true);
  assert.equal(allParticipantsHaveRead({ senderId: 'sender' }, ['sender', 'recipient']), false);
});

test('populated participant and sender objects are normalized for read receipt checks', () => {
  const sender = { _id: 'sender' };
  const one = { _id: 'one' };
  const two = { _id: 'two' };
  assert.equal(
    allParticipantsHaveRead({ senderId: sender, readBy: [{ _id: 'one' }] }, [sender, one, two]),
    false
  );
  assert.equal(
    allParticipantsHaveRead({ senderId: sender, readBy: [{ _id: 'one' }, { _id: 'two' }] }, [sender, one, two]),
    true
  );
});
