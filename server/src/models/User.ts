import mongoose, { Schema, Document, Types } from 'mongoose';
import { USER_ROLES, UserRole } from '../utils/constants';

export interface IUser extends Document {
  name: string;
  email: string;
  passwordHash: string;
  phone: string;
  role: UserRole;
  departmentId?: Types.ObjectId | null;
  ward?: string;
  badgeNumber?: string;
  isActive: boolean;
  lastLoginAt?: Date;
  notificationPreferences: {
    inApp: boolean;
    email: boolean;
  };
  createdAt: Date;
  updatedAt: Date;
}

const UserSchema = new Schema<IUser>(
  {
    name: { type: String, required: true, trim: true, maxlength: 120 },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true, select: false },
    phone: { type: String, trim: true, default: '' },
    role: { type: String, enum: USER_ROLES, default: 'citizen', index: true },
    departmentId: { type: Schema.Types.ObjectId, ref: 'Department', default: null, index: true },
    ward: { type: String, trim: true, default: '' },
    badgeNumber: { type: String, trim: true, default: '' },
    isActive: { type: Boolean, default: true, index: true },
    lastLoginAt: { type: Date },
    notificationPreferences: {
      inApp: { type: Boolean, default: true },
      email: { type: Boolean, default: false },
    },
  },
  { timestamps: true }
);

UserSchema.index({ role: 1, departmentId: 1 });

export const User = mongoose.model<IUser>('User', UserSchema);
