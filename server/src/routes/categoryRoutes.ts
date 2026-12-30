import { Router } from 'express';
import { z } from 'zod';
import { ComplaintCategory } from '../models';
import { authenticate, AuthRequest, requireRoles } from '../middleware/auth';
import { logAudit } from '../middleware/audit';
import { AppError, asyncHandler } from '../utils/errors';

const router = Router();

const categorySchema = z.object({
  name: z.string().min(2).max(100),
  slug: z.string().min(2).max(80).regex(/^[a-z0-9-]+$/),
  description: z.string().max(400).optional(),
  defaultDepartmentId: z.string().min(1),
  baseSeverity: z.number().min(1).max(5).default(3),
  safetyImpactWeight: z.number().min(1).max(5).default(3),
  icon: z.string().max(40).optional(),
  color: z.string().max(20).optional(),
  isActive: z.boolean().optional(),
});

router.get(
  '/',
  asyncHandler(async (_req, res) => {
    const categories = await ComplaintCategory.find()
      .populate('defaultDepartmentId', 'name code')
      .sort({ name: 1 })
      .lean();
    res.json({ success: true, data: categories });
  })
);

router.post(
  '/',
  authenticate,
  requireRoles('admin'),
  asyncHandler(async (req: AuthRequest, res) => {
    const data = categorySchema.parse(req.body);
    const cat = await ComplaintCategory.create(data);
    await logAudit({
      req,
      action: 'CATEGORY_CREATE',
      resourceType: 'ComplaintCategory',
      resourceId: cat._id.toString(),
      details: { name: cat.name, defaultDepartmentId: cat.defaultDepartmentId },
    });
    res.status(201).json({ success: true, data: cat });
  })
);

router.patch(
  '/:id',
  authenticate,
  requireRoles('admin'),
  asyncHandler(async (req: AuthRequest, res) => {
    const data = categorySchema.partial().parse(req.body);
    const cat = await ComplaintCategory.findByIdAndUpdate(req.params.id, data, {
      new: true,
      runValidators: true,
    }).populate('defaultDepartmentId', 'name code');
    if (!cat) throw new AppError('Category not found', 404, 'NOT_FOUND');

    await logAudit({
      req,
      action: 'CATEGORY_UPDATE',
      resourceType: 'ComplaintCategory',
      resourceId: cat._id.toString(),
      details: data,
    });
    res.json({ success: true, data: cat });
  })
);

export default router;
