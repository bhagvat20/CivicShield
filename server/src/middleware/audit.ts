import { Request } from 'express';
import { AuditLog } from '../models';
import { AuthRequest } from './auth';

interface AuditOptions {
  req?: Request | AuthRequest;
  actorId?: string | null;
  actorEmail?: string;
  actorRole?: string;
  action: string;
  resourceType: string;
  resourceId?: string;
  details?: Record<string, unknown>;
  status?: 'success' | 'failure';
}

export async function logAudit(opts: AuditOptions): Promise<void> {
  try {
    const authReq = opts.req as AuthRequest | undefined;
    await AuditLog.create({
      actorId: opts.actorId !== undefined ? opts.actorId : authReq?.user?._id || null,
      actorEmail: opts.actorEmail || authReq?.user?.email || 'system',
      actorRole: opts.actorRole || authReq?.user?.role || 'system',
      action: opts.action,
      resourceType: opts.resourceType,
      resourceId: opts.resourceId || '',
      details: opts.details || {},
      ipAddress: opts.req?.ip || opts.req?.socket?.remoteAddress || '',
      userAgent: (opts.req?.headers?.['user-agent'] as string) || '',
      status: opts.status || 'success',
    });
  } catch (err) {
    console.error('[AuditLog] Failed to write audit entry:', err);
  }
}
