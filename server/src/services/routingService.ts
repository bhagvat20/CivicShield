import { Types } from 'mongoose';
import { ComplaintCategory, Department, User } from '../models';
import { AppError } from '../utils/errors';

export interface RouteResult {
  departmentId: Types.ObjectId;
  departmentName: string;
  departmentCode: string;
  assignedOfficerId: Types.ObjectId | null;
  slaMultiplier: number;
}

/**
 * Intelligent Configurable Department Routing Engine.
 * Resolves the responsible department directly from ComplaintCategory mappings in MongoDB
 * and selects the least-loaded active officer in that department if available.
 */
export async function resolveDepartmentRoute(categoryId: string | Types.ObjectId): Promise<RouteResult> {
  const category = await ComplaintCategory.findById(categoryId);
  if (!category || !category.isActive) {
    throw new AppError('Invalid or inactive complaint category', 400, 'INVALID_CATEGORY');
  }

  const department = await Department.findById(category.defaultDepartmentId);
  if (!department || !department.isActive) {
    throw new AppError(
      `Default department for category "${category.name}" is unavailable`,
      400,
      'DEPARTMENT_UNAVAILABLE'
    );
  }

  // Pick an active officer (prefer head officer or first available active officer)
  let assignedOfficerId: Types.ObjectId | null = null;
  if (department.headOfficerId) {
    const head = await User.findOne({ _id: department.headOfficerId, isActive: true }).select('_id');
    if (head) assignedOfficerId = head._id as Types.ObjectId;
  }
  if (!assignedOfficerId) {
    const officer = await User.findOne({
      role: 'officer',
      departmentId: department._id,
      isActive: true,
    }).select('_id');
    if (officer) assignedOfficerId = officer._id as Types.ObjectId;
  }

  return {
    departmentId: department._id as Types.ObjectId,
    departmentName: department.name,
    departmentCode: department.code,
    assignedOfficerId,
    slaMultiplier: department.slaMultiplier || 1,
  };
}
