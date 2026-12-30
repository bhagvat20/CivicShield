import mongoose, { Schema, Document, Types } from 'mongoose';
import {
  EVIDENCE_STAGES,
  EvidenceStage,
  EVIDENCE_VERIFICATION_STATUSES,
  EvidenceVerificationStatus,
  USER_ROLES,
  UserRole,
} from '../utils/constants';

export interface IEvidence extends Document {
  complaintId: Types.ObjectId;
  uploadedBy: Types.ObjectId;
  uploadedByName: string;
  uploadedByRole: UserRole;
  stage: EvidenceStage;
  fileName: string;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  storagePath: string;
  url: string;
  caption: string;
  checksumSha256: string;
  verificationStatus: EvidenceVerificationStatus;
  verifiedBy?: Types.ObjectId | null;
  verifiedAt?: Date;
  verificationNotes?: string;
  isLocked: boolean;
  createdAt: Date;
}

const EvidenceSchema = new Schema<IEvidence>(
  {
    complaintId: { type: Schema.Types.ObjectId, ref: 'Complaint', required: true, index: true },
    uploadedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    uploadedByName: { type: String, required: true },
    uploadedByRole: { type: String, enum: USER_ROLES, required: true },
    stage: { type: String, enum: EVIDENCE_STAGES, required: true, default: 'submission', index: true },
    fileName: { type: String, required: true },
    originalName: { type: String, required: true },
    mimeType: { type: String, required: true },
    sizeBytes: { type: Number, required: true },
    storagePath: { type: String, required: true },
    url: { type: String, required: true },
    caption: { type: String, default: '', maxlength: 300 },
    checksumSha256: { type: String, required: true },
    verificationStatus: {
      type: String,
      enum: EVIDENCE_VERIFICATION_STATUSES,
      default: 'pending',
    },
    verifiedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    verifiedAt: { type: Date },
    verificationNotes: { type: String, default: '' },
    isLocked: { type: Boolean, default: true },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

EvidenceSchema.index({ complaintId: 1, stage: 1, createdAt: -1 });

export const Evidence = mongoose.model<IEvidence>('Evidence', EvidenceSchema);
