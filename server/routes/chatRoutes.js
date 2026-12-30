const express = require('express');
const router = express.Router();
const {
  accessChat,
  fetchChats,
  createGroupChat,
  fetchMessages,
  sendMessage,
  executeCode,
  explainCode,
} = require('../controllers/chatController');
const { protect } = require('../middleware/authMiddleware');

router.use(protect);

router.route('/')
  .post(accessChat)
  .get(fetchChats);

router.post('/group', createGroupChat);
router.get('/messages/:chatId', fetchMessages);
router.put('/messages/:id', require('../controllers/messageActions').changeMessage);
router.delete('/messages/:id', require('../controllers/messageActions').changeMessage);
router.post('/message', sendMessage);
router.post('/execute-code', executeCode);
router.post('/explain-code', explainCode);

module.exports = router;
