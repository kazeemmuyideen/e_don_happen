import { createHash } from 'node:crypto';
import type { Request } from 'express';

export function getAuthenticatedUserId(req: Request): string | undefined {
  const user = (req as Request & { user?: { id?: unknown; sub?: unknown } })
    .user;
  if (typeof user?.id === 'string' && user.id) return user.id;
  if (typeof user?.sub === 'string' && user.sub) return user.sub;
  return undefined;
}

export function hashRequestIp(req: Request): string {
  const value = req.ip || req.socket?.remoteAddress || 'unknown';
  return createHash('sha256').update(String(value)).digest('hex').slice(0, 12);
}
