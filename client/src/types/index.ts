export type UserRole = 'citizen' | 'officer' | 'field_worker' | 'admin';

export type ComplaintStatus =
  | 'Submitted'
  | 'Under Verification'
  | 'Verified'
  | 'Assigned'
  | 'In Progress'
  | 'Resolved'
  | 'Reopened'
  | 'Rejected';

export type PriorityLevel = 'Critical' | 'High' | 'Medium' | 'Low';

export interface DepartmentRef {
  _id: string;
  name: string;
  code: string;
  description?: string;
  contactEmail?: string;
  contactPhone?: string;
  slaMultiplier?: number;
  isActive?: boolean;
  headOfficerId?: { _id: string; name: string; email: string; badgeNumber?: string } | null;
  stats?: { total: number; open: number; breached: number };
  staffCount?: number;
}

export interface CategoryRef {
  _id: string;
  name: string;
  slug: string;
  description?: string;
  defaultDepartmentId: DepartmentRef | string;
  baseSeverity: number;
  safetyImpactWeight: number;
  icon: string;
  color: string;
  isActive: boolean;
}

export interface User {
  _id: string;
  name: string;
  email: string;
  phone?: string;
  role: UserRole;
  ward?: string;
  badgeNumber?: string;
  departmentId?: DepartmentRef | string | null;
  isActive?: boolean;
  lastLoginAt?: string;
  notificationPreferences?: { inApp: boolean; email: boolean };
  createdAt?: string;
}

export interface RiskFactorBreakdown {
  factor: string;
  rawValue: string;
  normalizedScore: number;
  weight: number;
  weightedContribution: number;
  explanation: string;
}

export interface Complaint {
  _id: string;
  trackingNumber: string;
  title: string;
  description: string;
  categoryId: CategoryRef;
  departmentId: DepartmentRef;
  reporterId: User;
  assignedOfficerId?: User | null;
  assignedWorkerId?: User | null;
  location: { type: 'Point'; coordinates: [number, number] }; // [lng, lat]
  address: string;
  ward: string;
  landmark?: string;
  incidentDate: string;
  contactPhone?: string;
  contactEmail?: string;
  status: ComplaintStatus;
  severity: number;
  publicSafetyImpact: number;
  affectedPeopleCount: number;
  locationSensitivity: number;
  priority: PriorityLevel;
  riskScore: number;
  riskBreakdown: RiskFactorBreakdown[];
  riskModelLabel: string;
  duplicateOf?: { _id: string; trackingNumber: string; title: string; status: string; priority: string } | null;
  duplicateCount: number;
  slaStartTime: string;
  slaDueDate: string;
  slaTargetHours: number;
  slaBreached: boolean;
  slaWarningTriggered: boolean;
  escalatedLevel: number;
  verificationStatus: 'Pending' | 'Verified' | 'Flagged';
  verifiedBy?: User | null;
  verifiedAt?: string;
  verificationNotes?: string;
  completionSummary?: string;
  resolvedAt?: string;
  reopenedCount: number;
  createdAt: string;
  updatedAt: string;
  // Optional SLA monitor computed fields
  remainingHours?: number;
  percentElapsed?: number;
  slaState?: 'breached' | 'at_risk' | 'on_track';
}

export interface StatusHistoryItem {
  _id: string;
  fromStatus?: ComplaintStatus | null;
  toStatus: ComplaintStatus;
  changedByName: string;
  changedByRole: UserRole;
  explanation: string;
  createdAt: string;
}

export interface EvidenceItem {
  _id: string;
  complaintId: string;
  uploadedByName: string;
  uploadedByRole: UserRole;
  stage: 'submission' | 'verification' | 'before_work' | 'after_work' | 'resolution';
  fileName: string;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  url: string;
  caption: string;
  checksumSha256: string;
  verificationStatus: 'pending' | 'approved' | 'rejected';
  verificationNotes?: string;
  isLocked: boolean;
  createdAt: string;
}

export interface EscalationItem {
  _id: string;
  complaintId?: { _id: string; trackingNumber: string; title: string; priority: string; status: string; ward: string };
  departmentId?: DepartmentRef;
  level: number;
  ruleLabel: string;
  reason: string;
  triggeredBy: 'system_cron' | 'manual';
  triggeredByUserId?: { name: string; role: string } | null;
  createdAt: string;
}

export interface FeedbackItem {
  _id: string;
  complaintId?: { _id: string; trackingNumber: string; title: string; ward: string; priority: string };
  citizenId?: { name: string };
  departmentId?: DepartmentRef;
  rating: number;
  timelinessRating: number;
  qualityRating: number;
  comment: string;
  reopened: boolean;
  reopenReason?: string;
  createdAt: string;
}

export interface NotificationItem {
  _id: string;
  complaintId?: { _id: string; trackingNumber: string; title: string; status: string; priority: string } | string | null;
  type: string;
  title: string;
  message: string;
  isRead: boolean;
  createdAt: string;
}

export interface SLAConfig {
  _id: string;
  priority: PriorityLevel;
  targetHours: number;
  warningThresholdPercent: number;
  escalationRules: Array<{
    level: number;
    triggerAfterPercentOfSLA: number;
    notifyRoles: UserRole[];
    label: string;
  }>;
  isActive: boolean;
}

export interface DuplicateCandidate {
  complaint: {
    _id: string;
    trackingNumber: string;
    title: string;
    description: string;
    status: string;
    priority: string;
    riskScore: number;
    ward: string;
    address: string;
    createdAt: string;
    duplicateCount: number;
  };
  distanceMeters: number;
  textSimilarity: number;
  categoryMatch: boolean;
  recencyScore: number;
  combinedScore: number;
  matchReasons: string[];
}

export interface HotspotCell {
  id: string;
  lat: number;
  lng: number;
  count: number;
  openCount: number;
  criticalCount: number;
  avgRisk: number;
  zScore: number;
  isHotspot: boolean;
  intensity: 'high' | 'elevated' | 'normal';
  topWard: string;
  topCategory: string;
}

export interface SystemSettings {
  duplicateDetection: {
    distanceMeters: number;
    timeWindowDays: number;
    textSimilarityThreshold: number;
    combinedScoreThreshold: number;
  };
  riskWeights: {
    category: number;
    severity: number;
    publicSafety: number;
    affectedPeople: number;
    issueAge: number;
    locationSensitivity: number;
    repeatedReports: number;
  };
  priorityThresholds: {
    critical: number;
    high: number;
    medium: number;
  };
  hotspot: {
    gridSizeDegrees: number;
    minComplaintsForHotspot: number;
    zScoreThreshold: number;
  };
}

export const WARDS = [
  'Ward 01 - Indiranagar',
  'Ward 02 - Koramangala',
  'Ward 03 - Jayanagar',
  'Ward 04 - MG Road Central',
  'Ward 05 - Malleshwaram',
  'Ward 06 - Whitefield',
  'Ward 07 - HSR Layout',
  'Ward 08 - Hebbal',
  'Ward 09 - Rajajinagar',
  'Ward 10 - Electronic City',
];

export const COMPLAINT_STATUSES: ComplaintStatus[] = [
  'Submitted',
  'Under Verification',
  'Verified',
  'Assigned',
  'In Progress',
  'Resolved',
  'Reopened',
  'Rejected',
];
