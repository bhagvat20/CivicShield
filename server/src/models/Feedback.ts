import mongoose, { Schema, Document, Types } from 'mongoose';

export interface IFeedback extends Document {
  complaintId: Types.ObjectId;
  citizenId: Types.ObjectId;
  departmentId: Types.ObjectId;
  rating: number;
  timelinessRating: number;
  qualityRating: number;
  comment: string;
  reopened: boolean;
  reopenReason?: string;
  createdAt: Date;
}

const FeedbackSchema = new Schema<IFeedback>(
  {
    complaintId: { type: Schema.Types.ObjectId, ref: 'Complaint', required: true, index: true },
    citizenId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    departmentId: { type: Schema.Types.ObjectId, ref: 'Department', required: true, index: true },
    rating: { type: Number, required: true, min: 1, max: 5 },
    timelinessRating: { type: Number, required: true, min: 1, max: 5 },
    qualityRating: { type: Number, required: true, min: 1, max: 5 },
    comment: { type: String, default: '', maxlength: 1500 },
    reopened: { type: Boolean, default: false },
    reopenReason: { type: String, default: '', maxlength: 1000 },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

FeedbackSchema.index({ departmentId: 1, createdAt: -1 });

export const Feedback = mongoose.model<IFeedback>('Feedback', FeedbackSchema);
