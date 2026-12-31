import { randomUUID } from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';

export interface RequestWithContext extends Request {
  requestId?: string;
  currentUser?: {
    id: string;
    sessionId: string;
    email: string;
    displayName: string;
    timezone: string;
  };
}

export function requestIdMiddleware(req: RequestWithContext, res: Response, next: NextFunction): void {
  const incoming = req.header('x-request-id');
  const id = incoming && /^[a-zA-Z0-9_-]{8,64}$/.test(incoming) ? incoming : `req_${randomUUID()}`;
  req.requestId = id;
  res.setHeader('X-Request-Id', id);
  next();
}
