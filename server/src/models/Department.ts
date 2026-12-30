import mongoose, { Schema, Document, Types } from 'mongoose';

export interface IDepartment extends Document {
  name: string;
  code: string;
  description: string;
  contactEmail: string;
  contactPhone: string;
  headOfficerId?: Types.ObjectId | null;
  slaMultiplier: number;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const DepartmentSchema = new Schema<IDepartment>(
  {
    name: { type: String, required: true, unique: true, trim: true },
    code: { type: String, required: true, unique: true, uppercase: true, trim: true },
    description: { type: String, default: '' },
    contactEmail: { type: String, required: true, lowercase: true, trim: true },
    contactPhone: { type: String, default: '' },
    headOfficerId: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    slaMultiplier: { type: Number, default: 1, min: 0.5, max: 3 },
    isActive: { type: Boolean, default: true, index: true },
  },
  { timestamps: true }
);

export const Department = mongoose.model<IDepartment>('Department', DepartmentSchema);
