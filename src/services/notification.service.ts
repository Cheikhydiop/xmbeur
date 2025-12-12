import { Service } from 'typedi';
import { PrismaClient, NotificationType } from '@prisma/client';
import logger from '../utils/logger';

@Service()
export class NotificationService {
  constructor(private prisma: PrismaClient) {}

  async createNotification(userId: string, type: NotificationType, title: string, message: string) {
    try {
      const notification = await this.prisma.notification.create({
        data: {
          userId,
          type,
          title,
          message,
        },
      });
      logger.info(`Notification created for user ${userId}: ${type}`);
      return notification;
    } catch (error) {
      logger.error('Error creating notification', error);
      throw error;
    }
  }

  async getNotifications(userId: string, limit: number = 20, offset: number = 0) {
    try {
      const notifications = await this.prisma.notification.findMany({
        where: { userId },
        take: limit,
        skip: offset,
        orderBy: { createdAt: 'desc' },
      });
      return notifications;
    } catch (error) {
      logger.error('Error fetching notifications', error);
      throw error;
    }
  }

  async getUnreadNotifications(userId: string) {
    try {
      const notifications = await this.prisma.notification.findMany({
        where: { userId, isRead: false },
        orderBy: { createdAt: 'desc' },
      });
      return notifications;
    } catch (error) {
      logger.error('Error fetching unread notifications', error);
      throw error;
    }
  }

  async markAsRead(notificationId: string) {
    try {
      const notification = await this.prisma.notification.update({
        where: { id: notificationId },
        data: {
          isRead: true,
          readAt: new Date(),
        },
      });
      logger.info(`Notification marked as read: ${notificationId}`);
      return notification;
    } catch (error) {
      logger.error('Error marking notification as read', error);
      throw error;
    }
  }

  async markAllAsRead(userId: string) {
    try {
      const result = await this.prisma.notification.updateMany({
        where: { userId, isRead: false },
        data: {
          isRead: true,
          readAt: new Date(),
        },
      });
      logger.info(`Marked ${result.count} notifications as read for user ${userId}`);
      return result;
    } catch (error) {
      logger.error('Error marking all notifications as read', error);
      throw error;
    }
  }

  async deleteNotification(notificationId: string) {
    try {
      await this.prisma.notification.delete({
        where: { id: notificationId },
      });
      logger.info(`Notification deleted: ${notificationId}`);
    } catch (error) {
      logger.error('Error deleting notification', error);
      throw error;
    }
  }

  async getUnreadCount(userId: string) {
    try {
      const count = await this.prisma.notification.count({
        where: { userId, isRead: false },
      });
      return count;
    } catch (error) {
      logger.error('Error getting unread count', error);
      throw error;
    }
  }
}
