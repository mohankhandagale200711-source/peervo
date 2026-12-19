const express = require('express');
const router = express.Router();
const {
  createNote,
  getNotesByCourse,
  searchNotes,
  getNoteById,
  starNote,
  deleteNote,
  incrementDownloads,
  downloadNoteFile,
} = require('../controllers/noteController');
const { protect } = require('../middleware/authMiddleware');
const upload = require('../middleware/uploadMiddleware');

router.get('/search', searchNotes);
router.get('/course/:course', getNotesByCourse);

router.route('/')
  .get(searchNotes)
  .post(protect, upload.single('file'), createNote);

router.route('/:id')
  .get(getNoteById)
  .delete(protect, deleteNote);

router.put('/:id/star', protect, starNote);
router.put('/:id/download', incrementDownloads);
router.get('/:id/file', downloadNoteFile);

module.exports = router;
