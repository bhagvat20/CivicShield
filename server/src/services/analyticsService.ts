import { Types } from 'mongoose';
import {
  Complaint,
  ComplaintCategory,
  Department,
  EscalationHistory,
  Feedback,
} from '../models';
import { getSystemSettings } from './settingsService';

export async function getOverviewAnalytics(departmentFilterId?: string | null) {
  const match: Record<string, unknown> = { duplicateOf: null };
  if (departmentFilterId) {
    match.departmentId = new Types.ObjectId(departmentFilterId);
  }

  const [
    totalCount,
    openCount,
    resolvedCount,
    breachedCount,
    criticalCount,
    statusAgg,
    priorityAgg,
    categoryAgg,
    deptAgg,
    wardAgg,
    avgRiskAgg,
    avgResolutionAgg,
    feedbackAgg,
    recentEscalations,
  ] = await Promise.all([
    Complaint.countDocuments(match),
    Complaint.countDocuments({ ...match, status: { $nin: ['Resolved', 'Rejected'] } }),
    Complaint.countDocuments({ ...match, status: 'Resolved' }),
    Complaint.countDocuments({ ...match, slaBreached: true, status: { $nin: ['Resolved', 'Rejected'] } }),
    Complaint.countDocuments({ ...match, priority: 'Critical', status: { $nin: ['Resolved', 'Rejected'] } }),
    Complaint.aggregate([{ $match: match }, { $group: { _id: '$status', count: { $sum: 1 } } }]),
    Complaint.aggregate([{ $match: match }, { $group: { _id: '$priority', count: { $sum: 1 } } }]),
    Complaint.aggregate([
      { $match: match },
      { $group: { _id: '$categoryId', count: { $sum: 1 }, avgRisk: { $avg: '$riskScore' } } },
      { $sort: { count: -1 } },
    ]),
    Complaint.aggregate([
      { $match: match },
      {
        $group: {
          _id: '$departmentId',
          total: { $sum: 1 },
          open: {
            $sum: { $cond: [{ $not: [{ $in: ['$status', ['Resolved', 'Rejected']] }] }, 1, 0] },
          },
          resolved: { $sum: { $cond: [{ $eq: ['$status', 'Resolved'] }, 1, 0] } },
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
          avgRisk: { $avg: '$riskScore' },
        },
      },
    ]),
    Complaint.aggregate([
      { $match: match },
      {
        $group: {
          _id: '$ward',
          total: { $sum: 1 },
          open: {
            $sum: { $cond: [{ $not: [{ $in: ['$status', ['Resolved', 'Rejected']] }] }, 1, 0] },
          },
          critical: { $sum: { $cond: [{ $eq: ['$priority', 'Critical'] }, 1, 0] } },
          avgRisk: { $avg: '$riskScore' },
        },
      },
      { $sort: { avgRisk: -1, total: -1 } },
    ]),
    Complaint.aggregate([{ $match: match }, { $group: { _id: null, avgRisk: { $avg: '$riskScore' } } }]),
    Complaint.aggregate([
      { $match: { ...match, status: 'Resolved', resolvedAt: { $exists: true, $ne: null } } },
      {
        $project: {
          hours: { $divide: [{ $subtract: ['$resolvedAt', '$createdAt'] }, 3600000] },
        },
      },
      { $group: { _id: null, avgHours: { $avg: '$hours' } } },
    ]),
    Feedback.aggregate([
      ...(departmentFilterId
        ? [{ $match: { departmentId: new Types.ObjectId(departmentFilterId) } }]
        : []),
      {
        $group: {
          _id: null,
          avgRating: { $avg: '$rating' },
          avgTimeliness: { $avg: '$timelinessRating' },
          avgQuality: { $avg: '$qualityRating' },
          count: { $sum: 1 },
        },
      },
    ]),
    EscalationHistory.countDocuments(
      departmentFilterId ? { departmentId: new Types.ObjectId(departmentFilterId) } : {}
    ),
  ]);

  const [categories, departments] = await Promise.all([
    ComplaintCategory.find().lean(),
    Department.find().lean(),
  ]);
  const catMap = new Map(categories.map((c) => [c._id.toString(), c]));
  const deptMap = new Map(departments.map((d) => [d._id.toString(), d]));

  const slaComplianceRate =
    totalCount > 0 ? Number((((totalCount - breachedCount) / totalCount) * 100).toFixed(1)) : 100;

  return {
    kpis: {
      totalComplaints: totalCount,
      openComplaints: openCount,
      resolvedComplaints: resolvedCount,
      slaBreachedActive: breachedCount,
      criticalActive: criticalCount,
      avgRiskScore: avgRiskAgg[0] ? Math.round(avgRiskAgg[0].avgRisk) : 0,
      avgResolutionHours: avgResolutionAgg[0] ? Number(avgResolutionAgg[0].avgHours.toFixed(1)) : 0,
      slaComplianceRate,
      totalEscalations: recentEscalations,
      avgFeedbackRating: feedbackAgg[0] ? Number(feedbackAgg[0].avgRating.toFixed(2)) : 0,
      feedbackCount: feedbackAgg[0]?.count || 0,
    },
    byStatus: statusAgg.map((s) => ({ status: s._id, count: s.count })),
    byPriority: priorityAgg.map((p) => ({ priority: p._id, count: p.count })),
    byCategory: categoryAgg.map((c) => {
      const cat = catMap.get(c._id?.toString());
      return {
        categoryId: c._id,
        name: cat?.name || 'Unknown',
        color: cat?.color || '#0D9488',
        count: c.count,
        avgRisk: Math.round(c.avgRisk || 0),
      };
    }),
    byDepartment: deptAgg
      .map((d) => {
        const dept = deptMap.get(d._id?.toString());
        return {
          departmentId: d._id,
          name: dept?.name || 'Unknown',
          code: dept?.code || 'N/A',
          total: d.total,
          open: d.open,
          resolved: d.resolved,
          breached: d.breached,
          avgRisk: Math.round(d.avgRisk || 0),
        };
      })
      .sort((a, b) => b.total - a.total),
    byWard: wardAgg.map((w) => ({
      ward: w._id,
      total: w.total,
      open: w.open,
      critical: w.critical,
      avgRisk: Math.round(w.avgRisk || 0),
    })),
  };
}

export async function getHotspotAnalysis(departmentFilterId?: string | null) {
  const settings = await getSystemSettings();
  const { gridSizeDegrees, minComplaintsForHotspot, zScoreThreshold } = settings.hotspot;

  const match: Record<string, unknown> = { duplicateOf: null };
  if (departmentFilterId) {
    match.departmentId = new Types.ObjectId(departmentFilterId);
  }

  const complaints = await Complaint.find(match)
    .select('location ward riskScore priority status categoryId')
    .populate('categoryId', 'name color')
    .lean();

  // Grid cell binning
  const bins = new Map<
    string,
    {
      latSum: number;
      lngSum: number;
      count: number;
      openCount: number;
      riskSum: number;
      criticalCount: number;
      wards: Map<string, number>;
      categories: Map<string, number>;
    }
  >();

  for (const c of complaints) {
    const [lng, lat] = c.location.coordinates;
    const gx = Math.floor(lng / gridSizeDegrees);
    const gy = Math.floor(lat / gridSizeDegrees);
    const key = `${gx}:${gy}`;
    if (!bins.has(key)) {
      bins.set(key, {
        latSum: 0,
        lngSum: 0,
        count: 0,
        openCount: 0,
        riskSum: 0,
        criticalCount: 0,
        wards: new Map(),
        categories: new Map(),
      });
    }
    const b = bins.get(key)!;
    b.latSum += lat;
    b.lngSum += lng;
    b.count++;
    if (!['Resolved', 'Rejected'].includes(c.status)) b.openCount++;
    b.riskSum += c.riskScore || 0;
    if (c.priority === 'Critical') b.criticalCount++;
    b.wards.set(c.ward, (b.wards.get(c.ward) || 0) + 1);
    const catName = (c.categoryId as { name?: string })?.name || 'Other';
    b.categories.set(catName, (b.categories.get(catName) || 0) + 1);
  }

  const cellCounts = Array.from(bins.values()).map((b) => b.count);
  const mean = cellCounts.length ? cellCounts.reduce((a, b) => a + b, 0) / cellCounts.length : 0;
  const variance = cellCounts.length
    ? cellCounts.reduce((sum, v) => sum + Math.pow(v - mean, 2), 0) / cellCounts.length
    : 0;
  const stdDev = Math.sqrt(variance) || 1;

  const hotspots = Array.from(bins.entries())
    .map(([key, b]) => {
      const zScore = Number(((b.count - mean) / stdDev).toFixed(2));
      const avgRisk = Math.round(b.riskSum / b.count);
      const topWard = Array.from(b.wards.entries()).sort((x, y) => y[1] - x[1])[0]?.[0] || 'Unknown';
      const topCategory =
        Array.from(b.categories.entries()).sort((x, y) => y[1] - x[1])[0]?.[0] || 'Mixed';
      const isHotspot = b.count >= minComplaintsForHotspot && (zScore >= zScoreThreshold || avgRisk >= 70);
      return {
        id: key,
        lat: Number((b.latSum / b.count).toFixed(6)),
        lng: Number((b.lngSum / b.count).toFixed(6)),
        count: b.count,
        openCount: b.openCount,
        criticalCount: b.criticalCount,
        avgRisk,
        zScore,
        isHotspot,
        intensity: isHotspot ? (avgRisk >= 75 || b.criticalCount > 0 ? 'high' : 'elevated') : 'normal',
        topWard,
        topCategory,
      };
    })
    .filter((h) => h.count >= minComplaintsForHotspot)
    .sort((a, b) => b.avgRisk * b.count - a.avgRisk * a.count);

  return {
    method: 'Spatial Grid Binning with Z-Score Concentration Threshold',
    parameters: { gridSizeDegrees, minComplaintsForHotspot, zScoreThreshold },
    baselineMeanPerCell: Number(mean.toFixed(2)),
    hotspots,
  };
}

/**
 * Trend & Illustrative Predictive Analytics.
 * Computes genuine weekly volume trends and simple linear regression slope projection.
 * Explicitly labels results as illustrative when historical depth is limited or seeded.
 */
export async function getPredictiveTrends(departmentFilterId?: string | null) {
  const match: Record<string, unknown> = { duplicateOf: null };
  if (departmentFilterId) {
    match.departmentId = new Types.ObjectId(departmentFilterId);
  }

  const since = new Date(Date.now() - 84 * 24 * 60 * 60 * 1000); // 12 weeks
  const weeklyAgg = await Complaint.aggregate([
    { $match: { ...match, createdAt: { $gte: since } } },
    {
      $group: {
        _id: {
          year: { $isoWeekYear: '$createdAt' },
          week: { $isoWeek: '$createdAt' },
        },
        count: { $sum: 1 },
        avgRisk: { $avg: '$riskScore' },
      },
    },
    { $sort: { '_id.year': 1, '_id.week': 1 } },
  ]);

  const series = weeklyAgg.map((w, idx) => ({
    label: `W${w._id.week}`,
    index: idx,
    actual: w.count,
    avgRisk: Math.round(w.avgRisk || 0),
    projected: null as number | null,
  }));

  // Simple least-squares linear regression for next 4 weeks
  const n = series.length;
  let slope = 0;
  let intercept = n ? series[n - 1].actual : 0;
  if (n >= 2) {
    const sumX = series.reduce((a, p) => a + p.index, 0);
    const sumY = series.reduce((a, p) => a + p.actual, 0);
    const sumXY = series.reduce((a, p) => a + p.index * p.actual, 0);
    const sumXX = series.reduce((a, p) => a + p.index * p.index, 0);
    const denom = n * sumXX - sumX * sumX;
    if (denom !== 0) {
      slope = (n * sumXY - sumX * sumY) / denom;
      intercept = (sumY - slope * sumX) / n;
    }
  }

  const forecastPoints = [];
  for (let i = 1; i <= 4; i++) {
    const x = n - 1 + i;
    forecastPoints.push({
      label: `Proj +${i}w`,
      index: x,
      actual: null as number | null,
      avgRisk: null as number | null,
      projected: Math.max(0, Math.round(intercept + slope * x)),
    });
  }

  // Repeat-prone wards & rising categories (last 30d vs prior 30d)
  const d30 = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
  const d60 = new Date(Date.now() - 60 * 24 * 60 * 60 * 1000);

  const [recentCats, priorCats, repeatWards, deptBacklogs] = await Promise.all([
    Complaint.aggregate([
      { $match: { ...match, createdAt: { $gte: d30 } } },
      { $group: { _id: '$categoryId', count: { $sum: 1 } } },
    ]),
    Complaint.aggregate([
      { $match: { ...match, createdAt: { $gte: d60, $lt: d30 } } },
      { $group: { _id: '$categoryId', count: { $sum: 1 } } },
    ]),
    Complaint.aggregate([
      { $match: match },
      {
        $group: {
          _id: '$ward',
          total: { $sum: 1 },
          reopened: { $sum: '$reopenedCount' },
          duplicates: { $sum: '$duplicateCount' },
          avgRisk: { $avg: '$riskScore' },
        },
      },
      { $sort: { total: -1, avgRisk: -1 } },
      { $limit: 6 },
    ]),
    Complaint.aggregate([
      { $match: { ...match, status: { $nin: ['Resolved', 'Rejected'] } } },
      {
        $group: {
          _id: '$departmentId',
          openBacklog: { $sum: 1 },
          overdue: { $sum: { $cond: [{ $eq: ['$slaBreached', true] }, 1, 0] } },
          avgRisk: { $avg: '$riskScore' },
        },
      },
      { $sort: { openBacklog: -1 } },
    ]),
  ]);

  const [cats, depts] = await Promise.all([ComplaintCategory.find().lean(), Department.find().lean()]);
  const catMap = new Map(cats.map((c) => [c._id.toString(), c.name]));
  const deptMap = new Map(depts.map((d) => [d._id.toString(), d.name]));
  const priorMap = new Map(priorCats.map((p) => [p._id.toString(), p.count]));

  const categoryTrends = recentCats
    .map((r) => {
      const prev = priorMap.get(r._id.toString()) || 0;
      const changePct = prev > 0 ? Math.round(((r.count - prev) / prev) * 100) : r.count > 0 ? 100 : 0;
      return {
        categoryId: r._id,
        name: catMap.get(r._id.toString()) || 'Unknown',
        recent30d: r.count,
        prior30d: prev,
        changePercent: changePct,
      };
    })
    .sort((a, b) => b.recent30d - a.recent30d);

  return {
    isIllustrative: true,
    disclaimer:
      'Illustrative statistical trend projection calculated via ordinary least-squares regression over current database history (includes seeded demonstration data). Not an evaluated ML/AI forecast.',
    slopePerWeek: Number(slope.toFixed(2)),
    timeline: [...series, ...forecastPoints],
    repeatProneWards: repeatWards.map((w) => ({
      ward: w._id,
      total: w.total,
      reopened: w.reopened,
      linkedDuplicates: w.duplicates,
      avgRisk: Math.round(w.avgRisk || 0),
      recurrenceScore: Math.min(100, Math.round(w.total * 12 + w.reopened * 15 + w.duplicates * 10)),
    })),
    categoryTrends,
    departmentBacklogs: deptBacklogs.map((d) => ({
      departmentId: d._id,
      name: deptMap.get(d._id.toString()) || 'Unknown',
      openBacklog: d.openBacklog,
      overdue: d.overdue,
      avgRisk: Math.round(d.avgRisk || 0),
      backlogRiskLevel: d.overdue >= 2 || d.openBacklog >= 5 ? 'High' : d.openBacklog >= 3 ? 'Elevated' : 'Stable',
    })),
  };
}
