import { Router } from 'express';
import { z } from 'zod';
import { Types } from 'mongoose';
import {
  Complaint,
  ComplaintAssignment,
  ComplaintStatusHistory,
  Department,
  EscalationHistory,
  Evidence,
  Feedback,
  User,
} from '../models';
import {
  authenticate,
  AuthRequest,
  getUserDepartmentId,
  optionalAuthenticate,
  requireRoles,
} from '../middleware/auth';
import { logAudit } from '../middleware/audit';
import { computeFileSha256, evidenceUpload } from '../middleware/upload';
import { resolveDepartmentRoute } from '../services/routingService';
import { calculateRiskScore } from '../services/riskScoringService';
import { calculateSLAForPriority } from '../services/slaService';
import { findDuplicateCandidates } from '../services/duplicateService';
import {
  createNotification,
  notifyAdmins,
  notifyDepartmentOfficers,
} from '../services/notificationService';
import { emitComplaintUpdate } from '../services/socketService';
import {
  COMPLAINT_STATUSES,
  ComplaintStatus,
  EVIDENCE_STAGES,
  EVIDENCE_VERIFICATION_STATUSES,
  VALID_STATUS_TRANSITIONS,
} from '../utils/constants';
import { AppError, asyncHandler } from '../utils/errors';

const router = Router();

async function generateTrackingNumber(): Promise<string> {
  const year = new Date().getFullYear();
  const count = await Complaint.countDocuments();
  const seq = String(count + 101).padStart(5, '0');
  const rand = Math.floor(Math.random() * 90 + 10);
  return `CS-${year}-${seq}${rand}`;
}

function extractId(val: Types.ObjectId | { _id: Types.ObjectId }): string {
  if (typeof val === 'object' && val !== null && '_id' in val) {
    return val._id.toString();
  }
  return String(val);
}

function assertComplaintAccess(user: NonNullable<AuthRequest['user']>, complaint: {
  reporterId: Types.ObjectId | { _id: Types.ObjectId };
  departmentId: Types.ObjectId | { _id: Types.ObjectId };
  assignedWorkerId?: Types.ObjectId | { _id: Types.ObjectId } | null;
}) {
  if (user.role === 'admin') return;
  const reporterId = extractId(complaint.reporterId);
  const deptId = extractId(complaint.departmentId);
  const workerId = complaint.assignedWorkerId ? extractId(complaint.assignedWorkerId) : null;

  if (user.role === 'citizen') {
    if (reporterId !== user._id.toString()) {
      throw new AppError('You do not have access to this complaint', 403, 'FORBIDDEN');
    }
    return;
  }

  if (user.role === 'officer') {
    const userDeptId = getUserDepartmentId(user);
    if (!userDeptId || userDeptId !== deptId) {
      throw new AppError('Complaint belongs to another department', 403, 'DEPARTMENT_FORBIDDEN');
    }
    return;
  }

  if (user.role === 'field_worker') {
    if (workerId !== user._id.toString()) {
      throw new AppError('This complaint is not assigned to you', 403, 'FORBIDDEN');
    }
  }
}

const createComplaintSchema = z.object({
  title: z.string().min(5).max(160),
  description: z.string().min(10).max(4000),
  categoryId: z.string().min(1),
  lat: z.coerce.number().min(-90).max(90),
  lng: z.coerce.number().min(-180).max(180),
  address: z.string().min(5).max(400),
  ward: z.string().min(2).max(120),
  landmark: z.string().max(200).optional(),
  incidentDate: z.string().optional(),
  contactPhone: z.string().max(25).optional(),
  contactEmail: z.string().email().optional().or(z.literal('')),
  severity: z.coerce.number().min(1).max(5).default(3),
  publicSafetyImpact: z.coerce.number().min(1).max(5).default(3),
  affectedPeopleCount: z.coerce.number().min(1).max(1000000).default(25),
  locationSensitivity: z.coerce.number().min(1).max(5).default(2),
});

// Public / scoped map endpoint (masks sensitive citizen PII for non-admin/non-owner)
router.get(
  '/map',
  optionalAuthenticate,
  asyncHandler(async (req: AuthRequest, res) => {
    const filter: Record<string, unknown> = { duplicateOf: null };
    if (req.query.status) filter.status = { $in: String(req.query.status).split(',') };
    if (req.query.priority) filter.priority = { $in: String(req.query.priority).split(',') };
    if (req.query.categoryId) filter.categoryId = req.query.categoryId;
    if (req.query.departmentId) filter.departmentId = req.query.departmentId;
    if (req.query.ward) filter.ward = req.query.ward;
    if (req.query.resolved === 'true') filter.status = 'Resolved';
    if (req.query.resolved === 'false') filter.status = { $nin: ['Resolved', 'Rejected'] };

    // Optional bbox filter: west,south,east,north
    if (req.query.bbox) {
      const [w, s, e, n] = String(req.query.bbox).split(',').map(Number);
      if ([w, s, e, n].every((v) => Number.isFinite(v))) {
        filter.location = {
          $geoWithin: {
            $box: [
              [w, s],
              [e, n],
            ],
          },
        };
      }
    }

    // Scope officers to their department if ?scope=department
    if (req.query.scope === 'department' && req.user?.role === 'officer') {
      filter.departmentId = getUserDepartmentId(req.user);
    }
    if (req.query.scope === 'assigned' && req.user?.role === 'field_worker') {
      filter.assignedWorkerId = req.user._id;
    }

    const items = await Complaint.find(filter)
      .select('trackingNumber title status priority riskScore location ward address categoryId departmentId slaBreached slaDueDate duplicateCount createdAt')
      .populate('categoryId', 'name slug color icon')
      .populate('departmentId', 'name code')
      .sort({ riskScore: -1, createdAt: -1 })
      .limit(500)
      .lean();

    res.json({ success: true, data: items });
  })
);

// Geospatial $near query endpoint
router.get(
  '/nearby',
  optionalAuthenticate,
  asyncHandler(async (req, res) => {
    const lat = Number(req.query.lat);
    const lng = Number(req.query.lng);
    const maxDistance = Math.min(20000, Math.max(50, Number(req.query.radiusMeters || 1000)));
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
      throw new AppError('Valid lat and lng query parameters are required', 400, 'INVALID_COORDS');
    }

    const items = await Complaint.find({
      duplicateOf: null,
      location: {
        $near: {
          $geometry: { type: 'Point', coordinates: [lng, lat] },
          $maxDistance: maxDistance,
        },
      },
    })
      .select('trackingNumber title status priority riskScore location ward address categoryId createdAt')
      .populate('categoryId', 'name color icon')
      .limit(50)
      .lean();

    res.json({ success: true, data: items });
  })
);

// List complaints (strictly scoped by role)
router.get(
  '/',
  authenticate,
  asyncHandler(async (req: AuthRequest, res) => {
    const user = req.user!;
    const page = Math.max(1, Number(req.query.page || 1));
    const limit = Math.min(100, Math.max(1, Number(req.query.limit || 20)));
    const filter: Record<string, unknown> = {};

    if (user.role === 'citizen') {
      filter.reporterId = user._id;
    } else if (user.role === 'officer') {
      filter.departmentId = getUserDepartmentId(user);
    } else if (user.role === 'field_worker') {
      filter.assignedWorkerId = user._id;
    }

    if (req.query.status) filter.status = { $in: String(req.query.status).split(',') };
    if (req.query.priority) filter.priority = { $in: String(req.query.priority).split(',') };
    if (req.query.categoryId) filter.categoryId = req.query.categoryId;
    if (req.query.departmentId && user.role === 'admin') filter.departmentId = req.query.departmentId;
    if (req.query.ward) filter.ward = req.query.ward;
    if (req.query.slaBreached === 'true') {
      filter.slaBreached = true;
      filter.status = { $nin: ['Resolved', 'Rejected'] };
    }
    if (req.query.excludeDuplicates === 'true') filter.duplicateOf = null;
    if (req.query.search) {
      const rx = new RegExp(String(req.query.search), 'i');
      filter.$or = [{ trackingNumber: rx }, { title: rx }, { address: rx }, { ward: rx }];
    }

    const sortMap: Record<string, Record<string, 1 | -1>> = {
      newest: { createdAt: -1 },
      oldest: { createdAt: 1 },
      risk_desc: { riskScore: -1, createdAt: -1 },
      sla_asc: { slaDueDate: 1 },
    };
    const sort = sortMap[String(req.query.sort || 'newest')] || { createdAt: -1 };

    const [items, total] = await Promise.all([
      Complaint.find(filter)
        .populate('categoryId', 'name slug color icon')
        .populate('departmentId', 'name code')
        .populate('reporterId', 'name email phone')
        .populate('assignedOfficerId', 'name email badgeNumber')
        .populate('assignedWorkerId', 'name email badgeNumber phone')
        .sort(sort)
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      Complaint.countDocuments(filter),
    ]);

    res.json({
      success: true,
      data: items,
      pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
    });
  })
);

// Submit a new complaint (with optional evidence photos)
router.post(
  '/',
  authenticate,
  requireRoles('citizen', 'admin'),
  evidenceUpload.array('photos', 5),
  asyncHandler(async (req: AuthRequest, res) => {
    const user = req.user!;
    const data = createComplaintSchema.parse(req.body);
    const coordinates: [number, number] = [data.lng, data.lat];

    // 1. Auto-route to responsible department
    const route = await resolveDepartmentRoute(data.categoryId);

    // 2. Transparent deterministic risk calculation
    const risk = await calculateRiskScore({
      categoryId: data.categoryId,
      severity: data.severity,
      publicSafetyImpact: data.publicSafetyImpact,
      affectedPeopleCount: data.affectedPeopleCount,
      locationSensitivity: data.locationSensitivity,
      coordinates,
    });

    // 3. Configurable SLA calculation
    const sla = await calculateSLAForPriority(risk.priority, new Date(), route.slaMultiplier);
    const trackingNumber = await generateTrackingNumber();

    const complaint = await Complaint.create({
      trackingNumber,
      title: data.title,
      description: data.description,
      categoryId: data.categoryId,
      departmentId: route.departmentId,
      reporterId: user._id,
      assignedOfficerId: route.assignedOfficerId,
      location: { type: 'Point', coordinates },
      address: data.address,
      ward: data.ward,
      landmark: data.landmark || '',
      incidentDate: data.incidentDate ? new Date(data.incidentDate) : new Date(),
      contactPhone: data.contactPhone || user.phone || '',
      contactEmail: data.contactEmail || user.email,
      status: 'Submitted',
      severity: data.severity,
      publicSafetyImpact: data.publicSafetyImpact,
      affectedPeopleCount: data.affectedPeopleCount,
      locationSensitivity: data.locationSensitivity,
      priority: risk.priority,
      riskScore: risk.riskScore,
      riskBreakdown: risk.riskBreakdown,
      riskModelLabel: risk.modelLabel,
      slaConfigId: sla.slaConfigId,
      slaStartTime: sla.slaStartTime,
      slaDueDate: sla.slaDueDate,
      slaTargetHours: sla.slaTargetHours,
    });

    // 4. Record initial status history & auto-route assignment
    await Promise.all([
      ComplaintStatusHistory.create({
        complaintId: complaint._id,
        fromStatus: null,
        toStatus: 'Submitted',
        changedBy: user._id,
        changedByName: user.name,
        changedByRole: user.role,
        explanation: `Complaint submitted and automatically routed to ${route.departmentName} (${route.departmentCode}). Initial risk score: ${risk.riskScore}/100 (${risk.priority}).`,
      }),
      ComplaintAssignment.create({
        complaintId: complaint._id,
        departmentId: route.departmentId,
        officerId: route.assignedOfficerId,
        assignedBy: user._id,
        assignmentType: 'auto_route',
        notes: `Automatically routed via category mapping to ${route.departmentName}`,
        isActive: true,
      }),
    ]);

    // 5. Save uploaded submission evidence photos with SHA-256 checksum lock
    const files = (req.files as Express.Multer.File[] | undefined) || [];
    for (const file of files) {
      const checksum = await computeFileSha256(file.path);
      await Evidence.create({
        complaintId: complaint._id,
        uploadedBy: user._id,
        uploadedByName: user.name,
        uploadedByRole: user.role,
        stage: 'submission',
        fileName: file.filename,
        originalName: file.originalname,
        mimeType: file.mimetype,
        sizeBytes: file.size,
        storagePath: file.path,
        url: `/uploads/evidence/${file.filename}`,
        caption: 'Citizen submission photo',
        checksumSha256: checksum,
        isLocked: true,
      });
    }

    // 6. Notify citizen + department officers (+ admins if Critical)
    await Promise.all([
      createNotification({
        recipientId: user._id,
        complaintId: complaint._id,
        type: 'status_change',
        title: `Complaint Received: ${trackingNumber}`,
        message: `Your issue "${data.title}" was routed to ${route.departmentName} with ${risk.priority} priority (SLA: ${sla.slaTargetHours}h).`,
      }),
      notifyDepartmentOfficers(route.departmentId, {
        complaintId: complaint._id,
        type: 'assignment',
        title: `New ${risk.priority} Complaint: ${trackingNumber}`,
        message: `"${data.title}" reported in ${data.ward}. Risk score: ${risk.riskScore}/100.`,
      }),
      ...(risk.priority === 'Critical'
        ? [
            notifyAdmins({
              complaintId: complaint._id,
              type: 'escalation',
              title: `Critical Issue Reported: ${trackingNumber}`,
              message: `High-risk civic issue (${risk.riskScore}/100) reported in ${data.ward}: "${data.title}".`,
            }),
          ]
        : []),
    ]);

    await logAudit({
      req,
      action: 'COMPLAINT_CREATE',
      resourceType: 'Complaint',
      resourceId: complaint._id.toString(),
      details: {
        trackingNumber,
        department: route.departmentName,
        priority: risk.priority,
        riskScore: risk.riskScore,
        evidenceCount: files.length,
      },
    });

    emitComplaintUpdate(
      {
        complaintId: complaint._id.toString(),
        reporterId: user._id.toString(),
        departmentId: route.departmentId.toString(),
        assignedOfficerId: route.assignedOfficerId?.toString(),
      },
      'complaint:created',
      {
        _id: complaint._id,
        trackingNumber,
        title: complaint.title,
        priority: complaint.priority,
        riskScore: complaint.riskScore,
        departmentId: route.departmentId,
        status: complaint.status,
      }
    );

    const populated = await Complaint.findById(complaint._id)
      .populate('categoryId', 'name slug color icon')
      .populate('departmentId', 'name code')
      .populate('assignedOfficerId', 'name email badgeNumber');

    res.status(201).json({ success: true, data: populated });
  })
);

// Get full complaint detail with history, assignments, evidence, escalations, feedback
router.get(
  '/:id',
  authenticate,
  asyncHandler(async (req: AuthRequest, res) => {
    const complaint = await Complaint.findById(req.params.id)
      .populate('categoryId', 'name slug color icon baseSeverity safetyImpactWeight')
      .populate('departmentId', 'name code contactEmail contactPhone')
      .populate('reporterId', 'name email phone ward')
      .populate('assignedOfficerId', 'name email badgeNumber phone')
      .populate('assignedWorkerId', 'name email badgeNumber phone')
      .populate('verifiedBy', 'name email role')
      .populate('duplicateOf', 'trackingNumber title status priority');

    if (!complaint) throw new AppError('Complaint not found', 404, 'NOT_FOUND');
    assertComplaintAccess(req.user!, complaint);

    const [statusHistory, assignments, evidence, escalations, feedback, linkedDuplicates] =
      await Promise.all([
        ComplaintStatusHistory.find({ complaintId: complaint._id }).sort({ createdAt: -1 }).lean(),
        ComplaintAssignment.find({ complaintId: complaint._id })
          .populate('departmentId', 'name code')
          .populate('officerId', 'name email badgeNumber')
          .populate('fieldWorkerId', 'name email badgeNumber')
          .populate('assignedBy', 'name role')
          .sort({ assignedAt: -1 })
          .lean(),
        Evidence.find({ complaintId: complaint._id }).sort({ createdAt: -1 }).lean(),
        EscalationHistory.find({ complaintId: complaint._id })
          .populate('triggeredByUserId', 'name role')
          .sort({ createdAt: -1 })
          .lean(),
        Feedback.find({ complaintId: complaint._id })
          .populate('citizenId', 'name')
          .sort({ createdAt: -1 })
          .lean(),
        Complaint.find({ duplicateOf: complaint._id })
          .select('trackingNumber title status reporterId ward createdAt')
          .populate('reporterId', 'name')
          .lean(),
      ]);

    res.json({
      success: true,
      data: {
        complaint,
        statusHistory,
        assignments,
        evidence,
        escalations,
        feedback,
        linkedDuplicates,
      },
    });
  })
);

// Update complaint status (transition validated + history recorded + WS push)
const statusSchema = z.object({
  status: z.enum(COMPLAINT_STATUSES),
  explanation: z.string().min(5).max(1000),
  completionSummary: z.string().max(1500).optional(),
});

router.patch(
  '/:id/status',
  authenticate,
  requireRoles('officer', 'field_worker', 'admin'),
  asyncHandler(async (req: AuthRequest, res) => {
    const data = statusSchema.parse(req.body);
    const user = req.user!;
    const complaint = await Complaint.findById(req.params.id);
    if (!complaint) throw new AppError('Complaint not found', 404, 'NOT_FOUND');
    assertComplaintAccess(user, complaint);

    // Field workers can only move between Assigned / In Progress / Resolved
    if (user.role === 'field_worker' && !['In Progress', 'Resolved'].includes(data.status)) {
      throw new AppError(
        'Field workers may only update status to "In Progress" or "Resolved"',
        403,
        'ROLE_STATUS_FORBIDDEN'
      );
    }

    const allowed = VALID_STATUS_TRANSITIONS[complaint.status] || [];
    if (complaint.status !== data.status && !allowed.includes(data.status as ComplaintStatus)) {
      throw new AppError(
        `Invalid status transition from "${complaint.status}" to "${data.status}"`,
        400,
        'INVALID_TRANSITION'
      );
    }

    const prevStatus = complaint.status;
    complaint.status = data.status;
    if (data.status === 'Resolved') {
      complaint.resolvedAt = new Date();
      if (data.completionSummary) complaint.completionSummary = data.completionSummary;
    }
    if (data.status === 'Reopened') {
      complaint.reopenedCount = (complaint.reopenedCount || 0) + 1;
      complaint.resolvedAt = undefined;
    }
    await complaint.save();

    await ComplaintStatusHistory.create({
      complaintId: complaint._id,
      fromStatus: prevStatus,
      toStatus: data.status,
      changedBy: user._id,
      changedByName: user.name,
      changedByRole: user.role,
      explanation: data.explanation,
    });

    await createNotification({
      recipientId: complaint.reporterId,
      complaintId: complaint._id,
      type: data.status === 'Resolved' ? 'resolution' : 'status_change',
      title: `Status Updated: ${complaint.trackingNumber}`,
      message: `Your complaint moved from "${prevStatus}" to "${data.status}". Note: ${data.explanation}`,
    });

    await logAudit({
      req,
      action: 'COMPLAINT_STATUS_UPDATE',
      resourceType: 'Complaint',
      resourceId: complaint._id.toString(),
      details: { fromStatus: prevStatus, toStatus: data.status, explanation: data.explanation },
    });

    emitComplaintUpdate(
      {
        complaintId: complaint._id.toString(),
        reporterId: complaint.reporterId.toString(),
        departmentId: complaint.departmentId.toString(),
        assignedWorkerId: complaint.assignedWorkerId?.toString(),
        assignedOfficerId: complaint.assignedOfficerId?.toString(),
      },
      'complaint:status_changed',
      {
        complaintId: complaint._id,
        trackingNumber: complaint.trackingNumber,
        fromStatus: prevStatus,
        toStatus: data.status,
        explanation: data.explanation,
      }
    );

    res.json({ success: true, data: complaint });
  })
);

// Verify issue (officer/admin) and optionally adjust severity/safety/sensitivity
const verifySchema = z.object({
  verificationStatus: z.enum(['Verified', 'Flagged']),
  notes: z.string().min(3).max(1000),
  severity: z.coerce.number().min(1).max(5).optional(),
  publicSafetyImpact: z.coerce.number().min(1).max(5).optional(),
  locationSensitivity: z.coerce.number().min(1).max(5).optional(),
  affectedPeopleCount: z.coerce.number().min(1).max(1000000).optional(),
});

router.post(
  '/:id/verify',
  authenticate,
  requireRoles('officer', 'admin'),
  asyncHandler(async (req: AuthRequest, res) => {
    const data = verifySchema.parse(req.body);
    const user = req.user!;
    const complaint = await Complaint.findById(req.params.id);
    if (!complaint) throw new AppError('Complaint not found', 404, 'NOT_FOUND');
    assertComplaintAccess(user, complaint);

    const prevStatus = complaint.status;
    complaint.verificationStatus = data.verificationStatus;
    complaint.verifiedBy = user._id as Types.ObjectId;
    complaint.verifiedAt = new Date();
    complaint.verificationNotes = data.notes;
    if (data.severity !== undefined) complaint.severity = data.severity;
    if (data.publicSafetyImpact !== undefined) complaint.publicSafetyImpact = data.publicSafetyImpact;
    if (data.locationSensitivity !== undefined) complaint.locationSensitivity = data.locationSensitivity;
    if (data.affectedPeopleCount !== undefined) complaint.affectedPeopleCount = data.affectedPeopleCount;

    if (data.verificationStatus === 'Verified' && ['Submitted', 'Under Verification', 'Reopened'].includes(complaint.status)) {
      complaint.status = 'Verified';
    }

    // Recompute risk score with verified parameters
    const risk = await calculateRiskScore({
      categoryId: complaint.categoryId,
      severity: complaint.severity,
      publicSafetyImpact: complaint.publicSafetyImpact,
      affectedPeopleCount: complaint.affectedPeopleCount,
      locationSensitivity: complaint.locationSensitivity,
      coordinates: complaint.location.coordinates,
      createdAt: complaint.createdAt,
      excludeComplaintId: complaint._id as Types.ObjectId,
      linkedDuplicateCount: complaint.duplicateCount,
    });

    complaint.riskScore = risk.riskScore;
    complaint.priority = risk.priority;
    complaint.riskBreakdown = risk.riskBreakdown;
    await complaint.save();

    await ComplaintStatusHistory.create({
      complaintId: complaint._id,
      fromStatus: prevStatus,
      toStatus: complaint.status,
      changedBy: user._id,
      changedByName: user.name,
      changedByRole: user.role,
      explanation: `Issue ${data.verificationStatus.toLowerCase()} by ${user.name}. ${data.notes} (Recalculated risk: ${risk.riskScore}/100 - ${risk.priority})`,
    });

    await createNotification({
      recipientId: complaint.reporterId,
      complaintId: complaint._id,
      type: 'verification',
      title: `Issue ${data.verificationStatus}: ${complaint.trackingNumber}`,
      message: `${data.notes}`,
    });

    await logAudit({
      req,
      action: 'COMPLAINT_VERIFY',
      resourceType: 'Complaint',
      resourceId: complaint._id.toString(),
      details: { verificationStatus: data.verificationStatus, newRiskScore: risk.riskScore },
    });

    res.json({ success: true, data: complaint });
  })
);

// Assign field worker OR manually reassign department
const assignSchema = z.object({
  departmentId: z.string().optional(),
  officerId: z.string().nullable().optional(),
  fieldWorkerId: z.string().nullable().optional(),
  notes: z.string().max(600).optional(),
});

router.post(
  '/:id/assign',
  authenticate,
  requireRoles('officer', 'admin'),
  asyncHandler(async (req: AuthRequest, res) => {
    const data = assignSchema.parse(req.body);
    const user = req.user!;
    const complaint = await Complaint.findById(req.params.id);
    if (!complaint) throw new AppError('Complaint not found', 404, 'NOT_FOUND');
    assertComplaintAccess(user, complaint);

    const prevDept = complaint.departmentId.toString();
    const isReassignDept = Boolean(data.departmentId && data.departmentId !== prevDept);

    if (isReassignDept && user.role !== 'admin') {
      // Allow officers to request/reassign only if admin, or allow with clear audit — prompt specifies manual reassignment when auto routing is incorrect
      const targetDept = await Department.findById(data.departmentId);
      if (!targetDept) throw new AppError('Target department not found', 404, 'NOT_FOUND');
      complaint.departmentId = targetDept._id as Types.ObjectId;
      complaint.assignedWorkerId = null;
      complaint.assignedOfficerId = targetDept.headOfficerId || null;
    } else if (data.departmentId) {
      const targetDept = await Department.findById(data.departmentId);
      if (!targetDept) throw new AppError('Target department not found', 404, 'NOT_FOUND');
      complaint.departmentId = targetDept._id as Types.ObjectId;
    }

    if (data.officerId !== undefined) {
      complaint.assignedOfficerId = data.officerId ? new Types.ObjectId(data.officerId) : null;
    }

    if (data.fieldWorkerId) {
      const worker = await User.findOne({ _id: data.fieldWorkerId, role: 'field_worker', isActive: true });
      if (!worker) throw new AppError('Active field worker not found', 404, 'NOT_FOUND');
      complaint.assignedWorkerId = worker._id as Types.ObjectId;
      if (['Submitted', 'Under Verification', 'Verified', 'Reopened'].includes(complaint.status)) {
        const prevStatus = complaint.status;
        complaint.status = 'Assigned';
        await ComplaintStatusHistory.create({
          complaintId: complaint._id,
          fromStatus: prevStatus,
          toStatus: 'Assigned',
          changedBy: user._id,
          changedByName: user.name,
          changedByRole: user.role,
          explanation: `Assigned to field worker ${worker.name}. ${data.notes || ''}`.trim(),
        });
      }
      await createNotification({
        recipientId: worker._id,
        complaintId: complaint._id,
        type: 'assignment',
        title: `New Field Task: ${complaint.trackingNumber}`,
        message: `Assigned "${complaint.title}" in ${complaint.ward}. Priority: ${complaint.priority}.`,
      });
    }

    await ComplaintAssignment.updateMany(
      { complaintId: complaint._id, isActive: true },
      { $set: { isActive: false, unassignedAt: new Date() } }
    );

    await ComplaintAssignment.create({
      complaintId: complaint._id,
      departmentId: complaint.departmentId,
      officerId: complaint.assignedOfficerId,
      fieldWorkerId: complaint.assignedWorkerId,
      assignedBy: user._id,
      assignmentType: isReassignDept ? 'manual_reassign' : 'field_dispatch',
      notes: data.notes || (isReassignDept ? 'Manual department reassignment' : 'Field worker dispatch'),
      isActive: true,
    });

    await complaint.save();

    if (isReassignDept) {
      const targetDept = await Department.findById(complaint.departmentId);
      await ComplaintStatusHistory.create({
        complaintId: complaint._id,
        fromStatus: complaint.status,
        toStatus: complaint.status,
        changedBy: user._id,
        changedByName: user.name,
        changedByRole: user.role,
        explanation: `Manually reassigned to ${targetDept?.name || 'another department'}. ${data.notes || ''}`.trim(),
      });
      await notifyDepartmentOfficers(complaint.departmentId, {
        complaintId: complaint._id,
        type: 'assignment',
        title: `Reassigned Complaint: ${complaint.trackingNumber}`,
        message: `"${complaint.title}" was reassigned to your department.`,
      });
    }

    await logAudit({
      req,
      action: isReassignDept ? 'COMPLAINT_REASSIGN_DEPT' : 'COMPLAINT_ASSIGN_WORKER',
      resourceType: 'Complaint',
      resourceId: complaint._id.toString(),
      details: {
        departmentId: complaint.departmentId,
        assignedWorkerId: complaint.assignedWorkerId,
        notes: data.notes,
      },
    });

    emitComplaintUpdate(
      {
        complaintId: complaint._id.toString(),
        reporterId: complaint.reporterId.toString(),
        departmentId: complaint.departmentId.toString(),
        assignedWorkerId: complaint.assignedWorkerId?.toString(),
        assignedOfficerId: complaint.assignedOfficerId?.toString(),
      },
      'complaint:assigned',
      {
        complaintId: complaint._id,
        trackingNumber: complaint.trackingNumber,
        departmentId: complaint.departmentId,
        assignedWorkerId: complaint.assignedWorkerId,
      }
    );

    res.json({ success: true, data: complaint });
  })
);

// Upload evidence photos (submission, verification, before_work, after_work, resolution)
router.post(
  '/:id/evidence',
  authenticate,
  evidenceUpload.array('photos', 5),
  asyncHandler(async (req: AuthRequest, res) => {
    const user = req.user!;
    const complaint = await Complaint.findById(req.params.id);
    if (!complaint) throw new AppError('Complaint not found', 404, 'NOT_FOUND');
    assertComplaintAccess(user, complaint);

    const stage = z.enum(EVIDENCE_STAGES).parse(req.body.stage || 'submission');
    if (user.role === 'citizen' && stage !== 'submission') {
      throw new AppError('Citizens may only upload submission evidence', 403, 'FORBIDDEN');
    }

    const files = (req.files as Express.Multer.File[] | undefined) || [];
    if (!files.length) {
      throw new AppError('At least one valid image file is required', 400, 'NO_FILES');
    }

    const caption = String(req.body.caption || '').slice(0, 300);
    const created = [];
    for (const file of files) {
      const checksum = await computeFileSha256(file.path);
      const ev = await Evidence.create({
        complaintId: complaint._id,
        uploadedBy: user._id,
        uploadedByName: user.name,
        uploadedByRole: user.role,
        stage,
        fileName: file.filename,
        originalName: file.originalname,
        mimeType: file.mimetype,
        sizeBytes: file.size,
        storagePath: file.path,
        url: `/uploads/evidence/${file.filename}`,
        caption,
        checksumSha256: checksum,
        isLocked: true, // Prevents unauthorized replacement/overwrite
      });
      created.push(ev);
    }

    await logAudit({
      req,
      action: 'EVIDENCE_UPLOAD',
      resourceType: 'Evidence',
      resourceId: complaint._id.toString(),
      details: { stage, count: created.length },
    });

    res.status(201).json({ success: true, data: created });
  })
);

// Officer/Admin verify evidence decision
router.patch(
  '/:id/evidence/:evidenceId/verify',
  authenticate,
  requireRoles('officer', 'admin'),
  asyncHandler(async (req: AuthRequest, res) => {
    const user = req.user!;
    const complaint = await Complaint.findById(req.params.id);
    if (!complaint) throw new AppError('Complaint not found', 404, 'NOT_FOUND');
    assertComplaintAccess(user, complaint);

    const parsed = z
      .object({
        verificationStatus: z.enum(EVIDENCE_VERIFICATION_STATUSES),
        verificationNotes: z.string().max(500).optional(),
      })
      .parse(req.body);

    const ev = await Evidence.findOne({ _id: req.params.evidenceId, complaintId: complaint._id });
    if (!ev) throw new AppError('Evidence item not found', 404, 'NOT_FOUND');

    ev.verificationStatus = parsed.verificationStatus;
    ev.verificationNotes = parsed.verificationNotes || '';
    ev.verifiedBy = user._id as Types.ObjectId;
    ev.verifiedAt = new Date();
    ev.isLocked = true;
    await ev.save();

    await logAudit({
      req,
      action: 'EVIDENCE_VERIFY',
      resourceType: 'Evidence',
      resourceId: ev._id.toString(),
      details: { decision: parsed.verificationStatus, complaintId: complaint._id },
    });

    res.json({ success: true, data: ev });
  })
);

// Duplicate detection candidates
router.get(
  '/:id/duplicates',
  authenticate,
  requireRoles('officer', 'admin'),
  asyncHandler(async (req: AuthRequest, res) => {
    const complaint = await Complaint.findById(req.params.id);
    if (!complaint) throw new AppError('Complaint not found', 404, 'NOT_FOUND');
    assertComplaintAccess(req.user!, complaint);

    const candidates = await findDuplicateCandidates(complaint);
    res.json({ success: true, data: candidates });
  })
);

// Link complaint as duplicate of master (preserves original citizen record!)
router.post(
  '/:id/duplicates/link',
  authenticate,
  requireRoles('officer', 'admin'),
  asyncHandler(async (req: AuthRequest, res) => {
    const { masterComplaintId, notes } = z
      .object({ masterComplaintId: z.string().min(1), notes: z.string().max(500).optional() })
      .parse(req.body);

    if (masterComplaintId === req.params.id) {
      throw new AppError('A complaint cannot be linked as a duplicate of itself', 400, 'INVALID_LINK');
    }

    const [dup, master] = await Promise.all([
      Complaint.findById(req.params.id),
      Complaint.findById(masterComplaintId),
    ]);
    if (!dup || !master) throw new AppError('Complaint not found', 404, 'NOT_FOUND');
    assertComplaintAccess(req.user!, dup);

    dup.duplicateOf = master._id as Types.ObjectId;
    await dup.save();

    master.duplicateCount = await Complaint.countDocuments({ duplicateOf: master._id });
    const updatedRisk = await calculateRiskScore({
      categoryId: master.categoryId,
      severity: master.severity,
      publicSafetyImpact: master.publicSafetyImpact,
      affectedPeopleCount: master.affectedPeopleCount,
      locationSensitivity: master.locationSensitivity,
      coordinates: master.location.coordinates,
      createdAt: master.createdAt,
      excludeComplaintId: master._id as Types.ObjectId,
      linkedDuplicateCount: master.duplicateCount,
    });
    master.riskScore = updatedRisk.riskScore;
    master.priority = updatedRisk.priority;
    master.riskBreakdown = updatedRisk.riskBreakdown;
    await master.save();

    await ComplaintStatusHistory.create({
      complaintId: dup._id,
      fromStatus: dup.status,
      toStatus: dup.status,
      changedBy: req.user!._id,
      changedByName: req.user!.name,
      changedByRole: req.user!.role,
      explanation: `Linked as duplicate to master complaint ${master.trackingNumber}. Original citizen record preserved. ${notes || ''}`.trim(),
    });

    await createNotification({
      recipientId: dup.reporterId,
      complaintId: dup._id,
      type: 'duplicate',
      title: `Linked to Master Case: ${master.trackingNumber}`,
      message: `Your complaint ${dup.trackingNumber} has been linked to an existing active report (${master.trackingNumber}) for consolidated resolution. Your record remains preserved.`,
    });

    await logAudit({
      req,
      action: 'COMPLAINT_LINK_DUPLICATE',
      resourceType: 'Complaint',
      resourceId: dup._id.toString(),
      details: { masterComplaintId: master._id, masterTracking: master.trackingNumber, newMasterRisk: master.riskScore },
    });

    res.json({ success: true, data: { duplicate: dup, master } });
  })
);

// Citizen feedback & optional reopen
const feedbackSchema = z.object({
  rating: z.coerce.number().min(1).max(5),
  timelinessRating: z.coerce.number().min(1).max(5),
  qualityRating: z.coerce.number().min(1).max(5),
  comment: z.string().max(1500).optional(),
  reopen: z.boolean().optional(),
  reopenReason: z.string().max(1000).optional(),
});

router.post(
  '/:id/feedback',
  authenticate,
  requireRoles('citizen'),
  asyncHandler(async (req: AuthRequest, res) => {
    const data = feedbackSchema.parse(req.body);
    const complaint = await Complaint.findById(req.params.id);
    if (!complaint) throw new AppError('Complaint not found', 404, 'NOT_FOUND');
    assertComplaintAccess(req.user!, complaint);

    if (complaint.status !== 'Resolved' && !data.reopen) {
      throw new AppError('Feedback can only be submitted after resolution', 400, 'NOT_RESOLVED');
    }
    if (data.reopen && (!data.reopenReason || data.reopenReason.trim().length < 5)) {
      throw new AppError('Please provide an explanation when reopening an issue', 400, 'REASON_REQUIRED');
    }

    const feedback = await Feedback.create({
      complaintId: complaint._id,
      citizenId: req.user!._id,
      departmentId: complaint.departmentId,
      rating: data.rating,
      timelinessRating: data.timelinessRating,
      qualityRating: data.qualityRating,
      comment: data.comment || '',
      reopened: Boolean(data.reopen),
      reopenReason: data.reopenReason || '',
    });

    if (data.reopen) {
      const prevStatus = complaint.status;
      complaint.status = 'Reopened';
      complaint.reopenedCount = (complaint.reopenedCount || 0) + 1;
      complaint.resolvedAt = undefined;
      await complaint.save();

      await ComplaintStatusHistory.create({
        complaintId: complaint._id,
        fromStatus: prevStatus,
        toStatus: 'Reopened',
        changedBy: req.user!._id,
        changedByName: req.user!.name,
        changedByRole: req.user!.role,
        explanation: `Citizen reopened resolved issue: ${data.reopenReason}`,
      });

      await notifyDepartmentOfficers(complaint.departmentId, {
        complaintId: complaint._id,
        type: 'feedback',
        title: `Complaint Reopened: ${complaint.trackingNumber}`,
        message: `Citizen reopened "${complaint.title}": ${data.reopenReason}`,
      });
    } else {
      await notifyDepartmentOfficers(complaint.departmentId, {
        complaintId: complaint._id,
        type: 'feedback',
        title: `Citizen Feedback Received: ${complaint.trackingNumber}`,
        message: `Rated ${data.rating}/5 by ${req.user!.name}.`,
      });
    }

    res.status(201).json({ success: true, data: feedback });
  })
);

// Manual escalation
router.post(
  '/:id/escalate',
  authenticate,
  requireRoles('officer', 'admin'),
  asyncHandler(async (req: AuthRequest, res) => {
    const { reason } = z.object({ reason: z.string().min(5).max(800) }).parse(req.body);
    const complaint = await Complaint.findById(req.params.id);
    if (!complaint) throw new AppError('Complaint not found', 404, 'NOT_FOUND');
    assertComplaintAccess(req.user!, complaint);

    complaint.escalatedLevel = (complaint.escalatedLevel || 0) + 1;
    await complaint.save();

    const adminIds = await notifyAdmins({
      complaintId: complaint._id,
      type: 'escalation',
      title: `Manual Escalation L${complaint.escalatedLevel}: ${complaint.trackingNumber}`,
      message: `${req.user!.name} escalated "${complaint.title}": ${reason}`,
    });

    const esc = await EscalationHistory.create({
      complaintId: complaint._id,
      departmentId: complaint.departmentId,
      level: complaint.escalatedLevel,
      ruleLabel: `Manual Escalation Level ${complaint.escalatedLevel}`,
      reason,
      triggeredBy: 'manual',
      triggeredByUserId: req.user!._id,
      notifiedUserIds: adminIds,
    });

    await logAudit({
      req,
      action: 'COMPLAINT_MANUAL_ESCALATE',
      resourceType: 'Complaint',
      resourceId: complaint._id.toString(),
      details: { level: complaint.escalatedLevel, reason },
    });

    res.status(201).json({ success: true, data: esc });
  })
);

// Recalculate risk score with current system weights
router.post(
  '/:id/recalculate-risk',
  authenticate,
  requireRoles('officer', 'admin'),
  asyncHandler(async (req: AuthRequest, res) => {
    const complaint = await Complaint.findById(req.params.id);
    if (!complaint) throw new AppError('Complaint not found', 404, 'NOT_FOUND');
    assertComplaintAccess(req.user!, complaint);

    const risk = await calculateRiskScore({
      categoryId: complaint.categoryId,
      severity: complaint.severity,
      publicSafetyImpact: complaint.publicSafetyImpact,
      affectedPeopleCount: complaint.affectedPeopleCount,
      locationSensitivity: complaint.locationSensitivity,
      coordinates: complaint.location.coordinates,
      createdAt: complaint.createdAt,
      excludeComplaintId: complaint._id as Types.ObjectId,
      linkedDuplicateCount: complaint.duplicateCount,
    });

    complaint.riskScore = risk.riskScore;
    complaint.priority = risk.priority;
    complaint.riskBreakdown = risk.riskBreakdown;
    await complaint.save();

    res.json({ success: true, data: complaint });
  })
);

export default router;
