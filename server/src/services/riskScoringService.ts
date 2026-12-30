import { Types } from 'mongoose';
import { Complaint, ComplaintCategory, IRiskFactorBreakdown } from '../models';
import { PriorityLevel } from '../utils/constants';
import { getSystemSettings } from './settingsService';

export interface RiskCalculationInput {
  categoryId: string | Types.ObjectId;
  severity: number; // 1-5
  publicSafetyImpact: number; // 1-5
  affectedPeopleCount: number;
  locationSensitivity: number; // 1-5
  coordinates: [number, number]; // [lng, lat]
  createdAt?: Date;
  excludeComplaintId?: string | Types.ObjectId;
  linkedDuplicateCount?: number;
}

export interface RiskCalculationResult {
  riskScore: number;
  priority: PriorityLevel;
  riskBreakdown: IRiskFactorBreakdown[];
  nearbyRepeatCount: number;
  modelLabel: string;
}

export async function calculateRiskScore(input: RiskCalculationInput): Promise<RiskCalculationResult> {
  const [settings, category] = await Promise.all([
    getSystemSettings(),
    ComplaintCategory.findById(input.categoryId),
  ]);

  const weights = settings.riskWeights;
  const totalWeight =
    weights.category +
    weights.severity +
    weights.publicSafety +
    weights.affectedPeople +
    weights.issueAge +
    weights.locationSensitivity +
    weights.repeatedReports;
  const norm = totalWeight > 0 ? 1 / totalWeight : 1;

  // Real MongoDB geospatial count of nearby same-category complaints within configurable window
  const windowDate = new Date(
    Date.now() - settings.duplicateDetection.timeWindowDays * 24 * 60 * 60 * 1000
  );
  const geoQuery: Record<string, unknown> = {
    categoryId: input.categoryId,
    createdAt: { $gte: windowDate },
    location: {
      $near: {
        $geometry: { type: 'Point', coordinates: input.coordinates },
        $maxDistance: settings.duplicateDetection.distanceMeters,
      },
    },
  };
  if (input.excludeComplaintId) {
    geoQuery._id = { $ne: new Types.ObjectId(input.excludeComplaintId.toString()) };
  }

  let nearbyRepeatCount = 0;
  try {
    const nearbyDocs = await Complaint.find(geoQuery).select('_id').limit(25);
    nearbyRepeatCount = nearbyDocs.length;
  } catch {
    nearbyRepeatCount = 0;
  }
  const totalRepeats = nearbyRepeatCount + (input.linkedDuplicateCount || 0);

  // 1. Category base risk
  const catBase = category ? category.baseSeverity : 3;
  const catScore = Math.min(100, (catBase / 5) * 100);

  // 2. Reported severity (1-5)
  const sevClamped = Math.max(1, Math.min(5, input.severity));
  const sevScore = (sevClamped / 5) * 100;

  // 3. Public safety impact (1-5), weighted slightly by category safety weight
  const safetyWeightBoost = category ? category.safetyImpactWeight / 5 : 0.6;
  const safetyClamped = Math.max(1, Math.min(5, input.publicSafetyImpact));
  const safetyScore = Math.min(100, ((safetyClamped / 5) * 0.8 + safetyWeightBoost * 0.2) * 100);

  // 4. Affected people (logarithmic scale: 1 -> 10, 50 -> 55, 500 -> 85, 2000+ -> 100)
  const affected = Math.max(1, input.affectedPeopleCount);
  const affectedScore = Math.min(100, Math.round((Math.log10(affected + 1) / Math.log10(2001)) * 100));

  // 5. Issue age (hours unresolved: 0h -> 0, 24h -> 30, 72h -> 60, 168h+ -> 100)
  const ageHours = input.createdAt
    ? Math.max(0, (Date.now() - new Date(input.createdAt).getTime()) / (1000 * 60 * 60))
    : 0;
  const ageScore = Math.min(100, Math.round((ageHours / 168) * 100));

  // 6. Location sensitivity (1=remote, 2=residential, 3=commercial, 4=arterial road/transit, 5=hospital/school/critical hub)
  const sensClamped = Math.max(1, Math.min(5, input.locationSensitivity));
  const sensScore = (sensClamped / 5) * 100;

  // 7. Repeated / nearby reports (0 -> 0, 1 -> 30, 3 -> 70, 5+ -> 100)
  const repeatScore = Math.min(100, Math.round((totalRepeats / 5) * 100));

  const buildFactor = (
    factor: string,
    rawValue: string,
    normalizedScore: number,
    rawWeight: number,
    explanation: string
  ): IRiskFactorBreakdown => {
    const effectiveWeight = Number((rawWeight * norm).toFixed(3));
    return {
      factor,
      rawValue,
      normalizedScore: Math.round(normalizedScore),
      weight: effectiveWeight,
      weightedContribution: Number((normalizedScore * effectiveWeight).toFixed(1)),
      explanation,
    };
  };

  const breakdown: IRiskFactorBreakdown[] = [
    buildFactor(
      'Issue Category Base Risk',
      `${category?.name || 'General'} (${catBase}/5)`,
      catScore,
      weights.category,
      `Baseline infrastructure hazard score assigned to ${category?.name || 'this category'}.`
    ),
    buildFactor(
      'Reported Severity',
      `${sevClamped}/5`,
      sevScore,
      weights.severity,
      `Damage extent rated ${sevClamped} out of 5.`
    ),
    buildFactor(
      'Public Safety Impact',
      `${safetyClamped}/5`,
      safetyScore,
      weights.publicSafety,
      `Immediate citizen hazard potential factored with category safety weight.`
    ),
    buildFactor(
      'Affected Population',
      `~${affected.toLocaleString()} people`,
      affectedScore,
      weights.affectedPeople,
      `Logarithmic exposure scale covering residents, commuters, or pedestrians impacted.`
    ),
    buildFactor(
      'Unresolved Issue Age',
      `${Math.round(ageHours)} hours`,
      ageScore,
      weights.issueAge,
      ageHours < 1
        ? 'Newly reported issue; age penalty builds over 7 days.'
        : `Issue has remained open for ${Math.round(ageHours)} hours.`
    ),
    buildFactor(
      'Location Sensitivity',
      `${sensClamped}/5`,
      sensScore,
      weights.locationSensitivity,
      `Proximity rating to hospitals, schools, transit corridors, or critical civic hubs.`
    ),
    buildFactor(
      'Repeated / Nearby Reports',
      `${totalRepeats} report(s)`,
      repeatScore,
      weights.repeatedReports,
      `${nearbyRepeatCount} nearby report(s) within ${settings.duplicateDetection.distanceMeters}m and ${input.linkedDuplicateCount || 0} linked duplicate(s).`
    ),
  ];

  const totalScore = Math.min(
    100,
    Math.max(
      0,
      Math.round(breakdown.reduce((sum, item) => sum + item.weightedContribution, 0))
    )
  );

  let priority: PriorityLevel = 'Low';
  if (totalScore >= settings.priorityThresholds.critical) {
    priority = 'Critical';
  } else if (totalScore >= settings.priorityThresholds.high) {
    priority = 'High';
  } else if (totalScore >= settings.priorityThresholds.medium) {
    priority = 'Medium';
  }

  return {
    riskScore: totalScore,
    priority,
    riskBreakdown: breakdown,
    nearbyRepeatCount,
    modelLabel: 'Deterministic Weighted Risk Model (Configurable Rules Engine)',
  };
}
