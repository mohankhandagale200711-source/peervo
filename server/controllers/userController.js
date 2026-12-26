const mongoose = require('mongoose');
const User = require('../models/User');
const Project = require('../models/Project');
const Note = require('../models/Note');
const { isAdminUser } = require('../config/adminConfig');
const { escapeRegex } = require('../utils/escapeRegex');
const { sanitizeUrl } = require('../utils/sanitizeUrl');
const { deleteUploadAsset } = require('../utils/contentCleanup');

// @desc    Get user profile by ID with projects & notes
// @route   GET /api/users/:id
// @access  Public / Protected
const getUserById = async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ message: 'Invalid user ID' });
    }
    const user = await User.findById(req.params.id).select('-password');
    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    const projects = await Project.find({ owner: req.params.id }).sort({ createdAt: -1 });
    const notes = await Note.find({ uploadedBy: req.params.id }).sort({ createdAt: -1 });

    res.json({
      ...user.toObject(),
      isAdmin: isAdminUser(user),
      projects,
      notes,
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Update user profile
// @route   PUT /api/users/:id
// @access  Private
const updateProfile = async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ message: 'Invalid user ID' });
    }
    const user = await User.findById(req.params.id);

    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    if (user._id.toString() !== req.user._id.toString()) {
      return res.status(403).json({ message: 'Not authorized to update this profile' });
    }
    const previousProfilePic = user.profilePic;

    const { name, bio, skills, education } = req.body;
    if (name !== undefined) {
      const cleanName = String(name).trim();
      if (!cleanName || cleanName.length > 80) {
        return res.status(400).json({ message: 'Name is required and must be 80 characters or fewer' });
      }
    }
    if (bio !== undefined && String(bio).length > 1000) {
      return res.status(400).json({ message: 'Bio must be 1000 characters or fewer' });
    }
    if (education !== undefined && String(education).length > 200) {
      return res.status(400).json({ message: 'Education must be 200 characters or fewer' });
    }

    if (name) user.name = name;
    if (bio !== undefined) user.bio = bio;
    if (education !== undefined) user.education = education;
    if (skills !== undefined) {
      user.skills = Array.isArray(skills)
        ? skills.map((s) => (typeof s === 'string' ? s.trim() : s)).filter(Boolean)
        : (typeof skills === 'string' ? skills.split(',').map((s) => s.trim()).filter(Boolean) : []);
    }

    if (req.file) {
      user.profilePic = req.file.secure_url || req.file.path || `/uploads/${req.file.filename}`;
    } else if (req.body.profilePic) {
      const safePic = sanitizeUrl(req.body.profilePic, { allowRelativeUpload: true });
      if (safePic === null) {
        return res.status(400).json({ message: 'Profile picture URL must start with http:// or https://' });
      }
      user.profilePic = safePic;
    }

    const updatedUser = await user.save();
    if (previousProfilePic && previousProfilePic !== updatedUser.profilePic) {
      await deleteUploadAsset(previousProfilePic);
    }
    const userObject = updatedUser.toObject();
    delete userObject.password;
    userObject.isAdmin = isAdminUser(updatedUser);

    res.json(userObject);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Search students by name or skill
// @route   GET /api/users/search
// @access  Public
const searchUsers = async (req, res) => {
  try {
    const { name, skill, query } = req.query;
    let filter = {};

    const searchQuery = query || name;
    if (searchQuery) {
      const safeSearch = escapeRegex(searchQuery);
      filter.$or = [
        { name: { $regex: safeSearch, $options: 'i' } },
        { skills: { $regex: safeSearch, $options: 'i' } },
      ];
    }

    if (skill) {
      filter.skills = { $regex: escapeRegex(skill), $options: 'i' };
    }

    const users = await User.find(filter).select('-password').sort({ name: 1 });
    res.json(users);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

module.exports = {
  getUserById,
  updateProfile,
  searchUsers,
};
