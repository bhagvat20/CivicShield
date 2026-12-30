import mongoose, { Schema, Document, Types } from 'mongoose';

export interface ISystemSetting extends Document {
  key: string;
  duplicateDetection: {
    distanceMeters: number;
    timeWindowDays: number;
    textSimilarityThreshold: number;
    combinedScoreThreshold: number;
  };
  riskWeights: {
    category: number;
    severity: number;
    publicSafety: number;
    affectedPeople: number;
    issueAge: number;
    locationSensitivity: number;
    repeatedReports: number;
  };
  priorityThresholds: {
    critical: number;
    high: number;
    medium: number;
  };
  hotspot: {
    gridSizeDegrees: number;
    minComplaintsForHotspot: number;
    zScoreThreshold: number;
  };
  updatedBy?: Types.ObjectId | null;
  updatedAt: Date;
}

const SystemSettingSchema = new Schema<ISystemSetting>(
  {
    key: { type: String, default: 'global', unique: true },
    duplicateDetection: {
      distanceMeters: { type: Number, default: 300, min: 25, max: 5000 },
      timeWindowDays: { type: Number, default: 30, min: 1, max: 365 },
      textSimilarityThreshold: { type: Number, default: 0.18, min: 0.05, max: 1 },
      combinedScoreThreshold: { type: Number, default: 0.45, min: 0.15, max: 0.95 },
    },
    riskWeights: {
      category: { type: Number, default: 0.15 },
      severity: { type: Number, default: 0.2 },
      publicSafety: { type: Number, default: 0.22 },
      affectedPeople: { type: Number, default: 0.13 },
      issueAge: { type: Number, default: 0.08 },
      locationSensitivity: { type: Number, default: 0.12 },
      repeatedReports: { type: Number, default: 0.1 },
    },
    priorityThresholds: {
      critical: { type: Number, default: 75 },
      high: { type: Number, default: 55 },
      medium: { type: Number, default: 35 },
    },
    hotspot: {
      gridSizeDegrees: { type: Number, default: 0.012 },
      minComplaintsForHotspot: { type: Number, default: 2 },
      zScoreThreshold: { type: Number, default: 1.0 },
    },
    updatedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true }
);

export const SystemSetting = mongoose.model<ISystemSetting>('SystemSetting', SystemSettingSchema);
