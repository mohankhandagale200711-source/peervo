const jwt = require('jsonwebtoken');
const { markChatMessagesRead } = require('../utils/markChatMessagesRead');
const Message = require('../models/Message');
const Chat = require('../models/Chat');
const User = require('../models/User');
const Notification = require('../models/Notification');
const { getAiAnswer } = require('../services/aiKnowledgeEngine');
const { COOKIE_NAME, readCookie } = require('../utils/sessionCookie');

const onlineUsers = new Map(); // userId -> Set(socketId)

const socketHandler = (io) => {
  io.use(async (socket, next) => {
    try {
      const socketToken = socket.handshake.auth?.token;
      const token = socketToken || readCookie(socket.handshake.headers.cookie, COOKIE_NAME);
      if (!token) return next(new Error('Authentication required'));

      const decoded = socketToken
        ? jwt.verify(token, process.env.JWT_SECRET, { audience: 'peervo-socket' })
        : jwt.verify(token, process.env.JWT_SECRET);
      const user = await User.findById(decoded.id).select('_id name email');
      if (!user) return next(new Error('Authentication required'));

      socket.user = user;
      socket.userId = user._id.toString();
      next();
    } catch {
      next(new Error('Authentication required'));
    }
  });

  io.on('connection', (socket) => {
    const userId = socket.userId;
    socket.join(userId);

    const userSockets = onlineUsers.get(userId) || new Set();
    userSockets.add(socket.id);
    onlineUsers.set(userId, userSockets);
    io.emit('online_users', Array.from(onlineUsers.keys()));

    const getChatForUser = async (chatId) => {
      try {
        if (!chatId) return null;
        const chat = await Chat.findById(chatId);
        if (!chat || !chat.participants.some((participant) => participant.toString() === userId)) return null;
        return chat;
      } catch {
        return null;
      }
    };

    const relayCall = async (payload, event, audio = false) => {
      const { chatId, to, userToCall, signalData, signal, candidate } = payload || {};
      const targetId = (to || userToCall || '').toString();
      const chat = await getChatForUser(chatId);
      if (!chat || !chat.participants.some((participant) => participant.toString() === targetId)) return;

      let eventName = event;
      let data;
      if (event === 'call_user' || event === 'call_user_audio') {
        eventName = audio ? 'call_incoming_audio' : 'call_incoming';
        data = { signal: signalData, from: userId, name: socket.user.name, chatId };
      } else if (event === 'answer_call' || event === 'answer_call_audio') {
        eventName = audio ? 'call_accepted_audio' : 'call_accepted';
        data = signal ? { ...signal, chatId } : null;
      } else if (event === 'ice_candidate' || event === 'ice_candidate_audio') {
        data = candidate ? { ...candidate, chatId } : null;
      } else {
        eventName = audio ? 'call_ended_audio' : 'call_ended';
        data = { chatId };
      }
      io.to(targetId).emit(eventName, data);
    };

    socket.on('join_chat', async (chatId) => {
      try {
        if (await getChatForUser(chatId)) socket.join(chatId.toString());
      } catch (err) {
        console.error('Socket join_chat failed:', err.message);
      }
    });

    socket.on('leave_chat', (chatId) => {
      if (chatId) socket.leave(chatId.toString());
    });

    socket.on('typing', async (chatId) => {
      if (await getChatForUser(chatId)) socket.to(chatId.toString()).emit('typing', chatId.toString());
    });
    socket.on('stop_typing', async (chatId) => {
      if (await getChatForUser(chatId)) socket.to(chatId.toString()).emit('stop_typing', chatId.toString());
    });

    socket.on('call_user', (payload) => relayCall(payload, 'call_user').catch(() => {}));
    socket.on('answer_call', (payload) => relayCall(payload, 'answer_call').catch(() => {}));
    socket.on('ice_candidate', (payload) => relayCall(payload, 'ice_candidate').catch(() => {}));
    socket.on('end_call', (payload) => relayCall(payload, 'end_call').catch(() => {}));
    socket.on('call_user_audio', (payload) => relayCall(payload, 'call_user_audio', true).catch(() => {}));
    socket.on('answer_call_audio', (payload) => relayCall(payload, 'answer_call_audio', true).catch(() => {}));
    socket.on('ice_candidate_audio', (payload) => relayCall(payload, 'ice_candidate_audio', true).catch(() => {}));
    socket.on('end_call_audio', (payload) => relayCall(payload, 'end_call_audio', true).catch(() => {}));

    socket.on('code_change', async (payload = {}) => {
      const { chatId, code, language } = payload || {};
      if (await getChatForUser(chatId)) {
        socket.to(chatId.toString()).emit('code_sync', { chatId, code, language, senderId: userId });
      }
    });
    socket.on('code_run', async (payload = {}) => {
      const { chatId, output, code, language } = payload || {};
      if (await getChatForUser(chatId)) {
        socket.to(chatId.toString()).emit('code_run_sync', { chatId, output, code, language, senderId: userId });
      }
    });
    socket.on('code_pin', async (payload = {}) => {
      const { chatId, line, note } = payload || {};
      if (await getChatForUser(chatId)) {
        socket.to(chatId.toString()).emit('code_pin_sync', {
          chatId,
          line: Number.isInteger(line) && line > 0 ? line : null,
          note: typeof note === 'string' ? note.slice(0, 240) : '',
          senderId: userId,
          senderName: socket.user.name,
        });
      }
    });
    socket.on('code_explain', async (payload = {}) => {
      const { chatId, explanation, pinnedLine } = payload || {};
      if (await getChatForUser(chatId)) {
        socket.to(chatId.toString()).emit('code_explain_sync', {
          chatId,
          explanation: typeof explanation === 'string' ? explanation.slice(0, 12000) : '',
          pinnedLine: Number.isInteger(pinnedLine) && pinnedLine > 0 ? pinnedLine : null,
          senderId: userId,
          senderName: socket.user.name,
        });
      }
    });
    socket.on('whiteboard_draw', async (payload = {}) => {
      const data = payload || {};
      if (await getChatForUser(data.chatId)) {
        socket.to(data.chatId.toString()).emit('whiteboard_draw', { ...data, senderId: userId });
      }
    });
    socket.on('whiteboard_clear', async (payload = {}) => {
      const data = payload || {};
      if (await getChatForUser(data.chatId)) {
        socket.to(data.chatId.toString()).emit('whiteboard_clear', { chatId: data.chatId, senderId: userId });
      }
    });

    socket.on('send_message', async (payload = {}, acknowledge) => {
      const { chatId, text } = payload || {};
      const reply = (result) => { if (typeof acknowledge === 'function') acknowledge(result); };
      if (typeof text !== 'string' || !text.trim() || text.length > 10000) {
        reply({ ok: false, message: 'Enter a valid message.' });
        return;
      }
      let saved = false;
      try {
        const chat = await Chat.findById(chatId).populate('participants');
        if (!chat || !chat.participants.some((participant) => participant._id.toString() === userId)) {
          reply({ ok: false, message: 'Conversation unavailable.' });
          return;
        }

        let message = await Message.create({
          chatId,
          senderId: userId,
          text: text.trim(),
          status: 'delivered',
        });
        saved = true;
        message = await message.populate('senderId', 'name profilePic email');
        await Chat.findByIdAndUpdate(chatId, { lastMessage: message._id });
        socket.emit('message_sent', message);
        reply({ ok: true, message });

        const aiParticipant = chat.participants.find((participant) => participant.email === 'ai@peervo.bot');
        if (aiParticipant) {
          io.to(userId).emit('typing', chatId.toString());
          try {
            const aiReplyText = await getAiAnswer(text.trim());
            let aiMessage = await Message.create({
              chatId,
              senderId: aiParticipant._id,
              text: aiReplyText,
              status: 'read',
            });
            aiMessage = await aiMessage.populate('senderId', 'name profilePic email');
            await Chat.findByIdAndUpdate(chatId, { lastMessage: aiMessage._id });
            io.to(chatId.toString()).emit('receive_message', { message: aiMessage, chat });
            io.to(userId).emit('receive_message', { message: aiMessage, chat });
          } catch (aiErr) {
            console.error('AI reply error:', aiErr.message);
          } finally {
            io.to(userId).emit('stop_typing', chatId.toString());
            io.to(chatId.toString()).emit('stop_typing', chatId.toString());
          }
          return;
        }

        io.to(chatId.toString()).emit('receive_message', { message, chat });
        const roomSockets = await io.in(chatId.toString()).fetchSockets();
        const activeUsers = new Set(roomSockets.map((connected) => connected.userId));
        for (const participant of chat.participants) {
          const participantId = participant._id.toString();
          if (participantId === userId) continue;

          io.to(participantId).emit('receive_message', { message, chat });
          if (!activeUsers.has(participantId)) {
            const notification = await Notification.create({
              userId: participantId,
              type: 'message',
              fromUser: userId,
              itemRef: { itemType: 'chat', itemId: chatId },
            });
            const populated = await Notification.findById(notification._id).populate('fromUser', 'name profilePic');
            io.to(participantId).emit('notification_received', populated);
          }
        }
      } catch (err) {
        if (!saved) reply({ ok: false, message: 'Could not send the message.' });
        console.error('Error handling send_message:', err.message);
      }
    });

    socket.on('mark_message_read', async (payload = {}) => {
      const { chatId } = payload || {};
      try {
        const chat = await getChatForUser(chatId);
        if (!chat) return;
        const readMessageIds = await markChatMessagesRead(chatId, userId, chat.participants);
        await Notification.updateMany(
          { userId, 'itemRef.itemId': chatId, read: false },
          { $set: { read: true } }
        );
        io.to(userId).emit('notifications_updated');
        io.to(chatId.toString()).emit('message_read_update', { chatId, userId, readMessageIds });
      } catch (err) {
        console.error('Error marking messages read:', err.message);
      }
    });

    socket.on('disconnect', () => {
      const sockets = onlineUsers.get(userId);
      if (sockets) {
        sockets.delete(socket.id);
        if (sockets.size === 0) onlineUsers.delete(userId);
        io.emit('online_users', Array.from(onlineUsers.keys()));
      }
    });
  });
};

module.exports = socketHandler;
