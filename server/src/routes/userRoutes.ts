import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { User } from '../models';
import { authenticate, AuthRequest, getUserDepartmentId, requireRoles } from '../middleware/auth';
import { logAudit } from '../middleware/audit';
import { AppError, asyncHandler } from '../utils/errors';
import { USER_ROLES } from '../utils/constants';

const router = Router();

const createUserSchema = z.object({
  name: z.string().min(2).max(120),
  email: z.string().email(),
  password: z.string().min(8).max(100),
  phone: z.string().max(25).optional(),
  role: z.enum(USER_ROLES),
  departmentId: z.string().nullable().optional(),
  ward: z.string().max(120).optional(),
  badgeNumber: z.string().max(40).optional(),
});

const updateUserSchema = z.object({
  name: z.string().min(2).max(120).optional(),
  phone: z.string().max(25).optional(),
  role: z.enum(USER_ROLES).optional(),
  departmentId: z.string().nullable().optional(),
  ward: z.string().max(120).optional(),
  badgeNumber: z.string().max(40).optional(),
  isActive: z.boolean().optional(),
});

// Officers & admins can list field workers in scope for assignment dropdowns
router.get(
  '/workers',
  authenticate,
  requireRoles('officer', 'admin'),
  asyncHandler(async (req: AuthRequest, res) => {
    const filter: Record<string, unknown> = { role: 'field_worker', isActive: true };
    if (req.user!.role === 'officer') {
      filter.departmentId = getUserDepartmentId(req.user!);
    } else if (req.query.departmentId) {
      filter.departmentId = req.query.departmentId;
    }
    const workers = await User.find(filter)
      .select('name email phone badgeNumber ward departmentId')
      .populate('departmentId', 'name code')
      .sort({ name: 1 })
      .lean();
    res.json({ success: true, data: workers });
  })
);

router.get(
  '/officers',
  authenticate,
  requireRoles('officer', 'admin'),
  asyncHandler(async (req: AuthRequest, res) => {
    const filter: Record<string, unknown> = { role: 'officer', isActive: true };
    if (req.query.departmentId) {
      filter.departmentId = req.query.departmentId;
    }
    const officers = await User.find(filter)
      .select('name email phone badgeNumber departmentId')
      .populate('departmentId', 'name code')
      .sort({ name: 1 })
      .lean();
    res.json({ success: true, data: officers });
  })
);

router.get(
  '/',
  authenticate,
  requireRoles('admin'),
  asyncHandler(async (req, res) => {
    const page = Math.max(1, Number(req.query.page || 1));
    const limit = Math.min(100, Math.max(1, Number(req.query.limit || 25)));
    const filter: Record<string, unknown> = {};
    if (req.query.role) filter.role = req.query.role;
    if (req.query.departmentId) filter.departmentId = req.query.departmentId;
    if (req.query.search) {
      const rx = new RegExp(String(req.query.search), 'i');
      filter.$or = [{ name: rx }, { email: rx }, { badgeNumber: rx }];
    }

    const [users, total] = await Promise.all([
      User.find(filter)
        .populate('departmentId', 'name code')
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      User.countDocuments(filter),
    ]);

    res.json({
      success: true,
      data: users,
      pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
    });
  })
);

router.post(
  '/',
  authenticate,
  requireRoles('admin'),
  asyncHandler(async (req: AuthRequest, res) => {
    const data = createUserSchema.parse(req.body);
    const exists = await User.findOne({ email: data.email.toLowerCase() });
    if (exists) throw new AppError('Email already exists', 409, 'EMAIL_EXISTS');

    const passwordHash = await bcrypt.hash(data.password, 12);
    const user = await User.create({
      name: data.name,
      email: data.email.toLowerCase(),
      passwordHash,
      phone: data.phone || '',
      role: data.role,
      departmentId: data.departmentId || null,
      ward: data.ward || '',
      badgeNumber: data.badgeNumber || '',
    });

    await logAudit({
      req,
      action: 'USER_CREATE',
      resourceType: 'User',
      resourceId: user._id.toString(),
      details: { email: user.email, role: user.role, departmentId: user.departmentId },
    });

    res.status(201).json({
      success: true,
      data: {
        _id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
        departmentId: user.departmentId,
        badgeNumber: user.badgeNumber,
        isActive: user.isActive,
      },
    });
  })
);

router.patch(
  '/:id',
  authenticate,
  requireRoles('admin'),
  asyncHandler(async (req: AuthRequest, res) => {
    const data = updateUserSchema.parse(req.body);
    const user = await User.findByIdAndUpdate(req.params.id, data, {
      new: true,
      runValidators: true,
    }).populate('departmentId', 'name code');
    if (!user) throw new AppError('User not found', 404, 'NOT_FOUND');

    await logAudit({
      req,
      action: 'USER_UPDATE',
      resourceType: 'User',
      resourceId: user._id.toString(),
      details: data,
    });
    res.json({ success: true, data: user });
  })
);

export default router;
