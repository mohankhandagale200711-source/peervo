const mongoose = require('mongoose');

const commentSchema = new mongoose.Schema({
  itemType: { type: String, enum: ['project', 'note'], required: true },
  itemId: { type: mongoose.Schema.Types.ObjectId, required: true },
  author: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  parentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Comment', default: null },
  text: { type: String, required: true, trim: true, maxlength: 2000 },
}, { timestamps: true });
commentSchema.index({ itemType: 1, itemId: 1, createdAt: 1 });
module.exports = mongoose.model('Comment', commentSchema);
