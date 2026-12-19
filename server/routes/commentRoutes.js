const router = require('express').Router();
const { protect } = require('../middleware/authMiddleware');
const { listComments, createComment, changeComment } = require('../controllers/commentController');
router.get('/:type/:id', listComments);
router.post('/:type/:id', protect, createComment);
router.put('/:id', protect, changeComment);
router.delete('/:id', protect, changeComment);
module.exports = router;
