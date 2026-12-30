import mongoose, { Schema, Document, Types } from 'mongoose';

export interface INotification extends Document {
  recipientId: Types.ObjectId;
  complaintId?: Types.ObjectId | null;
  type:
    | 'status_change'
    | 'assignment'
    | 'verification'
    | 'escalation'
    | 'resolution'
    | 'duplicate'
    | 'feedback'
    | 'sla_warning'
    | 'system';
  title: string;
  message: string;
  isRead: boolean;
  readAt?: Date | null;
  metadata?: Record<string, unknown>;
  createdAt: Date;
}

const NotificationSchema = new Schema<INotification>(
  {
    recipientId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    complaintId: { type: Schema.Types.ObjectId, ref: 'Complaint', default: null },
    type: {
      type: String,
      enum: [
        'status_change',
        'assignment',
        'verification',
        'escalation',
        'resolution',
        'duplicate',
        'feedback',
        'sla_warning',
        'system',
      ],
      default: 'system',
    },
    title: { type: String, required: true, maxlength: 160 },
    message: { type: String, required: true, maxlength: 1000 },
    isRead: { type: Boolean, default: false, index: true },
    readAt: { type: Date, default: null },
    metadata: { type: Schema.Types.Mixed, default: {} },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

NotificationSchema.index({ recipientId: 1, isRead: 1, createdAt: -1 });

export const Notification = mongoose.model<INotification>('Notification', NotificationSchema);
