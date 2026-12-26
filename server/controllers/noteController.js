const mongoose = require('mongoose');
const Note = require('../models/Note');
const Notification = require('../models/Notification');
const { escapeRegex } = require('../utils/escapeRegex');
const { pageOptions, pageResult } = require('../utils/pagination');
const { sanitizeUrl } = require('../utils/sanitizeUrl');
const path = require('path');
const fs = require('fs');
const cloudinary = require('cloudinary').v2;
const { isAdminUser } = require('../config/adminConfig');
const { cleanupContentReferences, deleteUploadAsset } = require('../utils/contentCleanup');

// @desc    Upload course note (PDF/DOC/Image)
// @route   POST /api/notes
// @access  Private
const createNote = async (req, res) => {
  try {
    const { title, course, tags } = req.body;

    if (!title || !course) {
      return res.status(400).json({ message: 'Title and course name are required' });
    }
    if (String(title).trim().length > 160) {
      return res.status(400).json({ message: 'Note title must be 160 characters or fewer' });
    }
    if (String(course).trim().length > 120) {
      return res.status(400).json({ message: 'Course name must be 120 characters or fewer' });
    }

    if (!req.file && !req.body.fileUrl) {
      return res.status(400).json({ message: 'Note document file is required' });
    }

    let fileUrl = '';
    let fileType = 'pdf';

    if (req.file) {
      fileUrl = req.file.secure_url || req.file.path || `/uploads/${req.file.filename}`;
      const ext = path.extname(req.file.originalname).toLowerCase();
      if (['.png', '.jpg', '.jpeg', '.webp'].includes(ext)) fileType = 'image';
      else if (['.doc', '.docx', '.ppt', '.pptx', '.txt'].includes(ext)) fileType = 'doc';
      else fileType = 'pdf';
    } else {
      const safeFileUrl = sanitizeUrl(req.body.fileUrl, { allowRelativeUpload: true });
      if (!safeFileUrl) {
        return res.status(400).json({ message: 'Note file URL must start with http:// or https://' });
      }
      fileUrl = safeFileUrl;
      fileType = req.body.fileType || 'pdf';
    }

    const tagArray = Array.isArray(tags)
      ? tags
      : (typeof tags === 'string' ? tags.split(',').map(t => t.trim()).filter(Boolean) : []);

    const note = await Note.create({
      title,
      course,
      uploadedBy: req.user._id,
      fileUrl,
      fileType,
      tags: tagArray,
      likedBy: [],
      downloads: 0,
    });

    const populatedNote = await Note.findById(note._id).populate('uploadedBy', 'name email profilePic');
    res.status(201).json(populatedNote);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Get notes by course
// @route   GET /api/notes/course/:course
// @access  Public
const getNotesByCourse = async (req, res) => {
  try {
    const courseName = decodeURIComponent(req.params.course);
    const notes = await Note.find({ course: { $regex: new RegExp(`^${escapeRegex(courseName)}$`, 'i') } })
      .populate('uploadedBy', 'name email profilePic')
      .sort({ createdAt: -1 });

    res.json(notes);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Search course notes by query, course, or tag
// @route   GET /api/notes/search
// @access  Public
const searchNotes = async (req, res) => {
  try {
    const { q, query: searchParam, course, tag, sort } = req.query;
    const pagination = pageOptions(req.query);
    const searchText = q || searchParam;
    let query = {};

    if (searchText) {
      const safeSearch = escapeRegex(searchText);
      query.$or = [
        { title: { $regex: safeSearch, $options: 'i' } },
        { course: { $regex: safeSearch, $options: 'i' } },
        { tags: { $regex: safeSearch, $options: 'i' } },
      ];
    }

    if (course) {
      query.course = { $regex: escapeRegex(course), $options: 'i' };
    }

    if (tag) {
      query.tags = { $regex: escapeRegex(tag), $options: 'i' };
    }

    if (sort === 'trending') {
      const notes = await Note.aggregate([
        { $match: query },
        { $addFields: { likeCount: { $size: { $ifNull: ['$likedBy', []] } } } },
        { $sort: { likeCount: -1, createdAt: -1, _id: -1 } },
        ...(pagination ? [{ $skip: pagination.skip }] : []),
        { $limit: pagination ? pagination.limit + 1 : 200 },
        { $project: { likeCount: 0 } },
      ]);
      await Note.populate(notes, { path: 'uploadedBy', select: 'name email profilePic' });
      return res.json(pageResult(notes, pagination));
    }

    let noteQuery = Note.find(query)
      .populate('uploadedBy', 'name email profilePic')
      .sort(pagination ? { createdAt: -1, _id: -1 } : { createdAt: -1 });
    if (pagination) noteQuery = noteQuery.skip(pagination.skip);
    const notes = await noteQuery.limit(pagination ? pagination.limit + 1 : 200);

    res.json(pageResult(notes, pagination));
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// Get a note for links from the dashboard and notifications.
const getNoteById = async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ message: 'Invalid note ID' });
    }
    const note = await Note.findById(req.params.id).populate('uploadedBy', 'name email profilePic');
    if (!note) return res.status(404).json({ message: 'Note not found' });
    res.json(note);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Star / Like note
// @route   PUT /api/notes/:id/star
// @access  Private
const starNote = async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ message: 'Invalid note ID' });
    }
    const note = await Note.findById(req.params.id);

    if (!note) {
      return res.status(404).json({ message: 'Note not found' });
    }

    const userId = req.user._id;
    const isLiked = note.likedBy.some(id => id.toString() === userId.toString());

    if (isLiked) {
      note.likedBy = note.likedBy.filter(id => id.toString() !== userId.toString());
    } else {
      note.likedBy.push(userId);

      // Trigger notification if not self
      if (note.uploadedBy.toString() !== userId.toString()) {
        const notif = await Notification.create({
          userId: note.uploadedBy,
          type: 'star',
          fromUser: userId,
          itemRef: { itemType: 'note', itemId: note._id },
        });

        const io = req.app.get('io');
        if (io) {
          const populatedNotif = await Notification.findById(notif._id).populate('fromUser', 'name profilePic');
          io.to(note.uploadedBy.toString()).emit('notification_received', populatedNotif);
        }
      }
    }

    await note.save();
    const updated = await Note.findById(note._id)
      .populate('uploadedBy', 'name email profilePic')
      .populate('likedBy', 'name profilePic');

    res.json(updated);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Delete note
// @route   DELETE /api/notes/:id
// @access  Private
const deleteNote = async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ message: 'Invalid note ID' });
    }
    const note = await Note.findById(req.params.id);

    if (!note) {
      return res.status(404).json({ message: 'Note not found' });
    }

    if (note.uploadedBy.toString() !== req.user._id.toString() && !isAdminUser(req.user)) {
      return res.status(403).json({ message: 'Not authorized to delete this note' });
    }

    await note.deleteOne();
    await cleanupContentReferences('note', note._id);
    await deleteUploadAsset(note.fileUrl);
    res.json({ message: 'Note deleted successfully' });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Increment download count
// @route   PUT /api/notes/:id/download
// @access  Public
const incrementDownloads = async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ message: 'Invalid note ID' });
    }
    const note = await Note.findByIdAndUpdate(
      req.params.id,
      { $inc: { downloads: 1 } },
      { new: true }
    ).populate('uploadedBy', 'name email profilePic');

    if (!note) {
      return res.status(404).json({ message: 'Note not found' });
    }

    res.json(note);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Stream or download note file (handles Cloudinary ACL/PDF restrictions)
// @route   GET /api/notes/:id/file
// @access  Public
const downloadNoteFile = async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ message: 'Invalid note ID' });
    }
    const note = await Note.findById(req.params.id);
    if (!note || !note.fileUrl) {
      return res.status(404).json({ message: 'Note file not found' });
    }

    const fileUrl = note.fileUrl.trim();
    const safeTitle = (note.title || 'peervo-note').replace(/[^a-zA-Z0-9._-]+/g, '_');

    // Local /uploads/ file in development
    if (fileUrl.startsWith('/uploads/')) {
      const localPath = path.join(__dirname, '../uploads', path.basename(fileUrl));
      if (!fs.existsSync(localPath)) {
        return res.status(404).json({ message: 'Local note file not found' });
      }
      return res.sendFile(localPath);
    }

    if (!fileUrl.startsWith('http://') && !fileUrl.startsWith('https://')) {
      return res.status(400).json({ message: 'Invalid note file URL' });
    }

    const sendUpstream = async (upstream) => {
      const contentType = upstream.headers.get('content-type') || (note.fileType === 'pdf' ? 'application/pdf' : 'application/octet-stream');
      const extFromUrl = path.extname(new URL(fileUrl).pathname).replace(/^\./, '') || note.fileType || 'pdf';
      res.setHeader('Content-Type', contentType);
      res.setHeader('Content-Disposition', `inline; filename="${safeTitle}.${extFromUrl}"`);
      const buffer = Buffer.from(await upstream.arrayBuffer());
      return res.send(buffer);
    };

    let directResp;
    try {
      directResp = await fetch(fileUrl);
    } catch (error) {
      console.warn('Direct note download failed:', error.message);
    }
    if (directResp?.ok) {
      return await sendUpstream(directResp);
    }

    // Fallback for Cloudinary PDFs/docs blocked by public delivery ACL (401 deny or ACL failure)
    const cloudinaryConfigured = Boolean(
      process.env.CLOUDINARY_CLOUD_NAME && process.env.CLOUDINARY_API_KEY && process.env.CLOUDINARY_API_SECRET
    );
    if (cloudinaryConfigured && fileUrl.includes('res.cloudinary.com/')) {
      const parsed = new URL(fileUrl);
      const match = parsed.pathname.match(/^\/[^/]+\/(image|raw|video)\/upload\/(?:v\d+\/)?(.+)$/);
      if (match) {
        const resourceType = match[1];
        const fullPublicPath = decodeURIComponent(match[2]);
        const ext = path.extname(fullPublicPath).replace(/^\./, '');
        const publicId = resourceType === 'raw' ? fullPublicPath : fullPublicPath.replace(/\.[^.]+$/, '');
        const signedUrl = cloudinary.utils.private_download_url(
          publicId,
          resourceType === 'raw' ? '' : ext,
          { resource_type: resourceType, type: 'upload' }
        );
        const signedResp = await fetch(signedUrl);
        if (signedResp.ok) {
          return await sendUpstream(signedResp);
        }
      }
    }

    return res.status(directResp?.status || 502).json({ message: 'Unable to retrieve note file from storage' });
  } catch (error) {
    console.error('Error downloading note file:', error);
    res.status(500).json({ message: error.message || 'Failed to retrieve note file' });
  }
};

module.exports = {
  createNote,
  getNotesByCourse,
  searchNotes,
  getNoteById,
  starNote,
  deleteNote,
  incrementDownloads,
  downloadNoteFile,
};
