import express from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { config } from '../config.js';
import {
  bumpTokenVersion,
  findStudentAccount,
  getSubjectVersions,
  signAccessToken,
  signRefreshToken,
} from '../middleware/auth.js';

export function createAuthRouter({ db, requireAuth, loginLimiter }) {
  const router = express.Router();

  router.post('/login', async (req, res, next) => {
    try {
      const identifier = String(req.body?.username || '').trim().toLowerCase();
      const password = String(req.body?.password || '');

      if (!identifier || !password) {
        return res
          .status(400)
          .json({ error: 'Username / Student ID and password are required' });
      }

      const lockState = loginLimiter.getLockState(identifier);
      if (lockState.locked) {
        const mins = Math.ceil(lockState.remainingMs / 60000);
        return res.status(429).json({
          error: `Account temporarily locked due to 5 failed attempts. Try again in ${mins} minute(s).`,
          retryAfterSeconds: Math.ceil(lockState.remainingMs / 1000),
        });
      }

      const store = await db.read();

      // 1. Check Admin Users first
      const adminUser = store.Users.find((u) => u.username.toLowerCase() === identifier);
      let account = null;

      if (adminUser) {
        if (adminUser.active) {
          account = {
            id: adminUser.id,
            username: adminUser.username,
            name: adminUser.name,
            role: adminUser.role,
            phone: adminUser.phone || '',
            passwordHash: adminUser.passwordHash,
          };
        }
      } else {
        // 2. Otherwise check Student ID (KAL-S-XXXX / KAL-N-XXXX)
        account = findStudentAccount(store, identifier);
      }

      if (!account || !account.passwordHash) {
        const fail = loginLimiter.recordFailure(identifier);
        if (fail.locked) {
          return res.status(429).json({
            error: 'Account temporarily locked for 10 minutes after 5 failed attempts.',
            retryAfterSeconds: Math.ceil(fail.remainingMs / 1000),
          });
        }
        return res.status(401).json({
          error: 'Invalid credentials',
          attemptsLeft: fail.attemptsLeft,
        });
      }

      const matches = await bcrypt.compare(password, account.passwordHash);
      if (!matches) {
        const fail = loginLimiter.recordFailure(identifier);
        if (fail.locked) {
          return res.status(429).json({
            error: 'Account temporarily locked for 10 minutes after 5 failed attempts.',
            retryAfterSeconds: Math.ceil(fail.remainingMs / 1000),
          });
        }
        return res.status(401).json({
          error: 'Invalid credentials',
          attemptsLeft: fail.attemptsLeft,
        });
      }

      loginLimiter.reset(identifier);

      const accessToken = signAccessToken(account);
      const refreshToken = signRefreshToken(account);

      const { passwordHash: _ph, ...safeUser } = account;

      return res.json({
        accessToken,
        refreshToken,
        user: safeUser,
        settings: {
          autoLogoutMinutes: store.Settings.autoLogoutMinutes || 30,
          academicYear: store.Settings.academicYear || '2026-2027',
        },
      });
    } catch (err) {
      next(err);
    }
  });

  router.post('/refresh', async (req, res, next) => {
    try {
      const token = String(req.body?.refreshToken || '');
      if (!token) {
        return res.status(401).json({ error: 'Refresh token required' });
      }

      const payload = jwt.verify(token, config.jwtRefreshSecret);
      if (payload.type !== 'refresh') {
        return res.status(401).json({ error: 'Invalid refresh token' });
      }
      const { tv, rv } = getSubjectVersions(payload.sub);
      if ((payload.tv ?? 0) !== tv || (payload.rv ?? 0) !== rv) {
        return res.status(401).json({ error: 'Refresh token revoked' });
      }

      const store = await db.read();
      let account = null;

      if (payload.role === 'student') {
        const stu = findStudentAccount(store, payload.sub);
        if (stu) {
          const { passwordHash: _ph, ...safeStu } = stu;
          account = safeStu;
        }
      } else {
        const user = store.Users.find((u) => u.id === payload.sub);
        if (user && user.active) {
          account = {
            id: user.id,
            username: user.username,
            name: user.name,
            role: user.role,
            phone: user.phone,
          };
        }
      }

      if (!account) {
        return res.status(401).json({ error: 'Account inactive or not found' });
      }

      return res.json({
        accessToken: signAccessToken(account),
        refreshToken: signRefreshToken(account),
        user: account,
      });
    } catch {
      return res.status(401).json({ error: 'Invalid or expired refresh token' });
    }
  });

  router.get('/me', requireAuth, async (req, res, next) => {
    try {
      const store = await db.read();
      return res.json({
        user: req.user,
        settings: {
          autoLogoutMinutes: store.Settings.autoLogoutMinutes || 30,
          academicYear: store.Settings.academicYear || '2026-2027',
          allowNormalAdminPastAttendance: Boolean(store.Settings.allowNormalAdminPastAttendance),
        },
      });
    } catch (err) {
      next(err);
    }
  });

  router.post('/logout', requireAuth, (req, res) => {
    bumpTokenVersion(req.user.id);
    res.json({ ok: true });
  });

  return router;
}
