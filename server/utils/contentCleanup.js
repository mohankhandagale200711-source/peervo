const Bookmark = require('../models/Bookmark');
const Notification = require('../models/Notification');

const cleanupContentReferences = async (itemType, itemId) => {
  await Promise.all([
    Bookmark.deleteMany({ itemType, itemId }),
    Notification.deleteMany({
      'itemRef.itemType': itemType,
      'itemRef.itemId': itemId,
    }),
  ]);
};

module.exports = { cleanupContentReferences };
