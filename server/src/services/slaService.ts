import cron from 'node-cron';
import {
  Complaint,
  EscalationHistory,
  SLAConfiguration,
  User,
} from '../models';
import { PriorityLevel } from '../utils/constants';
import { env } from '../config/env';
import { createNotification, notifyAdmins, notifyDepartmentOfficers } from './notificationService';
import { emitComplaintUpdate } from './socketService';
import { logAudit } from '../middleware/audit';

const DEFAULT_SLA_HOURS: Record<PriorityLevel, number> = {
  Critical: 24,
  High: 48,
  Medium: 120,
  Low: 168,
};

export async function calculateSLAForPriority(
  priority: PriorityLevel,
  startTime: Date = new Date(),
  slaMultiplier = 1
) {
  let config = await SLAConfiguration.findOne({ priority, isActive: true });
  const baseHours = config ? config.targetHours : DEFAULT_SLA_HOURS[priority];
  const targetHours = Math.max(1, Math.round(baseHours * slaMultiplier));
  const dueDate = new Date(startTime.getTime() + targetHours * 60 * 60 * 1000);

  return {
    slaConfigId: config?._id || null,
    slaTargetHours: targetHours,
    slaStartTime: startTime,
    slaDueDate: dueDate,
  };
}

export interface SLAScanSummary {
  scanned: number;
  warningsTriggered: number;
  newlyBreached: number;
  escalationsCreated: number;
  timestamp: string;
}

export async function runSLAScan(triggeredBy: 'system_cron' | 'manual' = 'system_cron'): Promise<SLAScanSummary> {
  const configs = await SLAConfiguration.find({ isActive: true }).lean();
  const configMap = new Map(configs.map((c) => [c.priority, c]));

  const activeComplaints = await Complaint.find({
    status: { $nin: ['Resolved', 'Rejected'] },
    duplicateOf: null,
  });

  const now = Date.now();
  let warningsTriggered = 0;
  let newlyBreached = 0;
  let escalationsCreated = 0;

  for (const complaint of activeComplaints) {
    const startMs = new Date(complaint.slaStartTime).getTime();
    const dueMs = new Date(complaint.slaDueDate).getTime();
    const totalMs = Math.max(1, dueMs - startMs);
    const elapsedMs = Math.max(0, now - startMs);
    const percentElapsed = (elapsedMs / totalMs) * 100;

    const config = configMap.get(complaint.priority);
    const warningPct = config?.warningThresholdPercent ?? 75;
    let modified = false;

    // 1. Warning notification
    if (percentElapsed >= warningPct && !complaint.slaWarningTriggered && now < dueMs) {
      complaint.slaWarningTriggered = true;
      modified = true;
      warningsTriggered++;

      await notifyDepartmentOfficers(complaint.departmentId, {
        complaintId: complaint._id,
        type: 'sla_warning',
        title: `SLA Warning: ${complaint.trackingNumber}`,
        message: `${complaint.priority} complaint "${complaint.title}" has used ${Math.round(
          percentElapsed
        )}% of its ${complaint.slaTargetHours}h SLA window.`,
      });
    }

    // 2. Overdue breach detection
    if (now >= dueMs && !complaint.slaBreached) {
      complaint.slaBreached = true;
      modified = true;
      newlyBreached++;

      await notifyDepartmentOfficers(complaint.departmentId, {
        complaintId: complaint._id,
        type: 'escalation',
        title: `SLA Breached: ${complaint.trackingNumber}`,
        message: `${complaint.priority} complaint "${complaint.title}" is now past its SLA deadline.`,
      });
    }

    // 3. Evaluate configurable escalation rules
    const rules = (config?.escalationRules || []).slice().sort((a, b) => a.level - b.level);
    for (const rule of rules) {
      if (percentElapsed >= rule.triggerAfterPercentOfSLA && complaint.escalatedLevel < rule.level) {
        complaint.escalatedLevel = rule.level;
        modified = true;
        escalationsCreated++;

        const notifiedIds: string[] = [];
        if (rule.notifyRoles.includes('officer')) {
          const ids = await notifyDepartmentOfficers(complaint.departmentId, {
            complaintId: complaint._id,
            type: 'escalation',
            title: `Escalation L${rule.level}: ${complaint.trackingNumber}`,
            message: `${rule.label} — ${Math.round(percentElapsed)}% of SLA elapsed for "${complaint.title}".`,
          });
          notifiedIds.push(...ids);
        }
        if (rule.notifyRoles.includes('admin')) {
          const ids = await notifyAdmins({
            complaintId: complaint._id,
            type: 'escalation',
            title: `Admin Escalation L${rule.level}: ${complaint.trackingNumber}`,
            message: `${rule.label} — "${complaint.title}" requires immediate oversight (${Math.round(
              percentElapsed
            )}% SLA elapsed).`,
          });
          notifiedIds.push(...ids);
        }
        if (rule.notifyRoles.includes('field_worker') && complaint.assignedWorkerId) {
          await createNotification({
            recipientId: complaint.assignedWorkerId,
            complaintId: complaint._id,
            type: 'escalation',
            title: `Escalation L${rule.level}: ${complaint.trackingNumber}`,
            message: `Urgent attention required on assigned task "${complaint.title}".`,
          });
          notifiedIds.push(complaint.assignedWorkerId.toString());
        }

        // Deduplicate recipient IDs
        const uniqueIds = Array.from(new Set(notifiedIds));
        await EscalationHistory.create({
          complaintId: complaint._id,
          departmentId: complaint.departmentId,
          level: rule.level,
          ruleLabel: rule.label,
          reason: `Automated escalation triggered at ${Math.round(percentElapsed)}% of ${complaint.slaTargetHours}h SLA target`,
          triggeredBy,
          notifiedUserIds: uniqueIds,
        });

        await logAudit({
          action: 'SLA_AUTO_ESCALATE',
          resourceType: 'Complaint',
          resourceId: complaint._id.toString(),
          details: {
            trackingNumber: complaint.trackingNumber,
            level: rule.level,
            ruleLabel: rule.label,
            percentElapsed: Math.round(percentElapsed),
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
          'complaint:escalated',
          {
            complaintId: complaint._id,
            trackingNumber: complaint.trackingNumber,
            escalatedLevel: rule.level,
            slaBreached: complaint.slaBreached,
            ruleLabel: rule.label,
          }
        );
      }
    }

    if (modified) {
      await complaint.save();
    }
  }

  // Fallback check: keep admin notified if overdue without custom rules
  if (newlyBreached > 0 && escalationsCreated === 0) {
    const admins = await User.find({ role: 'admin', isActive: true }).select('_id');
    await Promise.all(
      admins.map((a) =>
        createNotification({
          recipientId: a._id,
          type: 'escalation',
          title: `${newlyBreached} SLA Breach(es) Detected`,
          message: `Background SLA monitor flagged ${newlyBreached} newly overdue complaint(s).`,
        })
      )
    );
  }

  return {
    scanned: activeComplaints.length,
    warningsTriggered,
    newlyBreached,
    escalationsCreated,
    timestamp: new Date().toISOString(),
  };
}

let scheduledTask: cron.ScheduledTask | null = null;

export function startSLAScheduler(): void {
  if (scheduledTask) return;
  if (!cron.validate(env.slaCronSchedule)) {
    console.warn(`[SLA Scheduler] Invalid cron expression "${env.slaCronSchedule}", defaulting to */5 * * * *`);
  }
  const expr = cron.validate(env.slaCronSchedule) ? env.slaCronSchedule : '*/5 * * * *';
  scheduledTask = cron.schedule(expr, async () => {
    try {
      const summary = await runSLAScan('system_cron');
      if (summary.newlyBreached > 0 || summary.escalationsCreated > 0 || summary.warningsTriggered > 0) {
        console.log('[SLA Scheduler]', JSON.stringify(summary));
      }
    } catch (err) {
      console.error('[SLA Scheduler] Error during scan:', err);
    }
  });
  console.log(`[SLA Scheduler] Started with schedule "${expr}"`);
}

export function stopSLAScheduler(): void {
  if (scheduledTask) {
    scheduledTask.stop();
    scheduledTask = null;
  }
}
