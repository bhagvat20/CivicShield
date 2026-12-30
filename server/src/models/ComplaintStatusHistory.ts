import mongoose, { Schema, Document, Types } from 'mongoose';
import { COMPLAINT_STATUSES, ComplaintStatus, USER_ROLES, UserRole } from '../utils/constants';

export interface IComplaintStatusHistory extends Document {
  complaintId: Types.ObjectId;
  fromStatus?: ComplaintStatus | null;
  toStatus: ComplaintStatus;
  changedBy: Types.ObjectId;
  changedByName: string;
  changedByRole: UserRole;
  explanation: string;
  metadata?: Record<string, unknown>;
  createdAt: Date;
}

const ComplaintStatusHistorySchema = new Schema<IComplaintStatusHistory>(
  {
    complaintId: { type: Schema.Types.ObjectId, ref: 'Complaint', required: true, index: true },
    fromStatus: { type: String, enum: [...COMPLAINT_STATUSES, null], default: null },
    toStatus: { type: String, enum: COMPLAINT_STATUSES, required: true },
    changedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    changedByName: { type: String, required: true },
    changedByRole: { type: String, enum: USER_ROLES, required: true },
    explanation: { type: String, required: true, maxlength: 1000 },
    metadata: { type: Schema.Types.Mixed, default: {} },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

ComplaintStatusHistorySchema.index({ complaintId: 1, createdAt: -1 });

export const ComplaintStatusHistory = mongoose.model<IComplaintStatusHistory>(
  'ComplaintStatusHistory',
  ComplaintStatusHistorySchema
);
