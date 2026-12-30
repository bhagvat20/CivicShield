export const USER_ROLES = ['citizen', 'officer', 'field_worker', 'admin'] as const;
export type UserRole = (typeof USER_ROLES)[number];

export const COMPLAINT_STATUSES = [
  'Submitted',
  'Under Verification',
  'Verified',
  'Assigned',
  'In Progress',
  'Resolved',
  'Reopened',
  'Rejected',
] as const;
export type ComplaintStatus = (typeof COMPLAINT_STATUSES)[number];

export const PRIORITY_LEVELS = ['Critical', 'High', 'Medium', 'Low'] as const;
export type PriorityLevel = (typeof PRIORITY_LEVELS)[number];

export const EVIDENCE_STAGES = [
  'submission',
  'verification',
  'before_work',
  'after_work',
  'resolution',
] as const;
export type EvidenceStage = (typeof EVIDENCE_STAGES)[number];

export const EVIDENCE_VERIFICATION_STATUSES = ['pending', 'approved', 'rejected'] as const;
export type EvidenceVerificationStatus = (typeof EVIDENCE_VERIFICATION_STATUSES)[number];

export const VALID_STATUS_TRANSITIONS: Record<ComplaintStatus, ComplaintStatus[]> = {
  Submitted: ['Under Verification', 'Verified', 'Assigned', 'Rejected'],
  'Under Verification': ['Verified', 'Assigned', 'Rejected'],
  Verified: ['Assigned', 'In Progress', 'Rejected'],
  Assigned: ['In Progress', 'Verified', 'Resolved', 'Rejected'],
  'In Progress': ['Resolved', 'Assigned', 'Rejected'],
  Resolved: ['Reopened'],
  Reopened: ['Under Verification', 'Verified', 'Assigned', 'In Progress', 'Rejected'],
  Rejected: ['Reopened'],
};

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
] as const;

export const ALLOWED_IMAGE_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
] as const;
