const mongoose = require('mongoose');
const Comment = require('../models/Comment');
const Project = require('../models/Project');
const Note = require('../models/Note');
const Notification = require('../models/Notification');

const validId = (id) => mongoose.Types.ObjectId.isValid(id);
const validText = (text) => typeof text === 'string' && text.trim().length > 0 && text.trim().length <= 2000;
const modelFor = (type) => type === 'project' ? Project : type === 'note' ? Note : null;

async function listComments(req, res) {
  try {
    const { type, id } = req.params;
    if (!modelFor(type) || !validId(id)) return res.status(400).json({ message: 'Invalid item.' });
    const item = await modelFor(type).findById(id).select('_id');
    if (!item) return res.status(404).json({ message: 'Item not found.' });
    const comments = await Comment.find({ itemType: type, itemId: id })
      .populate('author', 'name profilePic').sort({ createdAt: 1, _id: 1 });
    res.json(comments);
  } catch (error) { res.status(500).json({ message: 'Could not load comments.' }); }
}

async function createComment(req, res) {
  try {
    const { type, id } = req.params;
    const { text, parentId } = req.body;
    const Model = modelFor(type);
    if (!Model || !validId(id) || !validText(text)) return res.status(400).json({ message: 'Enter a comment of up to 2000 characters.' });
    const item = await Model.findById(id);
    if (!item) return res.status(404).json({ message: 'Item not found.' });
    let parent = null;
    if (parentId) {
      if (!validId(parentId)) return res.status(400).json({ message: 'Invalid reply.' });
      parent = await Comment.findOne({ _id: parentId, itemType: type, itemId: id, parentId: null });
      if (!parent) return res.status(404).json({ message: 'Comment not found.' });
    }
    const comment = await Comment.create({ itemType: type, itemId: id, author: req.user._id, parentId: parent?._id || null, text: text.trim() });
    const recipient = parent ? parent.author : type === 'project' ? item.owner : item.uploadedBy;
    if (recipient && recipient.toString() !== req.user._id.toString()) {
      try {
        const notification = await Notification.create({ userId: recipient, type: 'comment', fromUser: req.user._id, itemRef: { itemType: type, itemId: id } });
        const io = req.app.get('io');
        if (io) io.to(recipient.toString()).emit('notification_received', await notification.populate('fromUser', 'name profilePic'));
      } catch (error) { console.warn('Comment notification failed:', error.message); }
    }
    res.status(201).json(await comment.populate('author', 'name profilePic'));
  } catch (error) { res.status(500).json({ message: 'Could not post comment.' }); }
}

async function changeComment(req, res) {
  try {
    if (!validId(req.params.id)) return res.status(400).json({ message: 'Invalid comment.' });
    const comment = await Comment.findOne({ _id: req.params.id, author: req.user._id });
    if (!comment) return res.status(404).json({ message: 'Comment not found.' });
    if (req.method === 'DELETE') {
      await Comment.deleteMany({ $or: [{ _id: comment._id }, { parentId: comment._id }] });
      return res.json({ id: comment._id });
    }
    if (!validText(req.body.text)) return res.status(400).json({ message: 'Enter a comment of up to 2000 characters.' });
    comment.text = req.body.text.trim();
    await comment.save();
    res.json(await comment.populate('author', 'name profilePic'));
  } catch (error) { res.status(500).json({ message: 'Could not update comment.' }); }
}

module.exports = { listComments, createComment, changeComment };
