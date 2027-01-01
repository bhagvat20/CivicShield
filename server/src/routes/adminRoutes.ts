import { Router } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import { AuditLog, SystemSetting } from '../models';
import { authenticate, AuthRequest, requireRoles } from '../middleware/auth';
import { logAudit } from '../middleware/audit';
import { getSystemSettings } from '../services/settingsService';
import { getAIService } from '../services/aiService';
import { asyncHandler } from '../utils/errors';

const router = Router();

router.get(
  '/audit-logs',
  authenticate,
  requireRoles('admin'),
  asyncHandler(async (req, res) => {
    const page = Math.max(1, Number(req.query.page || 1));
    const limit = Math.min(100, Math.max(1, Number(req.query.limit || 30)));
    const filter: Record<string, unknown> = {};
    if (req.query.action) filter.action = new RegExp(String(req.query.action), 'i');
    if (req.query.resourceType) filter.resourceType = req.query.resourceType;
    if (req.query.actorRole) filter.actorRole = req.query.actorRole;

    const [items, total] = await Promise.all([
      AuditLog.find(filter)
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      AuditLog.countDocuments(filter),
    ]);

    res.json({
      success: true,
      data: items,
      pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
    });
  })
);

router.get(
  '/settings',
  authenticate,
  requireRoles('admin', 'officer'),
  asyncHandler(async (_req, res) => {
    const settings = await getSystemSettings();
    res.json({
      success: true,
      data: settings,
      aiStatus: getAIService().getStatus(),
    });
  })
);

const settingsSchema = z.object({
  duplicateDetection: z
    .object({
      distanceMeters: z.number().min(25).max(5000),
      timeWindowDays: z.number().min(1).max(365),
      textSimilarityThreshold: z.number().min(0.05).max(1),
      combinedScoreThreshold: z.number().min(0.15).max(0.95),
    })
    .optional(),
  riskWeights: z
    .object({
      category: z.number().min(0).max(1),
      severity: z.number().min(0).max(1),
      publicSafety: z.number().min(0).max(1),
      affectedPeople: z.number().min(0).max(1),
      issueAge: z.number().min(0).max(1),
      locationSensitivity: z.number().min(0).max(1),
      repeatedReports: z.number().min(0).max(1),
    })
    .optional(),
  priorityThresholds: z
    .object({
      critical: z.number().min(50).max(99),
      high: z.number().min(30).max(90),
      medium: z.number().min(10).max(70),
    })
    .optional(),
  hotspot: z
    .object({
      gridSizeDegrees: z.number().min(0.002).max(0.1),
      minComplaintsForHotspot: z.number().min(1).max(50),
      zScoreThreshold: z.number().min(0).max(5),
    })
    .optional(),
});

router.put(
  '/settings',
  authenticate,
  requireRoles('admin'),
  asyncHandler(async (req: AuthRequest, res) => {
    const data = settingsSchema.parse(req.body);
    const updated = await SystemSetting.findOneAndUpdate(
      { key: 'global' },
      { $set: { ...data, updatedBy: req.user!._id } },
      { new: true, upsert: true, runValidators: true }
    );

    await logAudit({
      req,
      action: 'SYSTEM_SETTINGS_UPDATE',
      resourceType: 'SystemSetting',
      resourceId: 'global',
      details: data,
    });

    res.json({ success: true, data: updated });
  })
);

router.get(
  '/ai-status',
  authenticate,
  asyncHandler(async (_req, res) => {
    res.json({
      success: true,
      data: getAIService().getStatus(),
      note: 'All risk scoring and duplicate detection run transparently via configurable deterministic algorithms.',
    });
  })
);

router.get(
  '/database/info',
  authenticate,
  requireRoles('admin'),
  asyncHandler(async (_req, res) => {
    const db = mongoose.connection.db;
    if (!db) {
      res.status(503).json({ success: false, error: { code: 'DB_UNAVAILABLE', message: 'Database connection not ready' } });
      return;
    }
    const cols = await db.listCollections().toArray();
    const collections = await Promise.all(
      cols
        .filter((c) => !c.name.startsWith('system.'))
        .sort((a, b) => a.name.localeCompare(b.name))
        .map(async (c) => ({
          name: c.name,
          count: await db.collection(c.name).countDocuments(),
        }))
    );
    const totalDocuments = collections.reduce((acc, c) => acc + c.count, 0);
    res.json({
      success: true,
      data: {
        databaseName: db.databaseName,
        engine: 'MongoDB (Embedded 2dsphere)',
        host: mongoose.connection.host || '127.0.0.1',
        totalCollections: collections.length,
        totalDocuments,
        collections,
      },
    });
  })
);

router.get(
  '/database/collections/:name',
  authenticate,
  requireRoles('admin'),
  asyncHandler(async (req, res) => {
    const db = mongoose.connection.db;
    if (!db) {
      res.status(503).json({ success: false, error: { code: 'DB_UNAVAILABLE', message: 'Database connection not ready' } });
      return;
    }
    const colName = String(req.params.name);
    const cols = await db.listCollections({ name: colName }).toArray();
    if (!cols.length || colName.startsWith('system.')) {
      res.status(404).json({ success: false, error: { code: 'COLLECTION_NOT_FOUND', message: `Collection '${colName}' not found` } });
      return;
    }
    const limit = Math.min(100, Math.max(1, Number(req.query.limit || 30)));
    const collection = db.collection(colName);
    const [total, rawDocs] = await Promise.all([
      collection.countDocuments(),
      collection.find({}, { projection: { passwordHash: 0 } }).limit(limit).toArray(),
    ]);
    const docs = rawDocs.map((doc) => {
      const clean: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(doc)) {
        if (k === 'passwordHash') continue;
        clean[k] = v !== null && typeof v === 'object' ? JSON.stringify(v) : v;
      }
      return clean;
    });
    const columns = Array.from(new Set(docs.flatMap((d) => Object.keys(d)))).slice(0, 14);
    res.json({
      success: true,
      data: {
        collection: colName,
        columns,
        rows: docs,
        total,
      },
    });
  })
);

export default router;
