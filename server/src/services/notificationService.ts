import nodemailer from 'nodemailer';
import { Types } from 'mongoose';
import { Notification, User } from '../models';
import { env } from '../config/env';
import { emitToUser } from './socketService';

export type NotificationType =
  | 'status_change'
  | 'assignment'
  | 'verification'
  | 'escalation'
  | 'resolution'
  | 'duplicate'
  | 'feedback'
  | 'sla_warning'
  | 'system';

let mailTransporter: nodemailer.Transporter | null = null;
function getMailer(): nodemailer.Transporter | null {
  if (!env.smtp.host || !env.smtp.user) return null;
  if (!mailTransporter) {
    mailTransporter = nodemailer.createTransport({
      host: env.smtp.host,
      port: env.smtp.port,
      secure: env.smtp.port === 465,
      auth: { user: env.smtp.user, pass: env.smtp.pass },
    });
  }
  return mailTransporter;
}

export async function createNotification(params: {
  recipientId: string | Types.ObjectId;
  complaintId?: string | Types.ObjectId | null;
  type: NotificationType;
  title: string;
  message: string;
  metadata?: Record<string, unknown>;
}) {
  const notif = await Notification.create({
    recipientId: params.recipientId,
    complaintId: params.complaintId || null,
    type: params.type,
    title: params.title,
    message: params.message,
    metadata: params.metadata || {},
  });

  const recipientIdStr = params.recipientId.toString();
  emitToUser(recipientIdStr, 'notification:new', {
    _id: notif._id,
    complaintId: notif.complaintId,
    type: notif.type,
    title: notif.title,
    message: notif.message,
    isRead: notif.isRead,
    metadata: notif.metadata,
    createdAt: notif.createdAt,
  });

  const mailer = getMailer();
  if (mailer) {
    User.findById(params.recipientId)
      .select('email notificationPreferences')
      .then((user) => {
        if (user?.email && user.notificationPreferences?.email) {
          mailer
            .sendMail({
              from: env.smtp.from,
              to: user.email,
              subject: `[CivicShield] ${params.title}`,
              text: params.message,
            })
            .catch(() => {});
        }
      })
      .catch(() => {});
  }

  return notif;
}

export async function notifyDepartmentOfficers(
  departmentId: string | Types.ObjectId,
  params: {
    complaintId?: string | Types.ObjectId | null;
    type: NotificationType;
    title: string;
    message: string;
    metadata?: Record<string, unknown>;
  }
): Promise<string[]> {
  const officers = await User.find({
    role: 'officer',
    departmentId,
    isActive: true,
  }).select('_id');

  const ids: string[] = [];
  await Promise.all(
    officers.map(async (officer) => {
      ids.push(officer._id.toString());
      await createNotification({ recipientId: officer._id, ...params });
    })
  );
  return ids;
}

export async function notifyAdmins(params: {
  complaintId?: string | Types.ObjectId | null;
  type: NotificationType;
  title: string;
  message: string;
  metadata?: Record<string, unknown>;
}): Promise<string[]> {
  const admins = await User.find({ role: 'admin', isActive: true }).select('_id');
  const ids: string[] = [];
  await Promise.all(
    admins.map(async (admin) => {
      ids.push(admin._id.toString());
      await createNotification({ recipientId: admin._id, ...params });
    })
  );
  return ids;
}
