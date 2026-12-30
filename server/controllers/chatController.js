const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const Chat = require('../models/Chat');
const Message = require('../models/Message');
const User = require('../models/User');
const Notification = require('../models/Notification');
const { getAiAnswer } = require('../services/aiKnowledgeEngine');
const { markChatMessagesRead } = require('../utils/markChatMessagesRead');

// Helper to get or create system AI bot user
const getOrCreateAiUser = async () => {
  let aiUser = await User.findOne({ email: 'ai@peervo.bot' });
  if (!aiUser) {
    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash('ai_bot_protected_password_123', salt);
    aiUser = await User.create({
      name: 'Peervo AI',
      email: 'ai@peervo.bot',
      password: hashedPassword,
      bio: '24/7 AI Assistant powered by Google Gemini & Peervo AI. Ask me anything on coding, science, general knowledge, writing, and math!',
      skills: ['Peervo AI', 'General Knowledge', 'Coding', 'Math', 'Writing'],
      education: 'Peervo AI Engine',
      profilePic: 'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?w=150&auto=format&fit=crop&q=80',
    });
  }
  return aiUser;
};

// @desc    Access or create a 1-on-1 chat
// @route   POST /api/chat
// @access  Private
const accessChat = async (req, res) => {
  try {
    const { userId } = req.body;

    if (!userId || !mongoose.Types.ObjectId.isValid(userId)) {
      return res.status(400).json({ message: 'Valid userId parameter is required' });
    }
    if (userId.toString() === req.user._id.toString()) {
      return res.status(400).json({ message: 'You cannot start a direct chat with yourself' });
    }
    if (!(await User.exists({ _id: userId }))) {
      return res.status(404).json({ message: 'Student account not found' });
    }

    // Check if chat already exists between these 2 users
    let isChat = await Chat.find({
      isGroup: false,
      $and: [
        { participants: { $elemMatch: { $eq: req.user._id } } },
        { participants: { $elemMatch: { $eq: userId } } },
      ],
    })
      .populate('participants', 'name email profilePic bio')
      .populate('lastMessage');

    isChat = await User.populate(isChat, {
      path: 'lastMessage.senderId',
      select: 'name profilePic email',
    });

    if (isChat.length > 0) {
      res.json(isChat[0]);
    } else {
      // Create new chat
      const chatData = {
        chatName: 'sender',
        isGroup: false,
        participants: [req.user._id, userId],
      };

      const createdChat = await Chat.create(chatData);
      const fullChat = await Chat.findById(createdChat._id).populate(
        'participants',
        'name email profilePic bio'
      );

      res.status(201).json(fullChat);
    }
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Fetch all chats for logged-in user (auto-includes Peervo AI)
// @route   GET /api/chat
// @access  Private
const fetchChats = async (req, res) => {
  try {
    const aiUser = await getOrCreateAiUser();

    // Ensure user has a chat with Peervo AI Assistant
    if (aiUser._id.toString() !== req.user._id.toString()) {
      let aiChat = await Chat.findOne({
        isGroup: false,
        participants: { $all: [req.user._id, aiUser._id] },
      });

      if (!aiChat) {
        aiChat = await Chat.create({
          chatName: 'Peervo AI Chat',
          isGroup: false,
          participants: [req.user._id, aiUser._id],
        });

        const welcomeMsg = await Message.create({
          chatId: aiChat._id,
          senderId: aiUser._id,
          text: 'Hello! I am Peervo AI, your 24/7 free study & coding assistant. Ask me any question about programming, exam prep, or project ideas!',
          status: 'read',
        });

        await Chat.findByIdAndUpdate(aiChat._id, { lastMessage: welcomeMsg._id });
      }
    }

    let chats = await Chat.find({
      participants: { $elemMatch: { $eq: req.user._id } },
    })
      .populate('participants', 'name email profilePic bio')
      .populate('groupAdmin', 'name email profilePic')
      .populate('lastMessage')
      .sort({ updatedAt: -1 });

    chats = await User.populate(chats, {
      path: 'lastMessage.senderId',
      select: 'name profilePic email',
    });

    res.json(chats);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Create Group Chat
// @route   POST /api/chat/group
// @access  Private
const createGroupChat = async (req, res) => {
  try {
    let { users, name } = req.body;

    if (!users || !name) {
      return res.status(400).json({ message: 'Please provide group name and list of users' });
    }

    if (typeof users === 'string') {
      try {
        users = JSON.parse(users);
      } catch {
        return res.status(400).json({ message: 'Invalid users list format' });
      }
    }

    if (!Array.isArray(users) || users.length < 1) {
      return res.status(400).json({ message: 'Please select at least one teammate to form a group chat' });
    }

    const participantIds = [...new Set([...users.map((id) => id.toString()), req.user._id.toString()])];
    if (participantIds.some((id) => !mongoose.Types.ObjectId.isValid(id))) {
      return res.status(400).json({ message: 'The teammate list contains an invalid user ID' });
    }
    const existingUserIds = await User.find({ _id: { $in: participantIds } }).distinct('_id');
    const existingIds = new Set(existingUserIds.map((id) => id.toString()));
    if (participantIds.some((id) => !existingIds.has(id))) {
      return res.status(404).json({ message: 'One or more selected students no longer exist' });
    }
    const uniqueParticipants = participantIds;

    const groupChat = await Chat.create({
      chatName: name.trim(),
      participants: uniqueParticipants,
      isGroup: true,
      groupAdmin: req.user._id,
    });

    const fullGroupChat = await Chat.findById(groupChat._id)
      .populate('participants', 'name email profilePic')
      .populate('groupAdmin', 'name email profilePic');

    res.status(201).json(fullGroupChat);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Fetch messages for a specific chat
// @route   GET /api/chat/messages/:chatId
// @access  Private
const fetchMessages = async (req, res) => {
  try {
    const { chatId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(chatId)) {
      return res.status(400).json({ message: 'Invalid chat ID' });
    }

    const chat = await Chat.findById(chatId);
    if (!chat) {
      return res.status(404).json({ message: 'Chat not found' });
    }

    // Ensure logged in user is part of chat
    const isParticipant = chat.participants.some(
      (p) => p.toString() === req.user._id.toString()
    );

    if (!isParticipant) {
      return res.status(403).json({ message: 'Not authorized to access this chat' });
    }

    await markChatMessagesRead(chatId, req.user._id, chat.participants);
    const messages = await Message.find({ chatId })
      .populate('senderId', 'name profilePic email')
      .sort({ createdAt: 1 });

    // Also mark corresponding message notifications as read for current user
    await Notification.updateMany(
      { userId: req.user._id, type: 'message', 'itemRef.itemId': chatId, read: false },
      { $set: { read: true } }
    );

    // Notify connected socket clients to update badge counts
    const io = req.app.get('io');
    if (io) {
      io.to(req.user._id.toString()).emit('notifications_updated');
    }

    res.json(messages);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Send a message (REST fallback)
// @route   POST /api/chat/message
// @access  Private
const sendMessage = async (req, res) => {
  try {
    const { chatId, text } = req.body;

    if (!chatId || !mongoose.Types.ObjectId.isValid(chatId) || typeof text !== 'string' || !text.trim() || text.length > 10000) {
      return res.status(400).json({ message: 'Valid chat ID and text are required' });
    }

    const chatRecord = await Chat.findById(chatId);
    if (!chatRecord) return res.status(404).json({ message: 'Chat not found' });
    const isParticipant = chatRecord.participants.some((participant) => participant.toString() === req.user._id.toString());
    if (!isParticipant) return res.status(403).json({ message: 'Not authorized to send messages in this chat' });

    let message = await Message.create({
      chatId,
      senderId: req.user._id,
      text: text.trim(),
      status: 'sent',
    });

    message = await message.populate('senderId', 'name profilePic email');
    message = await message.populate('chatId');
    message = await User.populate(message, {
      path: 'chatId.participants',
      select: 'name profilePic email',
    });

    await Chat.findByIdAndUpdate(chatId, { lastMessage: message._id });

    const io = req.app.get('io');
    if (io) {
      io.to(chatId.toString()).emit('receive_message', { message, chat: message.chatId });
      for (const participant of chatRecord.participants) {
        const participantId = participant.toString();
        if (participantId !== req.user._id.toString()) {
          io.to(participantId).emit('receive_message', { message, chat: message.chatId });
        }
      }
    }

    const aiParticipant = message.chatId?.participants?.find((p) => p.email === 'ai@peervo.bot');
    if (aiParticipant) {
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
        if (io) {
          io.to(chatId.toString()).emit('receive_message', { message: aiMessage, chat: message.chatId });
          io.to(req.user._id.toString()).emit('receive_message', { message: aiMessage, chat: message.chatId });
        }
        return res.json({ ...message.toObject(), aiReply: aiMessage });
      } catch (aiError) {
        console.warn('REST AI reply failed after user message was saved:', aiError.message);
      }
    }

    res.json(message);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

const JUDGE0_LANGUAGES = {
  typescript: 101,
  python: 100,
  cpp: 105,
  java: 62,
  php: 98,
  sql: 82,
};

const WANDBOX_COMPILERS = {
  typescript: ['typescript-5.6.2'],
  python: ['cpython-3.12.16', 'cpython-3.11.18'],
  cpp: ['gcc-13.2.0', 'gcc-12.3.0'],
  java: ['openjdk-jdk-22+36', 'openjdk-jdk-21+35'],
  php: ['php-8.3.12', 'php-8.2.24'],
  sql: ['sqlite-3.46.1'],
};

const runOnJudge0 = async (language, code, stdin) => {
  const startedAt = Date.now();
  const languageId = JUDGE0_LANGUAGES[language];
  const preparedCode = language === 'java'
    ? code.replace(/\bpublic\s+class\s+\w+/, 'public class Main')
    : code;

  const response = await fetch('https://ce.judge0.com/submissions?base64_encoded=false&wait=true', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      source_code: preparedCode,
      language_id: languageId,
      stdin,
    }),
    signal: AbortSignal.timeout(20000),
  });

  if (!response.ok) {
    throw new Error(`Judge0 returned ${response.status}`);
  }

  const data = await response.json();
  const parts = [];
  if (data.compile_output) parts.push(data.compile_output.trim());
  if (data.stdout) parts.push(data.stdout.trimEnd());
  if (data.stderr) parts.push(data.stderr.trim());
  if (data.message && !parts.length) parts.push(data.message.trim());

  const statusId = data.status?.id;
  const isError = statusId !== 3;
  const output = parts.length > 0
    ? parts.join('\n')
    : (statusId === 3 ? 'Program finished with exit code 0 (no output).' : `Execution status: ${data.status?.description || 'Unknown'}`);

  return {
    output,
    isError,
    executionTimeMs: Math.round(Number.parseFloat(data.time || '0') * 1000) || Date.now() - startedAt,
    memoryKb: Number.isFinite(Number(data.memory)) ? Number(data.memory) : undefined,
  };
};

const runOnWandbox = async (language, compiler, code, stdin) => {
  const startedAt = Date.now();
  const preparedCode = language === 'java'
    ? code.replace(/\bpublic\s+class\b/, 'class')
    : code;

  const response = await fetch('https://wandbox.org/api/compile.json', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'User-Agent': 'Peervo-CodePlayground/1.0' },
    body: JSON.stringify({ compiler, code: preparedCode, stdin }),
    signal: AbortSignal.timeout(20000),
  });
  if (!response.ok) {
    throw new Error(`Execution engine returned ${response.status}`);
  }
  const data = await response.json();
  if (data.program_error && /OCI runtime error|catatonit/i.test(data.program_error)) {
    throw new Error(data.program_error.trim());
  }

  const parts = [];
  if (data.compiler_error) parts.push(data.compiler_error.trim());
  if (data.program_output) parts.push(data.program_output.trimEnd());
  if (data.program_error) parts.push(data.program_error.trim());

  const output = parts.length > 0
    ? parts.join('\n')
    : (data.status === '0' ? 'Program finished with exit code 0 (no output).' : `Exited with status ${data.status}`);

  return {
    output,
    isError: data.status !== '0' || Boolean(data.compiler_error),
    executionTimeMs: Date.now() - startedAt,
  };
};

// @desc    Execute code in sandboxed compiler (Judge0 CE primary + Wandbox fallback)
// @route   POST /api/chat/execute-code
// @access  Private
const executeCode = async (req, res) => {
  try {
    const { language, code, stdin = '' } = req.body;
    const compilers = WANDBOX_COMPILERS[language];
    if (!compilers || !JUDGE0_LANGUAGES[language]) {
      return res.status(400).json({ message: `Unsupported execution language: ${language}` });
    }
    if (typeof code !== 'string' || !code.trim()) {
      return res.status(400).json({ message: 'Code is required' });
    }
    if (code.length > 50000) {
      return res.status(400).json({ message: 'Code must be 50000 characters or fewer' });
    }

    const preparedStdin = typeof stdin === 'string' ? stdin : '';
    if (preparedStdin.length > 10000) {
      return res.status(400).json({ message: 'Program input must be 10000 characters or fewer' });
    }
    let lastError;

    try {
      const result = await runOnJudge0(language, code, preparedStdin);
      return res.json(result);
    } catch (err) {
      lastError = err;
      console.warn(`Judge0 failed for ${language}, falling back to Wandbox:`, err.message);
    }

    for (const compiler of compilers) {
      try {
        const result = await runOnWandbox(language, compiler, code, preparedStdin);
        return res.json(result);
      } catch (err) {
        lastError = err;
      }
    }

    return res.status(502).json({ message: lastError?.message || 'Execution engine unavailable' });
  } catch (error) {
    res.status(500).json({ message: error.message || 'Code execution failed' });
  }
};

const { getCodeExplanation } = require('../services/aiKnowledgeEngine');

const explainCode = async (req, res) => {
  try {
    const { language = 'javascript', code, output = '', pinnedLine = null, question = '' } = req.body || {};

    if (typeof code !== 'string' || !code.trim()) {
      return res.status(400).json({ message: 'Code is required for explanation.' });
    }
    if (code.length > 50000) {
      return res.status(400).json({ message: 'Code must be 50000 characters or fewer.' });
    }
    if (typeof output === 'string' && output.length > 10000) {
      return res.status(400).json({ message: 'Output must be 10000 characters or fewer.' });
    }
    if (typeof question === 'string' && question.length > 500) {
      return res.status(400).json({ message: 'Question must be 500 characters or fewer.' });
    }

    const parsedPin = Number.isInteger(pinnedLine) && pinnedLine > 0 ? pinnedLine : null;
    const explanation = await getCodeExplanation({
      language: String(language || 'javascript'),
      code,
      output: typeof output === 'string' ? output : '',
      pinnedLine: parsedPin,
      question: typeof question === 'string' ? question.trim() : '',
    });

    res.json({
      explanation,
      pinnedLine: parsedPin,
      aiConfigured: Boolean((process.env.GEMINI_API_KEY || '').trim()),
    });
  } catch (error) {
    res.status(500).json({ message: error.message || 'Could not explain code.' });
  }
};

module.exports = {
  accessChat,
  fetchChats,
  createGroupChat,
  fetchMessages,
  sendMessage,
  executeCode,
  explainCode,
};
