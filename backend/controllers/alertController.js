const Notification = require('../models/Notification');

const getNotifications = async (req, res, next) => {
  try {
    const { unreadOnly, unresolvedOnly, category } = req.query;
    const baseScope = { recipientRole: { $ne: 'vendor' } };
    const filter = { ...baseScope };
    if (unreadOnly === 'true') filter.isRead = false;
    if (unresolvedOnly === 'true') filter.isResolved = false;
    if (category && category !== 'All') filter.category = category;

    const [notifications, unreadCount, unresolvedCount] = await Promise.all([
      Notification.find(filter).sort({ alertDate: -1 }).limit(100).lean(),
      Notification.countDocuments({ ...baseScope, isRead: false }),
      Notification.countDocuments({ ...baseScope, isResolved: false }),
    ]);

    res.json({
      success: true,
      data: notifications,
      counts: { unreadCount, unresolvedCount },
    });
  } catch (error) {
    next(error);
  }
};

const markAsRead = async (req, res, next) => {
  try {
    const updated = await Notification.findByIdAndUpdate(
      req.params.id,
      { isRead: true },
      { new: true }
    );
    if (!updated) {
      return res.status(404).json({ success: false, message: 'Notification not found.' });
    }
    res.json({ success: true, data: updated });
  } catch (error) {
    next(error);
  }
};

const markAsResolved = async (req, res, next) => {
  try {
    const updated = await Notification.findByIdAndUpdate(
      req.params.id,
      { isResolved: true, isRead: true, resolvedAt: new Date() },
      { new: true }
    );
    if (!updated) {
      return res.status(404).json({ success: false, message: 'Notification not found.' });
    }
    res.json({ success: true, data: updated });
  } catch (error) {
    next(error);
  }
};

const markAllRead = async (req, res, next) => {
  try {
    await Notification.updateMany({ isRead: false }, { isRead: true });
    res.json({ success: true, message: 'All alerts marked as read.' });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getNotifications,
  markAsRead,
  markAsResolved,
  markAllRead,
};
