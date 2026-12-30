import mongoose, { Schema, Document, Types } from 'mongoose';

export interface IComplaintCategory extends Document {
  name: string;
  slug: string;
  description: string;
  defaultDepartmentId: Types.ObjectId;
  baseSeverity: number; // 1-5
  safetyImpactWeight: number; // 1-5
  icon: string;
  color: string;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const ComplaintCategorySchema = new Schema<IComplaintCategory>(
  {
    name: { type: String, required: true, unique: true, trim: true },
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true },
    description: { type: String, default: '' },
    defaultDepartmentId: { type: Schema.Types.ObjectId, ref: 'Department', required: true, index: true },
    baseSeverity: { type: Number, required: true, min: 1, max: 5, default: 3 },
    safetyImpactWeight: { type: Number, required: true, min: 1, max: 5, default: 3 },
    icon: { type: String, default: 'alert-triangle' },
    color: { type: String, default: '#0D9488' },
    isActive: { type: Boolean, default: true, index: true },
  },
  { timestamps: true }
);

export const ComplaintCategory = mongoose.model<IComplaintCategory>('ComplaintCategory', ComplaintCategorySchema);
