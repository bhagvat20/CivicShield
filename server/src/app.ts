import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import compression from 'compression';
import morgan from 'morgan';
import rateLimit from 'express-rate-limit';
import path from 'path';
import fs from 'fs';
import { env } from './config/env';
import { ensureUploadDir } from './middleware/upload';
import { errorHandler } from './utils/errors';

import authRoutes from './routes/authRoutes';
import departmentRoutes from './routes/departmentRoutes';
import categoryRoutes from './routes/categoryRoutes';
import userRoutes from './routes/userRoutes';
import complaintRoutes from './routes/complaintRoutes';
import slaRoutes from './routes/slaRoutes';
import notificationRoutes from './routes/notificationRoutes';
import analyticsRoutes from './routes/analyticsRoutes';
import adminRoutes from './routes/adminRoutes';

export function createApp() {
  ensureUploadDir();
  const app = express();

  app.set('trust proxy', 1);

  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'", "'unsafe-inline'"],
          styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com', 'https://unpkg.com'],
          fontSrc: ["'self'", 'data:', 'https://fonts.gstatic.com'],
          imgSrc: [
            "'self'",
            'data:',
            'blob:',
            'https://*.tile.openstreetmap.org',
            'https://tile.openstreetmap.org',
            'https://*.basemaps.cartocdn.com',
            'https://unpkg.com',
          ],
          connectSrc: [
            "'self'",
            'ws:',
            'wss:',
            'https://nominatim.openstreetmap.org',
            'https://*.tile.openstreetmap.org',
            'https://*.basemaps.cartocdn.com',
          ],
          objectSrc: ["'none'"],
        },
      },
    })
  );

  const allowedOrigins = env.clientUrl.split(',').map((s) => s.trim());
  app.use(
    cors({
      origin: (origin, cb) => {
        if (!origin || allowedOrigins.includes(origin) || !env.isProd) {
          cb(null, true);
          return;
        }
        cb(new Error('Not allowed by CORS'));
      },
      credentials: true,
    })
  );

  app.use(compression());
  app.use(express.json({ limit: '2mb' }));
  app.use(express.urlencoded({ extended: true, limit: '2mb' }));

  if (!env.isTest) {
    app.use(morgan('dev'));
  }

  // API rate limiting (relaxed during automated tests)
  if (!env.isTest) {
    const apiLimiter = rateLimit({
      windowMs: 15 * 60 * 1000,
      max: 600,
      standardHeaders: true,
      legacyHeaders: false,
      message: {
        success: false,
        error: { code: 'RATE_LIMITED', message: 'Too many requests, please try again shortly.' },
      },
    });
    const authLimiter = rateLimit({
      windowMs: 15 * 60 * 1000,
      max: 60,
      message: {
        success: false,
        error: { code: 'AUTH_RATE_LIMITED', message: 'Too many auth attempts, try again later.' },
      },
    });
    app.use('/api/v1/', apiLimiter);
    app.use('/api/v1/auth/login', authLimiter);
    app.use('/api/v1/auth/register', authLimiter);
  }

  // Serve verified evidence uploads safely
  app.use('/uploads/evidence', express.static(path.resolve(env.uploadDir)));

  // Health check
  app.get('/api/v1/health', (_req, res) => {
    res.json({
      success: true,
      service: 'CivicShield API',
      status: 'operational',
      timestamp: new Date().toISOString(),
    });
  });

  // REST API v1 routes
  app.use('/api/v1/auth', authRoutes);
  app.use('/api/v1/departments', departmentRoutes);
  app.use('/api/v1/categories', categoryRoutes);
  app.use('/api/v1/users', userRoutes);
  app.use('/api/v1/complaints', complaintRoutes);
  app.use('/api/v1/sla', slaRoutes);
  app.use('/api/v1/notifications', notificationRoutes);
  app.use('/api/v1/analytics', analyticsRoutes);
  app.use('/api/v1/admin', adminRoutes);

  // 404 fallback for API routes
  app.use('/api/*', (_req, res) => {
    res.status(404).json({
      success: false,
      error: { code: 'NOT_FOUND', message: 'API endpoint not found' },
    });
  });

  // Serve built React frontend directly with Express gzip compression for fast single-port loading
  const clientDist = path.resolve(process.cwd(), '../client/dist');
  if (fs.existsSync(clientDist)) {
    app.use(express.static(clientDist, { maxAge: '1h', index: false }));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(clientDist, 'index.html'));
    });
  }

  app.use(errorHandler);
  return app;
}
