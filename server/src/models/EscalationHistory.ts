import mongoose, { Schema, Document, Types } from 'mongoose';

export interface IEscalationHistory extends Document {
  complaintId: Types.ObjectId;
  departmentId: Types.ObjectId;
  level: number;
  ruleLabel: string;
  reason: string;
  triggeredBy: 'system_cron' | 'manual';
  triggeredByUserId?: Types.ObjectId | null;
  notifiedUserIds: Types.ObjectId[];
  createdAt: Date;
}

const EscalationHistorySchema = new Schema<IEscalationHistory>(
  {
    complaintId: { type: Schema.Types.ObjectId, ref: 'Complaint', required: true, index: true },
    departmentId: { type: Schema.Types.ObjectId, ref: 'Department', required: true, index: true },
    level: { type: Number, required: true, min: 1 },
    ruleLabel: { type: String, required: true },
    reason: { type: String, required: true },
    triggeredBy: { type: String, enum: ['system_cron', 'manual'], default: 'system_cron' },
    triggeredByUserId: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    notifiedUserIds: [{ type: Schema.Types.ObjectId, ref: 'User' }],
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

EscalationHistorySchema.index({ createdAt: -1 });
EscalationHistorySchema.index({ complaintId: 1, level: -1 });

export const EscalationHistory = mongoose.model<IEscalationHistory>(
  'EscalationHistory',
  EscalationHistorySchema
);
