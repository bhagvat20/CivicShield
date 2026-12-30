import { Router } from 'express';
import { Complaint, Feedback } from '../models';
import { authenticate, AuthRequest, getUserDepartmentId, requireRoles } from '../middleware/auth';
import {
  getHotspotAnalysis,
  getOverviewAnalytics,
  getPredictiveTrends,
} from '../services/analyticsService';
import { asyncHandler } from '../utils/errors';

const router = Router();

function getScopedDeptId(req: AuthRequest): string | null {
  if (req.user?.role === 'officer') {
    return getUserDepartmentId(req.user);
  }
  if (req.query.departmentId && req.user?.role === 'admin') {
    return String(req.query.departmentId);
  }
  return null;
}

router.get(
  '/overview',
  authenticate,
  requireRoles('officer', 'admin'),
  asyncHandler(async (req: AuthRequest, res) => {
    const data = await getOverviewAnalytics(getScopedDeptId(req));
    res.json({ success: true, data });
  })
);

router.get(
  '/hotspots',
  authenticate,
  requireRoles('officer', 'admin'),
  asyncHandler(async (req: AuthRequest, res) => {
    const data = await getHotspotAnalysis(getScopedDeptId(req));
    res.json({ success: true, data });
  })
);

router.get(
  '/trends',
  authenticate,
  requireRoles('officer', 'admin'),
  asyncHandler(async (req: AuthRequest, res) => {
    const data = await getPredictiveTrends(getScopedDeptId(req));
    res.json({ success: true, data });
  })
);

router.get(
  '/feedback',
  authenticate,
  requireRoles('officer', 'admin'),
  asyncHandler(async (req: AuthRequest, res) => {
    const deptId = getScopedDeptId(req);
    const filter: Record<string, unknown> = deptId ? { departmentId: deptId } : {};
    const items = await Feedback.find(filter)
      .populate('complaintId', 'trackingNumber title ward priority')
      .populate('citizenId', 'name')
      .populate('departmentId', 'name code')
      .sort({ createdAt: -1 })
      .limit(100)
      .lean();
    res.json({ success: true, data: items });
  })
);

// Export CSV report of complaints
router.get(
  '/export',
  authenticate,
  requireRoles('officer', 'admin'),
  asyncHandler(async (req: AuthRequest, res) => {
    const deptId = getScopedDeptId(req);
    const filter: Record<string, unknown> = { duplicateOf: null };
    if (deptId) filter.departmentId = deptId;
    if (req.query.status) filter.status = req.query.status;
    if (req.query.priority) filter.priority = req.query.priority;

    const complaints = await Complaint.find(filter)
      .populate('categoryId', 'name')
      .populate('departmentId', 'name')
      .sort({ createdAt: -1 })
      .lean();

    const escapeCsv = (val: unknown) => {
      const s = String(val ?? '').replace(/"/g, '""');
      return `"${s}"`;
    };

    const headers = [
      'TrackingNumber',
      'Title',
      'Category',
      'Department',
      'Ward',
      'Status',
      'Priority',
      'RiskScore',
      'SLA_Breached',
      'SLA_DueDate',
      'EscalatedLevel',
      'CreatedAt',
      'ResolvedAt',
    ];

    const rows = complaints.map((c) =>
      [
        c.trackingNumber,
        c.title,
        (c.categoryId as { name?: string })?.name || '',
        (c.departmentId as { name?: string })?.name || '',
        c.ward,
        c.status,
        c.priority,
        c.riskScore,
        c.slaBreached ? 'Yes' : 'No',
        new Date(c.slaDueDate).toISOString(),
        c.escalatedLevel,
        new Date(c.createdAt).toISOString(),
        c.resolvedAt ? new Date(c.resolvedAt).toISOString() : '',
      ]
        .map(escapeCsv)
        .join(',')
    );

    const csv = [headers.join(','), ...rows].join('\n');
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="civicshield-complaints-report.csv"');
    res.send(csv);
  })
);

export default router;
