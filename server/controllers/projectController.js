const mongoose = require('mongoose');
const Project = require('../models/Project');
const Notification = require('../models/Notification');
const { escapeRegex } = require('../utils/escapeRegex');
const { pageOptions, pageResult } = require('../utils/pagination');
const { sanitizeUrl } = require('../utils/sanitizeUrl');
const { isAdminUser } = require('../config/adminConfig');
const { cleanupContentReferences, deleteUploadAsset } = require('../utils/contentCleanup');

// @desc    Create a new project
// @route   POST /api/projects
// @access  Private
const createProject = async (req, res) => {
  try {
    const { title, description, techStack, githubLink, liveLink } = req.body;

    if (!title || !description) {
      return res.status(400).json({ message: 'Title and description are required' });
    }
    if (String(title).trim().length > 160) {
      return res.status(400).json({ message: 'Project title must be 160 characters or fewer' });
    }
    if (String(description).trim().length > 3000) {
      return res.status(400).json({ message: 'Description must be 3000 characters or fewer' });
    }

    const safeGithubLink = githubLink ? sanitizeUrl(githubLink) : '';
    const safeLiveLink = liveLink ? sanitizeUrl(liveLink) : '';
    if (safeGithubLink === null || safeLiveLink === null) {
      return res.status(400).json({ message: 'GitHub and live demo links must start with http:// or https://' });
    }

    let screenshotUrl = '';
    if (req.file) {
      screenshotUrl = req.file.secure_url || req.file.path || `/uploads/${req.file.filename}`;
    } else if (req.body.screenshot) {
      const safeScreenshot = sanitizeUrl(req.body.screenshot, { allowRelativeUpload: true });
      if (safeScreenshot === null) {
        return res.status(400).json({ message: 'Invalid screenshot URL' });
      }
      screenshotUrl = safeScreenshot;
    }

    const techArray = Array.isArray(techStack)
      ? techStack
      : (typeof techStack === 'string' ? techStack.split(',').map(s => s.trim()).filter(Boolean) : []);

    const project = await Project.create({
      title,
      description,
      techStack: techArray,
      githubLink: safeGithubLink,
      liveLink: safeLiveLink,
      screenshot: screenshotUrl,
      owner: req.user._id,
      likedBy: [],
    });

    const populatedProject = await Project.findById(project._id).populate('owner', 'name email profilePic');
    res.status(201).json(populatedProject);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Get all projects (with optional search/trending filter)
// @route   GET /api/projects
// @access  Public
const getProjects = async (req, res) => {
  try {
    const { search, tech, sort } = req.query;
    const pagination = pageOptions(req.query);
    let query = {};

    if (search) {
      const safeSearch = escapeRegex(search);
      query.$or = [
        { title: { $regex: safeSearch, $options: 'i' } },
        { description: { $regex: safeSearch, $options: 'i' } },
        { techStack: { $regex: safeSearch, $options: 'i' } },
      ];
    }

    if (tech) {
      query.techStack = { $regex: escapeRegex(tech), $options: 'i' };
    }

    let sortOptions = { createdAt: -1 };
    if (sort === 'trending') {
      const projects = await Project.aggregate([
        { $match: query },
        { $addFields: { likeCount: { $size: { $ifNull: ['$likedBy', []] } } } },
        { $sort: { likeCount: -1, createdAt: -1, _id: -1 } },
        ...(pagination ? [{ $skip: pagination.skip }] : []),
        { $limit: pagination ? pagination.limit + 1 : 200 },
        { $project: { likeCount: 0 } },
      ]);
      await Project.populate(projects, { path: 'owner', select: 'name email profilePic' });
      return res.json(pageResult(projects, pagination));
    }

    let projectQuery = Project.find(query)
      .populate('owner', 'name email profilePic')
      .sort(pagination ? { ...sortOptions, _id: -1 } : sortOptions);
    if (pagination) projectQuery = projectQuery.skip(pagination.skip);
    const projects = await projectQuery.limit(pagination ? pagination.limit + 1 : 200);

    res.json(pageResult(projects, pagination));
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Get single project by ID
// @route   GET /api/projects/:id
// @access  Public
const getProjectById = async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ message: 'Invalid project ID' });
    }
    const project = await Project.findById(req.params.id)
      .populate('owner', 'name email profilePic bio skills education')
      .populate('likedBy', 'name profilePic');

    if (!project) {
      return res.status(404).json({ message: 'Project not found' });
    }

    res.json(project);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Update project
// @route   PUT /api/projects/:id
// @access  Private
const updateProject = async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ message: 'Invalid project ID' });
    }
    const project = await Project.findById(req.params.id);

    if (!project) {
      return res.status(404).json({ message: 'Project not found' });
    }

    if (project.owner.toString() !== req.user._id.toString()) {
      return res.status(403).json({ message: 'Not authorized to update this project' });
    }

    const { title, description, techStack, githubLink, liveLink } = req.body;

    if (title) project.title = title;
    if (description) project.description = description;
    if (githubLink !== undefined) {
      const safeGithubLink = githubLink ? sanitizeUrl(githubLink) : '';
      if (safeGithubLink === null) {
        return res.status(400).json({ message: 'GitHub link must start with http:// or https://' });
      }
      project.githubLink = safeGithubLink;
    }
    if (liveLink !== undefined) {
      const safeLiveLink = liveLink ? sanitizeUrl(liveLink) : '';
      if (safeLiveLink === null) {
        return res.status(400).json({ message: 'Live demo link must start with http:// or https://' });
      }
      project.liveLink = safeLiveLink;
    }
    if (techStack) {
      project.techStack = Array.isArray(techStack)
        ? techStack
        : techStack.split(',').map(s => s.trim()).filter(Boolean);
    }

    const previousScreenshot = project.screenshot;
    if (req.file) {
      project.screenshot = req.file.secure_url || req.file.path || `/uploads/${req.file.filename}`;
    }

    const updatedProject = await project.save();
    if (typeof previousScreenshot === 'string' && previousScreenshot !== updatedProject.screenshot) {
      await deleteUploadAsset(previousScreenshot);
    }
    const populated = await Project.findById(updatedProject._id).populate('owner', 'name email profilePic');

    res.json(populated);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Delete project
// @route   DELETE /api/projects/:id
// @access  Private
const deleteProject = async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ message: 'Invalid project ID' });
    }
    const project = await Project.findById(req.params.id);

    if (!project) {
      return res.status(404).json({ message: 'Project not found' });
    }

    if (project.owner.toString() !== req.user._id.toString() && !isAdminUser(req.user)) {
      return res.status(403).json({ message: 'Not authorized to delete this project' });
    }

    await project.deleteOne();
    await cleanupContentReferences('project', project._id);
    await deleteUploadAsset(project.screenshot);
    res.json({ message: 'Project deleted successfully' });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Star / Like or Unstar project
// @route   PUT /api/projects/:id/star
// @access  Private
const starProject = async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ message: 'Invalid project ID' });
    }
    const project = await Project.findById(req.params.id);

    if (!project) {
      return res.status(404).json({ message: 'Project not found' });
    }

    const userId = req.user._id;
    const isLiked = project.likedBy.some(id => id.toString() === userId.toString());

    if (isLiked) {
      project.likedBy = project.likedBy.filter(id => id.toString() !== userId.toString());
    } else {
      project.likedBy.push(userId);

      // Create notification for owner if not self-star
      if (project.owner.toString() !== userId.toString()) {
        const notif = await Notification.create({
          userId: project.owner,
          type: 'star',
          fromUser: userId,
          itemRef: { itemType: 'project', itemId: project._id },
        });

        // Trigger Socket.IO event if io is attached to app
        const io = req.app.get('io');
        if (io) {
          const populatedNotif = await Notification.findById(notif._id).populate('fromUser', 'name profilePic');
          io.to(project.owner.toString()).emit('notification_received', populatedNotif);
        }
      }
    }

    await project.save();
    const updated = await Project.findById(project._id)
      .populate('owner', 'name email profilePic')
      .populate('likedBy', 'name profilePic');

    res.json(updated);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

module.exports = {
  createProject,
  getProjects,
  getProjectById,
  updateProject,
  deleteProject,
  starProject,
};
