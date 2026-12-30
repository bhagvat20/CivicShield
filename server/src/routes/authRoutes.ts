import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { User } from '../models';
import { authenticate, AuthRequest, signToken } from '../middleware/auth';
import { logAudit } from '../middleware/audit';
import { AppError, asyncHandler } from '../utils/errors';

const router = Router();

const registerSchema = z.object({
  name: z.string().min(2).max(120),
  email: z.string().email(),
  password: z.string().min(8).max(100),
  phone: z.string().max(25).optional(),
  ward: z.string().max(120).optional(),
});

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

const profileSchema = z.object({
  name: z.string().min(2).max(120).optional(),
  phone: z.string().max(25).optional(),
  ward: z.string().max(120).optional(),
  notificationPreferences: z
    .object({
      inApp: z.boolean().optional(),
      email: z.boolean().optional(),
    })
    .optional(),
});

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1),
  newPassword: z.string().min(8).max(100),
});

router.post(
  '/register',
  asyncHandler(async (req, res) => {
    const data = registerSchema.parse(req.body);
    const existing = await User.findOne({ email: data.email.toLowerCase() });
    if (existing) {
      throw new AppError('An account with this email already exists', 409, 'EMAIL_EXISTS');
    }

    const passwordHash = await bcrypt.hash(data.password, 12);
    const user = await User.create({
      name: data.name.trim(),
      email: data.email.toLowerCase().trim(),
      passwordHash,
      phone: data.phone || '',
      ward: data.ward || '',
      role: 'citizen', // Self-registration is strictly citizen role
    });

    const token = signToken(user);
    await logAudit({
      req,
      actorId: user._id.toString(),
      actorEmail: user.email,
      actorRole: user.role,
      action: 'AUTH_REGISTER',
      resourceType: 'User',
      resourceId: user._id.toString(),
    });

    res.status(201).json({
      success: true,
      data: {
        token,
        user: {
          _id: user._id,
          name: user.name,
          email: user.email,
          phone: user.phone,
          role: user.role,
          ward: user.ward,
          departmentId: user.departmentId,
          notificationPreferences: user.notificationPreferences,
        },
      },
    });
  })
);

router.post(
  '/login',
  asyncHandler(async (req, res) => {
    const data = loginSchema.parse(req.body);
    const user = await User.findOne({ email: data.email.toLowerCase() })
      .select('+passwordHash')
      .populate('departmentId', 'name code');

    if (!user || !user.isActive) {
      await logAudit({
        req,
        actorEmail: data.email.toLowerCase(),
        actorRole: 'unknown',
        action: 'AUTH_LOGIN_FAILED',
        resourceType: 'User',
        status: 'failure',
      });
      throw new AppError('Invalid email or password', 401, 'INVALID_CREDENTIALS');
    }

    const valid = await bcrypt.compare(data.password, user.passwordHash);
    if (!valid) {
      await logAudit({
        req,
        actorId: user._id.toString(),
        actorEmail: user.email,
        actorRole: user.role,
        action: 'AUTH_LOGIN_FAILED',
        resourceType: 'User',
        resourceId: user._id.toString(),
        status: 'failure',
      });
      throw new AppError('Invalid email or password', 401, 'INVALID_CREDENTIALS');
    }

    user.lastLoginAt = new Date();
    await user.save();

    const token = signToken(user);
    await logAudit({
      req,
      actorId: user._id.toString(),
      actorEmail: user.email,
      actorRole: user.role,
      action: 'AUTH_LOGIN',
      resourceType: 'User',
      resourceId: user._id.toString(),
    });

    res.json({
      success: true,
      data: {
        token,
        user: {
          _id: user._id,
          name: user.name,
          email: user.email,
          phone: user.phone,
          role: user.role,
          ward: user.ward,
          badgeNumber: user.badgeNumber,
          departmentId: user.departmentId,
          notificationPreferences: user.notificationPreferences,
          lastLoginAt: user.lastLoginAt,
        },
      },
    });
  })
);

router.get(
  '/me',
  authenticate,
  asyncHandler(async (req: AuthRequest, res) => {
    const user = req.user!;
    res.json({
      success: true,
      data: {
        _id: user._id,
        name: user.name,
        email: user.email,
        phone: user.phone,
        role: user.role,
        ward: user.ward,
        badgeNumber: user.badgeNumber,
        departmentId: user.departmentId,
        notificationPreferences: user.notificationPreferences,
        lastLoginAt: user.lastLoginAt,
        createdAt: user.createdAt,
      },
    });
  })
);

router.patch(
  '/profile',
  authenticate,
  asyncHandler(async (req: AuthRequest, res) => {
    const data = profileSchema.parse(req.body);
    const user = await User.findById(req.user!._id);
    if (!user) throw new AppError('User not found', 404, 'NOT_FOUND');

    if (data.name !== undefined) user.name = data.name.trim();
    if (data.phone !== undefined) user.phone = data.phone.trim();
    if (data.ward !== undefined) user.ward = data.ward.trim();
    if (data.notificationPreferences) {
      if (data.notificationPreferences.inApp !== undefined) {
        user.notificationPreferences.inApp = data.notificationPreferences.inApp;
      }
      if (data.notificationPreferences.email !== undefined) {
        user.notificationPreferences.email = data.notificationPreferences.email;
      }
    }
    await user.save();

    res.json({
      success: true,
      data: {
        _id: user._id,
        name: user.name,
        email: user.email,
        phone: user.phone,
        role: user.role,
        ward: user.ward,
        notificationPreferences: user.notificationPreferences,
      },
    });
  })
);

router.post(
  '/change-password',
  authenticate,
  asyncHandler(async (req: AuthRequest, res) => {
    const data = changePasswordSchema.parse(req.body);
    const user = await User.findById(req.user!._id).select('+passwordHash');
    if (!user) throw new AppError('User not found', 404, 'NOT_FOUND');

    const ok = await bcrypt.compare(data.currentPassword, user.passwordHash);
    if (!ok) {
      throw new AppError('Current password is incorrect', 400, 'INVALID_PASSWORD');
    }

    user.passwordHash = await bcrypt.hash(data.newPassword, 12);
    await user.save();

    await logAudit({
      req,
      action: 'AUTH_CHANGE_PASSWORD',
      resourceType: 'User',
      resourceId: user._id.toString(),
    });

    res.json({ success: true, message: 'Password updated successfully' });
  })
);

export default router;
