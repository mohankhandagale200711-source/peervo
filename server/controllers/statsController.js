const Project = require('../models/Project');
const Note = require('../models/Note');
const User = require('../models/User');

async function getStats(req, res) {
  try {
    const [projects, notes, students] = await Promise.all([
      Project.countDocuments(), Note.countDocuments(), User.countDocuments({ email: { $ne: 'ai@peervo.bot' } }),
    ]);
    res.json({ projects, notes, students });
  } catch (error) { res.status(500).json({ message: 'Could not load campus statistics.' }); }
}

module.exports = { getStats };
