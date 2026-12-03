import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { config } from './config.js';
import { createAuthMiddleware } from './middleware/auth.js';
import { requireAnyAdmin, requireStudent, requireSuperAdmin } from './middleware/role.js';
import { createApiRateLimiter, createLoginLimiter } from './middleware/rateLimit.js';
import { errorHandler } from './middleware/error.js';
import { createAuthRouter } from './routes/auth.js';
import { createDashboardRouter } from './routes/dashboard.js';
import { createAttendanceRouter } from './routes/attendance.js';
import { createStudentsRouter } from './routes/students.js';
import { createFeesRouter } from './routes/fees.js';
import { createPointsRouter } from './routes/points.js';
import { createBlackMarksRouter } from './routes/blackmarks.js';
import { createTestsRouter } from './routes/tests.js';
import { createAdminsRouter } from './routes/admins.js';
import { createReportsRouter } from './routes/reports.js';
import { createSettingsRouter } from './routes/settings.js';
import { createStudentPortalRouter } from './routes/studentPortal.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export function createApp({ db, disableRateLimit = false } = {}) {
  const app = express();
  app.set('trust proxy', 1);

  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
      contentSecurityPolicy: {
        directives: {
          ...helmet.contentSecurityPolicy.getDefaultDirectives(),
          'img-src': ["'self'", 'data:', 'blob:', 'https://res.cloudinary.com'],
          'font-src': ["'self'", 'https://fonts.gstatic.com', 'data:'],
          'style-src': ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
          'upgrade-insecure-requests': null,
        },
      },
    })
  );

  const allowedOrigins = [
    config.clientUrl,
    process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : '',
    process.env.VERCEL_BRANCH_URL ? `https://${process.env.VERCEL_BRANCH_URL}` : '',
    process.env.VERCEL_PROJECT_PRODUCTION_URL
      ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
      : '',
  ].filter(Boolean);

  app.use(
    cors({
      origin:
        config.nodeEnv === 'production'
          ? (origin, cb) => {
              if (!origin || allowedOrigins.includes(origin)) {
                return cb(null, true);
              }
              return cb(null, false);
            }
          : true,
      credentials: true,
    })
  );

  app.use(express.json({ limit: '5mb' }));
  app.use(express.urlencoded({ extended: true }));

  if (!disableRateLimit) {
    app.use('/api', createApiRateLimiter());
  }

  try {
    fs.mkdirSync(config.uploadsDir, { recursive: true });
  } catch {
    // Read-only filesystems rely on Cloudinary or /tmp
  }
  app.use('/uploads', express.static(config.uploadsDir));

  const requireAuth = createAuthMiddleware(db);
  const loginLimiter = createLoginLimiter();

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'kalai-tuition-api', driver: db.driver });
  });

  app.use('/api/auth', createAuthRouter({ db, requireAuth, loginLimiter }));
  app.use('/api/dashboard', createDashboardRouter({ db, requireAuth, requireAnyAdmin, requireSuperAdmin }));
  app.use('/api/attendance', createAttendanceRouter({ db, requireAuth, requireAnyAdmin, requireSuperAdmin }));
  app.use('/api/students', createStudentsRouter({ db, requireAuth, requireAnyAdmin, requireSuperAdmin }));
  app.use('/api', createFeesRouter({ db, requireAuth, requireSuperAdmin }));
  app.use('/api/points', createPointsRouter({ db, requireAuth, requireSuperAdmin }));
  app.use('/api/blackmarks', createBlackMarksRouter({ db, requireAuth, requireSuperAdmin }));
  app.use('/api/tests', createTestsRouter({ db, requireAuth, requireSuperAdmin }));
  app.use('/api/admins', createAdminsRouter({ db, requireAuth, requireSuperAdmin }));
  app.use('/api/reports', createReportsRouter({ db, requireAuth, requireAnyAdmin, requireSuperAdmin }));
  app.use('/api/settings', createSettingsRouter({ db, requireAuth, requireSuperAdmin }));
  const studentPortalRouter = createStudentPortalRouter({ db, requireAuth, requireStudent });
  app.use('/api/me', studentPortalRouter);
  app.use('/api/student-portal', studentPortalRouter);

  app.use('/api/*', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found' });
  });

  app.use('/uploads/*', (_req, res) => {
    res.status(404).json({ error: 'Uploaded file not found' });
  });

  // Serve built React PWA in production when not hosted behind Vercel static CDN
  const clientDist = path.resolve(__dirname, '../../client/dist');
  if (!process.env.VERCEL && fs.existsSync(clientDist)) {
    app.use(express.static(clientDist));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(clientDist, 'index.html'));
    });
  }

  app.use(errorHandler);

  return app;
}
