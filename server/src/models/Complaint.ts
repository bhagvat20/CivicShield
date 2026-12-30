import mongoose, { Schema, Document, Types } from 'mongoose';
import {
  COMPLAINT_STATUSES,
  ComplaintStatus,
  PRIORITY_LEVELS,
  PriorityLevel,
} from '../utils/constants';

export interface IRiskFactorBreakdown {
  factor: string;
  rawValue: string;
  normalizedScore: number; // 0-100
  weight: number; // 0-1
  weightedContribution: number; // 0-100
  explanation: string;
}

export interface IComplaint extends Document {
  trackingNumber: string;
  title: string;
  description: string;
  categoryId: Types.ObjectId;
  departmentId: Types.ObjectId;
  reporterId: Types.ObjectId;
  assignedOfficerId?: Types.ObjectId | null;
  assignedWorkerId?: Types.ObjectId | null;
  location: {
    type: 'Point';
    coordinates: [number, number]; // [lng, lat]
  };
  address: string;
  ward: string;
  landmark?: string;
  incidentDate: Date;
  contactPhone: string;
  contactEmail: string;
  status: ComplaintStatus;
  severity: number; // 1-5
  publicSafetyImpact: number; // 1-5
  affectedPeopleCount: number;
  locationSensitivity: number; // 1-5
  priority: PriorityLevel;
  riskScore: number; // 0-100
  riskBreakdown: IRiskFactorBreakdown[];
  riskModelLabel: string;
  duplicateOf?: Types.ObjectId | null;
  duplicateCount: number;
  slaConfigId?: Types.ObjectId | null;
  slaStartTime: Date;
  slaDueDate: Date;
  slaTargetHours: number;
  slaBreached: boolean;
  slaWarningTriggered: boolean;
  escalatedLevel: number;
  verificationStatus: 'Pending' | 'Verified' | 'Flagged';
  verifiedBy?: Types.ObjectId | null;
  verifiedAt?: Date;
  verificationNotes?: string;
  completionSummary?: string;
  resolvedAt?: Date;
  reopenedCount: number;
  createdAt: Date;
  updatedAt: Date;
}

const RiskBreakdownSchema = new Schema<IRiskFactorBreakdown>(
  {
    factor: { type: String, required: true },
    rawValue: { type: String, required: true },
    normalizedScore: { type: Number, required: true },
    weight: { type: Number, required: true },
    weightedContribution: { type: Number, required: true },
    explanation: { type: String, required: true },
  },
  { _id: false }
);

const ComplaintSchema = new Schema<IComplaint>(
  {
    trackingNumber: { type: String, required: true, unique: true, index: true },
    title: { type: String, required: true, trim: true, maxlength: 160 },
    description: { type: String, required: true, trim: true, maxlength: 4000 },
    categoryId: { type: Schema.Types.ObjectId, ref: 'ComplaintCategory', required: true, index: true },
    departmentId: { type: Schema.Types.ObjectId, ref: 'Department', required: true, index: true },
    reporterId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    assignedOfficerId: { type: Schema.Types.ObjectId, ref: 'User', default: null, index: true },
    assignedWorkerId: { type: Schema.Types.ObjectId, ref: 'User', default: null, index: true },
    location: {
      type: { type: String, enum: ['Point'], required: true, default: 'Point' },
      coordinates: {
        type: [Number],
        required: true,
        validate: {
          validator: (coords: number[]) =>
            Array.isArray(coords) &&
            coords.length === 2 &&
            coords[0] >= -180 &&
            coords[0] <= 180 &&
            coords[1] >= -90 &&
            coords[1] <= 90,
          message: 'Coordinates must be [longitude, latitude] within valid bounds',
        },
      },
    },
    address: { type: String, required: true, trim: true, maxlength: 400 },
    ward: { type: String, required: true, trim: true, index: true },
    landmark: { type: String, trim: true, default: '' },
    incidentDate: { type: Date, required: true, default: Date.now },
    contactPhone: { type: String, trim: true, default: '' },
    contactEmail: { type: String, trim: true, lowercase: true, default: '' },
    status: { type: String, enum: COMPLAINT_STATUSES, default: 'Submitted', index: true },
    severity: { type: Number, min: 1, max: 5, default: 3 },
    publicSafetyImpact: { type: Number, min: 1, max: 5, default: 3 },
    affectedPeopleCount: { type: Number, min: 1, max: 1000000, default: 25 },
    locationSensitivity: { type: Number, min: 1, max: 5, default: 2 },
    priority: { type: String, enum: PRIORITY_LEVELS, default: 'Medium', index: true },
    riskScore: { type: Number, min: 0, max: 100, default: 50, index: true },
    riskBreakdown: { type: [RiskBreakdownSchema], default: [] },
    riskModelLabel: {
      type: String,
      default: 'Deterministic Weighted Risk Model (Configurable Rules Engine)',
    },
    duplicateOf: { type: Schema.Types.ObjectId, ref: 'Complaint', default: null, index: true },
    duplicateCount: { type: Number, default: 0, min: 0 },
    slaConfigId: { type: Schema.Types.ObjectId, ref: 'SLAConfiguration', default: null },
    slaStartTime: { type: Date, required: true, default: Date.now },
    slaDueDate: { type: Date, required: true, index: true },
    slaTargetHours: { type: Number, required: true, default: 120 },
    slaBreached: { type: Boolean, default: false, index: true },
    slaWarningTriggered: { type: Boolean, default: false },
    escalatedLevel: { type: Number, default: 0, min: 0 },
    verificationStatus: { type: String, enum: ['Pending', 'Verified', 'Flagged'], default: 'Pending' },
    verifiedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    verifiedAt: { type: Date },
    verificationNotes: { type: String, default: '' },
    completionSummary: { type: String, default: '' },
    resolvedAt: { type: Date },
    reopenedCount: { type: Number, default: 0 },
  },
  { timestamps: true }
);

// Geospatial + compound operational indexes
ComplaintSchema.index({ location: '2dsphere' });
ComplaintSchema.index({ status: 1, priority: 1, createdAt: -1 });
ComplaintSchema.index({ departmentId: 1, status: 1, createdAt: -1 });
ComplaintSchema.index({ categoryId: 1, createdAt: -1 });
ComplaintSchema.index({ reporterId: 1, createdAt: -1 });
ComplaintSchema.index({ slaBreached: 1, slaDueDate: 1 });
ComplaintSchema.index({ ward: 1, status: 1 });

export const Complaint = mongoose.model<IComplaint>('Complaint', ComplaintSchema);
