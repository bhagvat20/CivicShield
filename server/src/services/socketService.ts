import { Server as HttpServer } from 'http';
import { Server, Socket } from 'socket.io';
import jwt from 'jsonwebtoken';
import { env } from '../config/env';
import { User } from '../models';

interface SocketAuthData {
  userId: string;
  role: string;
  departmentId: string | null;
}

let io: Server | null = null;

export function initSocket(server: HttpServer): Server {
  io = new Server(server, {
    cors: {
      origin: env.clientUrl.split(',').map((s) => s.trim()),
      credentials: true,
    },
  });

  io.use(async (socket: Socket, next) => {
    try {
      const token =
        (socket.handshake.auth?.token as string) ||
        (socket.handshake.headers?.authorization?.replace('Bearer ', '') as string);
      if (!token) {
        return next(new Error('Authentication required'));
      }
      const decoded = jwt.verify(token, env.jwtSecret) as { userId: string };
      const user = await User.findById(decoded.userId).select('role departmentId isActive');
      if (!user || !user.isActive) {
        return next(new Error('Invalid user session'));
      }
      socket.data.auth = {
        userId: user._id.toString(),
        role: user.role,
        departmentId: user.departmentId ? user.departmentId.toString() : null,
      } satisfies SocketAuthData;
      next();
    } catch {
      next(new Error('Invalid token'));
    }
  });

  io.on('connection', (socket: Socket) => {
    const auth = socket.data.auth as SocketAuthData | undefined;
    if (!auth) {
      socket.disconnect(true);
      return;
    }

    // Strictly scoped rooms: citizens only receive their own events
    socket.join(`user:${auth.userId}`);
    if (auth.role === 'admin') {
      socket.join('role:admin');
    }
    if ((auth.role === 'officer' || auth.role === 'field_worker') && auth.departmentId) {
      socket.join(`dept:${auth.departmentId}`);
    }
    socket.join(`role:${auth.role}`);

    socket.on('complaint:subscribe', (complaintId: string) => {
      if (auth.role === 'admin' || auth.role === 'officer' || auth.role === 'field_worker') {
        socket.join(`complaint:${complaintId}`);
      }
    });

    socket.on('complaint:unsubscribe', (complaintId: string) => {
      socket.leave(`complaint:${complaintId}`);
    });
  });

  return io;
}

export function getIO(): Server | null {
  return io;
}

export function emitToUser(userId: string, event: string, payload: unknown): void {
  io?.to(`user:${userId}`).emit(event, payload);
}

export function emitToDepartment(departmentId: string, event: string, payload: unknown): void {
  io?.to(`dept:${departmentId}`).emit(event, payload);
}

export function emitToAdmins(event: string, payload: unknown): void {
  io?.to('role:admin').emit(event, payload);
}

export function emitComplaintUpdate(
  payload: {
    complaintId: string;
    reporterId: string;
    departmentId?: string | null;
    assignedWorkerId?: string | null;
    assignedOfficerId?: string | null;
  },
  event: string,
  data: unknown
): void {
  if (!io) return;
  io.to(`user:${payload.reporterId}`).emit(event, data);
  if (payload.departmentId) {
    io.to(`dept:${payload.departmentId}`).emit(event, data);
  }
  if (payload.assignedWorkerId) {
    io.to(`user:${payload.assignedWorkerId}`).emit(event, data);
  }
  if (payload.assignedOfficerId) {
    io.to(`user:${payload.assignedOfficerId}`).emit(event, data);
  }
  io.to('role:admin').emit(event, data);
  io.to(`complaint:${payload.complaintId}`).emit(event, data);
}
