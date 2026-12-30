import { Router } from 'express';
import { z } from 'zod';
import { Complaint, EscalationHistory, SLAConfiguration } from '../models';
import { authenticate, AuthRequest, getUserDepartmentId, requireRoles } from '../middleware/auth';
import { logAudit } from '../middleware/audit';
import { runSLAScan } from '../services/slaService';
import { PRIORITY_LEVELS, USER_ROLES } from '../utils/constants';
import { AppError, asyncHandler } from '../utils/errors';

const router = Router();

const slaUpdateSchema = z.object({
  targetHours: z.number().min(1).max(720),
  warningThresholdPercent: z.number().min(25).max(95),
  escalationRules: z
    .array(
      z.object({
        level: z.number().min(1).max(5),
        triggerAfterPercentOfSLA: z.number().min(50).max(500),
        notifyRoles: z.array(z.enum(USER_ROLES)).min(1),
        label: z.string().min(2).max(120),
      })
    )
    .optional(),
  isActive: z.boolean().optional(),
});

router.get(
  '/configs',
  authenticate,
  requireRoles('officer', 'admin'),
  asyncHandler(async (_req, res) => {
    const configs = await SLAConfiguration.find().lean();
    const order = ['Critical', 'High', 'Medium', 'Low'];
    configs.sort((a, b) => order.indexOf(a.priority) - order.indexOf(b.priority));
    res.json({ success: true, data: configs });
  })
);

router.put(
  '/configs/:priority',
  authenticate,
  requireRoles('admin'),
  asyncHandler(async (req: AuthRequest, res) => {
    const priority = z.enum(PRIORITY_LEVELS).parse(req.params.priority);
    const data = slaUpdateSchema.parse(req.body);
    const updated = await SLAConfiguration.findOneAndUpdate(
      { priority },
      { ...data, updatedBy: req.user!._id },
      { new: true, upsert: true, runValidators: true }
    );
    await logAudit({
      req,
      action: 'SLA_CONFIG_UPDATE',
      resourceType: 'SLAConfiguration',
      resourceId: priority,
      details: { targetHours: data.targetHours, warningThresholdPercent: data.warningThresholdPercent },
    });
    res.json({ success: true, data: updated });
  })
);

router.get(
  '/monitor',
  authenticate,
  requireRoles('officer', 'admin'),
  asyncHandler(async (req: AuthRequest, res) => {
    const filter: Record<string, unknown> = {
      status: { $nin: ['Resolved', 'Rejected'] },
      duplicateOf: null,
    };
    if (req.user!.role === 'officer') {
      filter.departmentId = getUserDepartmentId(req.user!);
    }
    const complaints = await Complaint.find(filter)
      .populate('departmentId', 'name code')
      .populate('categoryId', 'name color')
      .populate('assignedWorkerId', 'name badgeNumber')
      .sort({ slaDueDate: 1 })
      .lean();

    const now = Date.now();
    const enriched = complaints.map((c) => {
      const startMs = new Date(c.slaStartTime).getTime();
      const dueMs = new Date(c.slaDueDate).getTime();
      const remainingHours = Number(((dueMs - now) / 3600000).toFixed(1));
      const percentElapsed = Math.min(999, Math.round(((now - startMs) / Math.max(1, dueMs - startMs)) * 100));
      return {
        ...c,
        remainingHours,
        percentElapsed,
        slaState: now >= dueMs ? 'breached' : percentElapsed >= 75 ? 'at_risk' : 'on_track',
      };
    });

    res.json({ success: true, data: enriched });
  })
);

router.get(
  '/escalations',
  authenticate,
  requireRoles('officer', 'admin'),
  asyncHandler(async (req: AuthRequest, res) => {
    const filter: Record<string, unknown> = {};
    if (req.user!.role === 'officer') {
      filter.departmentId = getUserDepartmentId(req.user!);
    }
    const items = await EscalationHistory.find(filter)
      .populate('complaintId', 'trackingNumber title priority status ward')
      .populate('departmentId', 'name code')
      .populate('triggeredByUserId', 'name role')
      .sort({ createdAt: -1 })
      .limit(100)
      .lean();
    res.json({ success: true, data: items });
  })
);

router.post(
  '/scan',
  authenticate,
  requireRoles('admin', 'officer'),
  asyncHandler(async (req: AuthRequest, res) => {
    const summary = await runSLAScan('manual');
    if (!summary) throw new AppError('Scan failed', 500, 'SCAN_FAILED');
    await logAudit({
      req,
      action: 'SLA_MANUAL_SCAN',
      resourceType: 'SLAScheduler',
      details: summary as unknown as Record<string, unknown>,
    });
    res.json({ success: true, data: summary });
  })
);

export default router;
