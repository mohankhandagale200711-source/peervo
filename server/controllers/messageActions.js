const mongoose = require('mongoose');
const Message = require('../models/Message');
const Chat = require('../models/Chat');

async function changeMessage(req, res) {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) return res.status(400).json({ message: 'Invalid message.' });
    const message = await Message.findOne({ _id: req.params.id, senderId: req.user._id });
    if (!message) return res.status(404).json({ message: 'Message not found.' });
    const chat = await Chat.findById(message.chatId);
    if (!chat) return res.status(404).json({ message: 'Conversation not found.' });
    const chatId = chat._id.toString();
    let event, payload;
    if (req.method === 'DELETE') {
      await message.deleteOne();
      const lastMessage = await Message.findOne({ chatId }).sort({ createdAt: -1, _id: -1 });
      await Chat.findByIdAndUpdate(chatId, { lastMessage: lastMessage?._id || null });
      event = 'message_deleted';
      payload = { chatId, id: message._id, lastMessage };
    } else {
      const text = req.body.text;
      if (typeof text !== 'string' || !text.trim() || text.trim().length > 10000) return res.status(400).json({ message: 'Enter a message of up to 10000 characters.' });
      message.text = text.trim();
      message.editedAt = new Date();
      await message.save();
      const updated = await message.populate('senderId', 'name profilePic email');
      const lastMessage = await Message.findOne({ chatId }).sort({ createdAt: -1, _id: -1 });
      event = 'message_updated';
      payload = { chatId, message: updated, lastMessage };
    }
    const io = req.app.get('io');
    if (io) for (const participant of chat.participants) io.to(participant.toString()).emit(event, payload);
    res.json(payload);
  } catch (error) { res.status(500).json({ message: 'Could not update message.' }); }
}

module.exports = { changeMessage };
