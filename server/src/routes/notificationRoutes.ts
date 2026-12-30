import { Router } from 'express';
import { Notification } from '../models';
import { authenticate, AuthRequest } from '../middleware/auth';
import { AppError, asyncHandler } from '../utils/errors';

const router = Router();

router.get(
  '/',
  authenticate,
  asyncHandler(async (req: AuthRequest, res) => {
    const limit = Math.min(100, Math.max(1, Number(req.query.limit || 40)));
    const filter: Record<string, unknown> = { recipientId: req.user!._id };
    if (req.query.unreadOnly === 'true') filter.isRead = false;

    const [items, unreadCount] = await Promise.all([
      Notification.find(filter)
        .populate('complaintId', 'trackingNumber title status priority')
        .sort({ createdAt: -1 })
        .limit(limit)
        .lean(),
      Notification.countDocuments({ recipientId: req.user!._id, isRead: false }),
    ]);

    res.json({ success: true, data: { items, unreadCount } });
  })
);

router.patch(
  '/read-all',
  authenticate,
  asyncHandler(async (req: AuthRequest, res) => {
    await Notification.updateMany(
      { recipientId: req.user!._id, isRead: false },
      { $set: { isRead: true, readAt: new Date() } }
    );
    res.json({ success: true, message: 'All notifications marked as read' });
  })
);

router.patch(
  '/:id/read',
  authenticate,
  asyncHandler(async (req: AuthRequest, res) => {
    const notif = await Notification.findOneAndUpdate(
      { _id: req.params.id, recipientId: req.user!._id },
      { $set: { isRead: true, readAt: new Date() } },
      { new: true }
    );
    if (!notif) throw new AppError('Notification not found', 404, 'NOT_FOUND');
    res.json({ success: true, data: notif });
  })
);

export default router;
