import mongoose, { Schema, Document, Types } from 'mongoose';
import { PRIORITY_LEVELS, PriorityLevel, USER_ROLES, UserRole } from '../utils/constants';

export interface IEscalationRule {
  level: number;
  triggerAfterPercentOfSLA: number;
  notifyRoles: UserRole[];
  label: string;
}

export interface ISLAConfiguration extends Document {
  priority: PriorityLevel;
  targetHours: number;
  warningThresholdPercent: number;
  escalationRules: IEscalationRule[];
  isActive: boolean;
  updatedBy?: Types.ObjectId | null;
  createdAt: Date;
  updatedAt: Date;
}

const EscalationRuleSchema = new Schema<IEscalationRule>(
  {
    level: { type: Number, required: true, min: 1, max: 5 },
    triggerAfterPercentOfSLA: { type: Number, required: true, min: 50, max: 500 },
    notifyRoles: [{ type: String, enum: USER_ROLES }],
    label: { type: String, required: true },
  },
  { _id: false }
);

const SLAConfigurationSchema = new Schema<ISLAConfiguration>(
  {
    priority: { type: String, enum: PRIORITY_LEVELS, required: true, unique: true },
    targetHours: { type: Number, required: true, min: 1, max: 720 },
    warningThresholdPercent: { type: Number, default: 75, min: 25, max: 95 },
    escalationRules: { type: [EscalationRuleSchema], default: [] },
    isActive: { type: Boolean, default: true },
    updatedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true }
);

export const SLAConfiguration = mongoose.model<ISLAConfiguration>(
  'SLAConfiguration',
  SLAConfigurationSchema
);
