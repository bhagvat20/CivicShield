import { Router } from 'express';
import { z } from 'zod';
import { Department, User, Complaint } from '../models';
import { authenticate, AuthRequest, requireRoles } from '../middleware/auth';
import { logAudit } from '../middleware/audit';
import { AppError, asyncHandler } from '../utils/errors';

const router = Router();

const departmentSchema = z.object({
  name: z.string().min(2).max(120),
  code: z.string().min(2).max(16),
  description: z.string().max(600).optional(),
  contactEmail: z.string().email(),
  contactPhone: z.string().max(30).optional(),
  headOfficerId: z.string().nullable().optional(),
  slaMultiplier: z.number().min(0.5).max(3).optional(),
  isActive: z.boolean().optional(),
});

router.get(
  '/',
  asyncHandler(async (_req, res) => {
    const departments = await Department.find()
      .populate('headOfficerId', 'name email badgeNumber')
      .sort({ name: 1 })
      .lean();

    const stats = await Complaint.aggregate([
      { $match: { duplicateOf: null } },
      {
        $group: {
          _id: '$departmentId',
          total: { $sum: 1 },
          open: {
            $sum: { $cond: [{ $not: [{ $in: ['$status', ['Resolved', 'Rejected']] }] }, 1, 0] },
          },
          breached: {
            $sum: {
              $cond: [
                {
                  $and: [
                    { $eq: ['$slaBreached', true] },
                    { $not: [{ $in: ['$status', ['Resolved', 'Rejected']] }] },
                  ],
                },
                1,
                0,
              ],
            },
          },
        },
      },
    ]);
    const statMap = new Map(stats.map((s) => [s._id.toString(), s]));

    const staffCounts = await User.aggregate([
      { $match: { role: { $in: ['officer', 'field_worker'] }, isActive: true } },
      { $group: { _id: '$departmentId', count: { $sum: 1 } } },
    ]);
    const staffMap = new Map(staffCounts.map((s) => [s._id?.toString(), s.count]));

    res.json({
      success: true,
      data: departments.map((d) => ({
        ...d,
        stats: statMap.get(d._id.toString()) || { total: 0, open: 0, breached: 0 },
        staffCount: staffMap.get(d._id.toString()) || 0,
      })),
    });
  })
);

router.post(
  '/',
  authenticate,
  requireRoles('admin'),
  asyncHandler(async (req: AuthRequest, res) => {
    const data = departmentSchema.parse(req.body);
    const dept = await Department.create({
      ...data,
      code: data.code.toUpperCase(),
      contactEmail: data.contactEmail.toLowerCase(),
    });
    await logAudit({
      req,
      action: 'DEPARTMENT_CREATE',
      resourceType: 'Department',
      resourceId: dept._id.toString(),
      details: { name: dept.name, code: dept.code },
    });
    res.status(201).json({ success: true, data: dept });
  })
);

router.patch(
  '/:id',
  authenticate,
  requireRoles('admin'),
  asyncHandler(async (req: AuthRequest, res) => {
    const data = departmentSchema.partial().parse(req.body);
    const dept = await Department.findByIdAndUpdate(
      req.params.id,
      {
        ...data,
        ...(data.code ? { code: data.code.toUpperCase() } : {}),
        ...(data.contactEmail ? { contactEmail: data.contactEmail.toLowerCase() } : {}),
      },
      { new: true, runValidators: true }
    );
    if (!dept) throw new AppError('Department not found', 404, 'NOT_FOUND');

    await logAudit({
      req,
      action: 'DEPARTMENT_UPDATE',
      resourceType: 'Department',
      resourceId: dept._id.toString(),
      details: data,
    });
    res.json({ success: true, data: dept });
  })
);

router.delete(
  '/:id',
  authenticate,
  requireRoles('admin'),
  asyncHandler(async (req: AuthRequest, res) => {
    const dept = await Department.findById(req.params.id);
    if (!dept) throw new AppError('Department not found', 404, 'NOT_FOUND');
    dept.isActive = false;
    await dept.save();

    await logAudit({
      req,
      action: 'DEPARTMENT_DEACTIVATE',
      resourceType: 'Department',
      resourceId: dept._id.toString(),
    });
    res.json({ success: true, message: 'Department deactivated' });
  })
);

export default router;
