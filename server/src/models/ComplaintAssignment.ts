import mongoose, { Schema, Document, Types } from 'mongoose';

export interface IComplaintAssignment extends Document {
  complaintId: Types.ObjectId;
  departmentId: Types.ObjectId;
  officerId?: Types.ObjectId | null;
  fieldWorkerId?: Types.ObjectId | null;
  assignedBy: Types.ObjectId;
  assignmentType: 'auto_route' | 'manual_reassign' | 'field_dispatch';
  notes: string;
  isActive: boolean;
  assignedAt: Date;
  unassignedAt?: Date | null;
}

const ComplaintAssignmentSchema = new Schema<IComplaintAssignment>(
  {
    complaintId: { type: Schema.Types.ObjectId, ref: 'Complaint', required: true, index: true },
    departmentId: { type: Schema.Types.ObjectId, ref: 'Department', required: true, index: true },
    officerId: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    fieldWorkerId: { type: Schema.Types.ObjectId, ref: 'User', default: null, index: true },
    assignedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    assignmentType: {
      type: String,
      enum: ['auto_route', 'manual_reassign', 'field_dispatch'],
      required: true,
    },
    notes: { type: String, default: '' },
    isActive: { type: Boolean, default: true, index: true },
    assignedAt: { type: Date, default: Date.now },
    unassignedAt: { type: Date, default: null },
  },
  { timestamps: false }
);

ComplaintAssignmentSchema.index({ complaintId: 1, assignedAt: -1 });

export const ComplaintAssignment = mongoose.model<IComplaintAssignment>(
  'ComplaintAssignment',
  ComplaintAssignmentSchema
);
