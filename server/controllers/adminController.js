const mongoose = require('mongoose');
const User = require('../models/User');
const Project = require('../models/Project');
const Note = require('../models/Note');
const Message = require('../models/Message');
const Notification = require('../models/Notification');
const Bookmark = require('../models/Bookmark');
const Chat = require('../models/Chat');
const Comment = require('../models/Comment');
const { deleteUploadAsset } = require('../utils/contentCleanup');

// GET /api/admin/content
const getAdminContent = async (_req, res) => {
  try {
    const [projects, notes] = await Promise.all([
      Project.find()
        .populate('owner', 'name email')
        .sort({ createdAt: -1 }),
      Note.find()
        .populate('uploadedBy', 'name email')
        .sort({ createdAt: -1 }),
    ]);

    res.json({ projects, notes });
  } catch (err) {
    res.status(500).json({ message: 'Error fetching project and note content', error: err.message });
  }
};

// GET /api/admin/stats
const getAdminStats = async (req, res) => {
  try {
    const totalUsers = await User.countDocuments({ email: { $ne: 'ai@peervo.bot' } });
    const totalProjects = await Project.countDocuments();
    const totalNotes = await Note.countDocuments();
    const totalMessages = await Message.countDocuments();

    // Recent registered users
    const recentUsers = await User.find({ email: { $ne: 'ai@peervo.bot' } })
      .select('-password')
      .sort({ createdAt: -1 })
      .limit(10);

    res.json({
      totalUsers,
      totalProjects,
      totalNotes,
      totalMessages,
      recentUsers,
    });
  } catch (err) {
    res.status(500).json({ message: 'Error fetching admin stats', error: err.message });
  }
};

// GET /api/admin/users
const getAllStudents = async (req, res) => {
  try {
    const students = await User.find({ email: { $ne: 'ai@peervo.bot' } })
      .select('-password')
      .sort({ createdAt: -1 });

    res.json(students);
  } catch (err) {
    res.status(500).json({ message: 'Error fetching student list', error: err.message });
  }
};

// DELETE /api/admin/user/:id
const deleteUser = async (req, res) => {
  try {
    const userId = req.params.id;

    if (!mongoose.Types.ObjectId.isValid(userId)) {
      return res.status(400).json({ message: 'Invalid student user ID' });
    }

    if (userId === req.user._id.toString()) {
      return res.status(400).json({ message: 'Admins cannot delete their own account' });
    }

    const user = await User.findByIdAndDelete(userId);
    if (!user) {
      return res.status(404).json({ message: 'User not found or already deleted' });
    }

    // Collect owned project/note IDs so other users' bookmarks & notifications are also cleaned up
    const [ownedProjects, ownedNotes] = await Promise.all([
      Project.find({ owner: userId }).select('_id screenshot'),
      Note.find({ uploadedBy: userId }).select('_id fileUrl'),
    ]);
    const projectIds = ownedProjects.map((p) => p._id);
    const noteIds = ownedNotes.map((n) => n._id);

    // Cascade delete user projects, notes, bookmarks, notifications, messages, and orphaned chats
    await Promise.all([
      Project.deleteMany({ owner: userId }),
      Note.deleteMany({ uploadedBy: userId }),
      Bookmark.deleteMany({
        $or: [
          { userId },
          ...(projectIds.length ? [{ itemType: 'project', itemId: { $in: projectIds } }] : []),
          ...(noteIds.length ? [{ itemType: 'note', itemId: { $in: noteIds } }] : []),
        ],
      }),
      Notification.deleteMany({
        $or: [
          { userId },
          { fromUser: userId },
          ...(projectIds.length ? [{ 'itemRef.itemType': 'project', 'itemRef.itemId': { $in: projectIds } }] : []),
          ...(noteIds.length ? [{ 'itemRef.itemType': 'note', 'itemRef.itemId': { $in: noteIds } }] : []),
        ],
      }),
      Message.deleteMany({ senderId: userId }),
      Comment.deleteMany({ author: userId }),
      Chat.updateMany({ participants: userId }, { $pull: { participants: userId } }),
    ]);
    await Chat.deleteMany({ $expr: { $lt: [{ $size: '$participants' }, 2] } });
    await Promise.all([
      ...ownedProjects.map((project) => deleteUploadAsset(project.screenshot)),
      ...ownedNotes.map((note) => deleteUploadAsset(note.fileUrl)),
    ]);

    res.json({ message: 'Student user and all associated records deleted successfully' });
  } catch (err) {
    res.status(500).json({ message: 'Error deleting user', error: err.message });
  }
};

module.exports = {
  getAdminContent,
  getAdminStats,
  getAllStudents,
  deleteUser,
};
