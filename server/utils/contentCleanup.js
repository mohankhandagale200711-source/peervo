const Bookmark = require('../models/Bookmark');
const Notification = require('../models/Notification');
const Comment = require('../models/Comment');
const fs = require('fs');
const path = require('path');
const cloudinary = require('cloudinary').v2;

if (process.env.CLOUDINARY_CLOUD_NAME && process.env.CLOUDINARY_API_KEY && process.env.CLOUDINARY_API_SECRET) {
  cloudinary.config({
    cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
    api_key: process.env.CLOUDINARY_API_KEY,
    api_secret: process.env.CLOUDINARY_API_SECRET,
  });
}

const deleteUploadAsset = async (fileUrl) => {
  if (!fileUrl) return;

  if (fileUrl.startsWith('/uploads/')) {
    const filename = path.basename(fileUrl);
    await fs.promises.unlink(path.join(__dirname, '../uploads', filename)).catch(() => {});
    return;
  }

  if (!fileUrl.includes('res.cloudinary.com/') || !process.env.CLOUDINARY_CLOUD_NAME) return;

  try {
    const parsed = new URL(fileUrl);
    const marker = '/upload/';
    const uploadIndex = parsed.pathname.indexOf(marker);
    if (uploadIndex === -1) return;

    let assetPath = parsed.pathname.slice(uploadIndex + marker.length);
    assetPath = assetPath.replace(/^v\d+\//, '');
    const parts = assetPath.split('/');
    const isImage = parsed.pathname.includes('/image/upload/');
    const publicId = isImage
      ? parts.join('/').replace(/\.[^.]+$/, '')
      : parts.join('/');
    await cloudinary.uploader.destroy(publicId, {
      resource_type: isImage ? 'image' : 'raw',
      invalidate: true,
    });
  } catch (error) {
    console.warn('Failed to delete uploaded asset:', error.message);
  }
};

const cleanupContentReferences = async (itemType, itemId) => {
  await Promise.all([
    Bookmark.deleteMany({ itemType, itemId }),
    Comment.deleteMany({ itemType, itemId }),
    Comment.deleteMany({ itemType, itemId }),
    Notification.deleteMany({
      'itemRef.itemType': itemType,
      'itemRef.itemId': itemId,
    }),
  ]);
};

module.exports = { cleanupContentReferences, deleteUploadAsset };
