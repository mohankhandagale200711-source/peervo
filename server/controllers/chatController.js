const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const fs = require('fs/promises');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');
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

const PISTON_LANGUAGES = {
  typescript: { language: 'typescript', filename: 'main.ts' },
  python: { language: 'python', filename: 'main.py' },
  cpp: { language: 'c++', filename: 'main.cpp' },
  java: { language: 'java', filename: 'Main.java' },
  php: { language: 'php', filename: 'main.php' },
  sql: { language: 'sqlite3', filename: 'main.sql' },
};

const normalizeJavaCode = (code = '') => {
  let prepared = String(code).replace(/^\uFEFF/, '').trim();
  if (!prepared) return prepared;
  prepared = prepared.replace(/\bpublic\s+class\s+\w+/g, 'public class Main');
  if (!/\bclass\s+Main\b/.test(prepared)) {
    prepared = `public class Main {\npublic static void main(String[] args) {\n${prepared}\n}\n}`;
  }
  return prepared;
};

const runOnPiston = async (language, code, stdin) => {
  const config = PISTON_LANGUAGES[language];
  if (!config) throw new Error(`Piston does not support ${language}`);
  const startedAt = Date.now();
  const preparedCode = language === 'java' ? normalizeJavaCode(code) : code;

  const response = await fetch('https://emkc.org/api/v2/piston/execute', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      language: config.language,
      version: '*',
      files: [{ name: config.filename, content: preparedCode }],
      stdin: typeof stdin === 'string' ? stdin : '',
    }),
    signal: AbortSignal.timeout(5000),
  });
  if (!response.ok) throw new Error(`Piston execution returned ${response.status}`);

  const data = await response.json();
  const stdout = String(data.run?.stdout || '').trimEnd();
  const stderr = String(data.run?.stderr || data.message || '').trim();
  const output = [stdout, stderr].filter(Boolean).join('\n');
  return {
    output: output || (data.run?.code === 0 ? 'Program finished with exit code 0 (no output).' : 'Execution completed without output.'),
    isError: data.run?.code !== 0 || Boolean(stderr),
    executionTimeMs: Date.now() - startedAt,
  };
};

const runOnJudge0 = async (language, code, stdin) => {
  const startedAt = Date.now();
  const languageId = JUDGE0_LANGUAGES[language];
  const preparedCode = language === 'java' ? normalizeJavaCode(code) : code;

  const response = await fetch('https://ce.judge0.com/submissions?base64_encoded=false&wait=true', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      source_code: preparedCode,
      language_id: languageId,
      stdin,
    }),
    signal: AbortSignal.timeout(5000),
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
  const preparedCode = language === 'java' ? normalizeJavaCode(code) : code;

  const response = await fetch('https://wandbox.org/api/compile.json', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'User-Agent': 'Peervo-CodePlayground/1.0' },
    body: JSON.stringify({ compiler, code: preparedCode, stdin }),
    signal: AbortSignal.timeout(5000),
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

const execProcess = (command, args, { cwd, stdin = '', timeoutMs = 5000 } = {}) => new Promise((resolve, reject) => {
  const child = spawn(command, args, { cwd, stdio: ['pipe', 'pipe', 'pipe'] });
  let stdout = '';
  let stderr = '';
  let timedOut = false;
  const maxBytes = 256 * 1024;

  const timer = setTimeout(() => {
    timedOut = true;
    child.kill('SIGKILL');
  }, timeoutMs);

  child.stdout.on('data', (chunk) => {
    if (stdout.length < maxBytes) stdout += chunk.toString('utf8');
  });
  child.stderr.on('data', (chunk) => {
    if (stderr.length < maxBytes) stderr += chunk.toString('utf8');
  });
  child.on('error', (err) => {
    clearTimeout(timer);
    reject(err);
  });
  child.on('close', (exitCode) => {
    clearTimeout(timer);
    if (timedOut) {
      return resolve({ stdout, stderr: `${stderr}\nExecution timed out after ${timeoutMs / 1000}s.`.trim(), exitCode: 124 });
    }
    resolve({ stdout, stderr, exitCode: exitCode ?? 1 });
  });

  if (stdin) child.stdin.write(stdin);
  child.stdin.end();
});

const runFirstAvailable = async (commands, args, options) => {
  let lastError;
  for (const command of commands) {
    try {
      return await execProcess(command, args, options);
    } catch (err) {
      lastError = err;
      if (!['ENOENT', 'EACCES', 'EPERM'].includes(err.code)) throw err;
    }
  }
  throw lastError || new Error('Runtime not available');
};

const PYTHON_COMMANDS = process.platform === 'win32'
  ? ['python', 'py', 'python3']
  : ['python3', 'python'];

const runLocally = async (language, code, stdin) => {
  const startedAt = Date.now();
  const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'peervo-run-'));
  try {
    let result;
    if (language === 'typescript') {
      const filePath = path.join(tempDir, 'main.ts');
      await fs.writeFile(filePath, code, 'utf8');
      result = await execProcess(process.execPath, [filePath], { cwd: tempDir, stdin });
    } else if (language === 'python') {
      const filePath = path.join(tempDir, 'main.py');
      await fs.writeFile(filePath, code, 'utf8');
      result = await runFirstAvailable(PYTHON_COMMANDS, [filePath], { cwd: tempDir, stdin });
    } else if (language === 'sql') {
      const sqlPath = path.join(tempDir, 'main.sql');
      const runnerPath = path.join(tempDir, 'run_sql.py');
      await fs.writeFile(sqlPath, code, 'utf8');
      const pyRunner = [
        'import sqlite3, sys',
        'sql = open(sys.argv[1], encoding="utf-8").read()',
        'conn = sqlite3.connect(":memory:")',
        'cur = conn.cursor()',
        'buf = ""',
        'for line in sql.splitlines(True):',
        '    buf += line',
        '    if sqlite3.complete_statement(buf):',
        '        stmt = buf.strip()',
        '        buf = ""',
        '        if stmt:',
        '            cur.execute(stmt)',
        '            if cur.description:',
        '                cols = [d[0] for d in cur.description]',
        '                print(" | ".join(cols))',
        '                print("-" * max(len(" | ".join(cols)), 3))',
        '                for row in cur.fetchall():',
        '                    print(" | ".join("NULL" if v is None else str(v) for v in row))',
        'if buf.strip():',
        '    cur.execute(buf.strip())',
        '    if cur.description:',
        '        cols = [d[0] for d in cur.description]',
        '        print(" | ".join(cols))',
        '        print("-" * max(len(" | ".join(cols)), 3))',
        '        for row in cur.fetchall():',
        '            print(" | ".join("NULL" if v is None else str(v) for v in row))',
        'conn.commit()',
      ].join('\n');
      await fs.writeFile(runnerPath, pyRunner, 'utf8');
      try {
        result = await runFirstAvailable(PYTHON_COMMANDS, [runnerPath, sqlPath], { cwd: tempDir, stdin });
      } catch (err) {
        if (!['ENOENT', 'EACCES', 'EPERM'].includes(err.code)) throw err;
        result = await execProcess('sqlite3', ['-header', '-column', ':memory:'], { cwd: tempDir, stdin: code });
      }
    } else if (language === 'cpp') {
      const srcPath = path.join(tempDir, 'main.cpp');
      const binPath = path.join(tempDir, process.platform === 'win32' ? 'main.exe' : 'main');
      await fs.writeFile(srcPath, code, 'utf8');
      const compile = await runFirstAvailable(['g++', 'clang++'], [srcPath, '-std=c++17', '-O2', '-o', binPath], { cwd: tempDir });
      if (compile.exitCode !== 0) {
        result = compile;
      } else {
        result = await execProcess(binPath, [], { cwd: tempDir, stdin });
      }
    } else if (language === 'java') {
      const srcPath = path.join(tempDir, 'Main.java');
      const preparedCode = normalizeJavaCode(code);
      await fs.writeFile(srcPath, preparedCode, 'utf8');
      const compile = await execProcess('javac', [srcPath], { cwd: tempDir });
      if (compile.exitCode !== 0) {
        result = compile;
      } else {
        result = await execProcess('java', ['-cp', tempDir, 'Main'], { cwd: tempDir, stdin });
      }
    } else if (language === 'php') {
      const filePath = path.join(tempDir, 'main.php');
      await fs.writeFile(filePath, code, 'utf8');
      result = await execProcess('php', [filePath], { cwd: tempDir, stdin });
    } else {
      throw new Error(`Unsupported local language: ${language}`);
    }

    const parts = [];
    if (result.stdout?.trimEnd()) parts.push(result.stdout.trimEnd());
    if (result.stderr?.trim()) parts.push(result.stderr.trim());
    const output = parts.length > 0
      ? parts.join('\n')
      : (result.exitCode === 0 ? 'Program finished with exit code 0 (no output).' : `Exited with status ${result.exitCode}`);

    return {
      output,
      isError: result.exitCode !== 0,
      executionTimeMs: Date.now() - startedAt,
    };
  } finally {
    await fs.rm(tempDir, { recursive: true, force: true }).catch(() => {});
  }
};

// @desc    Execute code in sandboxed compiler (local dev / remote compilers with local fallback)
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

    const allowLocal = process.env.ALLOW_LOCAL_CODE_EXECUTION !== 'false';
    const preferLocal = allowLocal && process.env.NODE_ENV !== 'production';

    if (preferLocal) {
      try {
        const localResult = await runLocally(language, code, preparedStdin);
        return res.json(localResult);
      } catch (err) {
        if (err.code !== 'ENOENT') {
          console.warn(`Local execution error for ${language}:`, err.message);
        }
      }
    }

    let lastError;
    try {
      const remoteTasks = [
        runOnPiston(language, code, preparedStdin),
        runOnJudge0(language, code, preparedStdin),
        ...compilers.map((compiler) => runOnWandbox(language, compiler, code, preparedStdin)),
      ];
      const result = await Promise.any(remoteTasks);
      return res.json(result);
    } catch (aggregateErr) {
      lastError = aggregateErr?.errors?.[0] || aggregateErr;
      console.warn(`All remote compilers failed for ${language}:`, lastError?.message);
    }

    if (allowLocal && !preferLocal) {
      try {
        const localResult = await runLocally(language, code, preparedStdin);
        return res.json(localResult);
      } catch (err) {
        lastError = err;
      }
    }

    return res.status(502).json({
      message: `Remote execution engines are temporarily unavailable and ${language} runtime is not installed on this host. (${lastError?.message || 'Execution engine unavailable'})`,
    });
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
