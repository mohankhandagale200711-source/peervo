const Message = require('../models/Message');

function allParticipantsHaveRead(message, participants) {
  const sender = (message.senderId?._id || message.senderId)?.toString();
  const readers = new Set((message.readBy || []).map((id) => (id?._id || id)?.toString()));
  return (participants || []).every((participant) => {
    const participantId = (participant?._id || participant)?.toString();
    return participantId === sender || readers.has(participantId);
  });
}

async function markChatMessagesRead(chatId, readerId, participants) {
  const reader = readerId.toString();
  const recipients = participants.map((id) => (id?._id || id).toString());
  const filter = { chatId, senderId: { $ne: readerId } };
  await Message.updateMany(filter, { $addToSet: { readBy: readerId } });
  const seen = await Message.find({ ...filter, readBy: readerId }).select('_id senderId readBy').lean();
  const complete = seen.filter((message) => allParticipantsHaveRead(message, recipients)).map((message) => message._id);
  if (complete.length) await Message.updateMany({ _id: { $in: complete } }, { $set: { status: 'read' } });
  return complete.map((id) => id.toString());
}

module.exports = { markChatMessagesRead, allParticipantsHaveRead };
