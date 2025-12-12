import { Router, Request, Response, NextFunction } from 'express';
import { Container } from 'typedi';
import { NotificationService } from '../services/notification.service';
import { requireAuth } from '../middlewares/auth.middleware';

const router = Router();
const notificationService = Container.get(NotificationService);

// Get all notifications
router.get('/', requireAuth, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const userId = (req as any).user.userId;
    const limit = Math.min(parseInt(req.query.limit as string) || 20, 100);
    const offset = parseInt(req.query.offset as string) || 0;
    
    const notifications = await notificationService.getNotifications(userId, limit, offset);
    res.json({
      success: true,
      data: notifications,
    });
  } catch (error) {
    next(error);
  }
});

// Get unread notifications
router.get('/unread', requireAuth, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const userId = (req as any).user.userId;
    const notifications = await notificationService.getUnreadNotifications(userId);
    res.json({
      success: true,
      data: notifications,
    });
  } catch (error) {
    next(error);
  }
});

// Get unread count
router.get('/unread/count', requireAuth, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const userId = (req as any).user.userId;
    const count = await notificationService.getUnreadCount(userId);
    res.json({
      success: true,
      data: { count },
    });
  } catch (error) {
    next(error);
  }
});

// Mark notification as read
router.patch('/:notificationId/read', requireAuth, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const notification = await notificationService.markAsRead(req.params.notificationId);
    res.json({
      success: true,
      data: notification,
    });
  } catch (error) {
    next(error);
  }
});

// Mark all as read
router.patch('/read-all', requireAuth, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const userId = (req as any).user.userId;
    await notificationService.markAllAsRead(userId);
    res.json({
      success: true,
      message: 'All notifications marked as read',
    });
  } catch (error) {
    next(error);
  }
});

// Delete notification
router.delete('/:notificationId', requireAuth, async (req: Request, res: Response, next: NextFunction) => {
  try {
    await notificationService.deleteNotification(req.params.notificationId);
    res.json({
      success: true,
      message: 'Notification deleted',
    });
  } catch (error) {
    next(error);
  }
});

export default router;
