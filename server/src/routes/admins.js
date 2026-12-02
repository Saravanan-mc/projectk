import express from 'express';
import bcrypt from 'bcryptjs';
import { isValidPhone, normalizePhone } from '../utils/validation.js';
import { bumpTokenVersion } from '../middleware/auth.js';

function hasUsernameConflict(draft, candidateUsername, excludeUserId = '') {
  const lower = candidateUsername.toLowerCase();
  if (draft.Users.some((u) => u.id !== excludeUserId && u.username.toLowerCase() === lower)) {
    return true;
  }
  return (
    draft.Students_Spoken.some((s) => s.studentId.toLowerCase() === lower) ||
    draft.Students_Normal.some((s) => s.studentId.toLowerCase() === lower)
  );
}

export function createAdminsRouter({ db, requireAuth, requireSuperAdmin }) {
  const router = express.Router();
  router.use(requireAuth, requireSuperAdmin);

  router.get('/', async (_req, res, next) => {
    try {
      const store = await db.read();
      const admins = store.Users.map(({ passwordHash: _ph, ...safe }) => safe).sort((a, b) =>
        a.role === b.role ? a.name.localeCompare(b.name) : a.role === 'super_admin' ? -1 : 1
      );
      const activityLog = store.AuditLog.filter((a) =>
        ['ATTENDANCE_SAVED', 'STUDENT_CREATED', 'ADMIN_CREATED', 'ADMIN_UPDATED', 'ADMIN_PASSWORD_RESET', 'ADMIN_DELETED'].includes(a.action)
      ).slice(0, 60);

      return res.json({ admins, activityLog });
    } catch (err) {
      next(err);
    }
  });

  router.post('/', async (req, res, next) => {
    try {
      const name = String(req.body?.name || '').trim();
      const username = String(req.body?.username || '').trim().toLowerCase();
      const password = String(req.body?.password || '');
      const phoneRaw = String(req.body?.phone || '').trim();
      const role = req.body?.role === 'super_admin' ? 'super_admin' : 'normal_admin';

      if (!name || !username || password.length < 4) {
        return res
          .status(400)
          .json({ error: 'Name, username, and password (min 4 chars) are required' });
      }
      if (!/^[a-z0-9._-]{3,32}$/.test(username)) {
        return res
          .status(400)
          .json({ error: 'Username must be 3-32 lowercase letters, numbers, dots, _ or -' });
      }
      if (phoneRaw && !isValidPhone(phoneRaw)) {
        return res.status(400).json({ error: 'Phone number must be 10 digits' });
      }

      const passwordHash = await bcrypt.hash(password, 10);

      const created = await db.transact((draft) => {
        if (hasUsernameConflict(draft, username)) {
          const err = new Error(`Username "${username}" already exists or matches a Student ID`);
          err.status = 409;
          throw err;
        }
        const nowIso = new Date().toISOString();
        const user = {
          id: `USR-${Date.now()}-${Math.random().toString(16).slice(2, 6)}`,
          username,
          name,
          phone: normalizePhone(phoneRaw),
          role,
          passwordHash,
          active: true,
          createdAt: nowIso,
          updatedAt: nowIso,
        };
        draft.Users.push(user);
        db.appendAudit(draft, {
          user: req.user.username,
          action: 'ADMIN_CREATED',
          target: username,
          details: `${name} (${role})`,
        });
        const { passwordHash: _ph, ...safe } = user;
        return safe;
      });

      return res.status(201).json({ ok: true, admin: created });
    } catch (err) {
      if (err.status) return res.status(err.status).json({ error: err.message });
      next(err);
    }
  });

  router.patch('/:id', async (req, res, next) => {
    try {
      const targetId = String(req.params.id || '').trim();
      const { active, name, phone, username, role, newPassword } = req.body || {};

      let nextHash = null;
      if (newPassword !== undefined && newPassword !== '') {
        if (String(newPassword).length < 4) {
          return res.status(400).json({ error: 'New password must be at least 4 characters' });
        }
        nextHash = await bcrypt.hash(String(newPassword), 10);
      }

      if (phone !== undefined && phone !== '' && !isValidPhone(phone)) {
        return res.status(400).json({ error: 'Phone number must be 10 digits' });
      }

      const nextUsername =
        username !== undefined ? String(username).trim().toLowerCase() : undefined;
      if (nextUsername !== undefined && !/^[a-z0-9._-]{3,32}$/.test(nextUsername)) {
        return res
          .status(400)
          .json({ error: 'Username must be 3-32 lowercase letters, numbers, dots, _ or -' });
      }

      const updated = await db.transact((draft) => {
        const user = draft.Users.find((u) => u.id === targetId);
        if (!user) {
          const err = new Error('Admin user not found');
          err.status = 404;
          throw err;
        }
        if (user.id === req.user.id && active === false) {
          const err = new Error('You cannot disable your own active Super Admin account');
          err.status = 400;
          throw err;
        }
        if (user.id === req.user.id && role && role !== 'super_admin') {
          const err = new Error('You cannot demote your own active Super Admin account');
          err.status = 400;
          throw err;
        }
        if (nextUsername && nextUsername !== user.username.toLowerCase()) {
          if (hasUsernameConflict(draft, nextUsername, targetId)) {
            const err = new Error(`Username "${nextUsername}" already exists or matches a Student ID`);
            err.status = 409;
            throw err;
          }
          user.username = nextUsername;
        }

        if (typeof active === 'boolean') user.active = active;
        if (name !== undefined && String(name).trim()) user.name = String(name).trim();
        if (phone !== undefined) user.phone = normalizePhone(phone);
        if (role && ['super_admin', 'normal_admin'].includes(role)) {
          user.role = role;
        }
        if (nextHash) user.passwordHash = nextHash;
        user.updatedAt = new Date().toISOString();

        if (nextHash || active === false) {
          bumpTokenVersion(targetId);
        }

        db.appendAudit(draft, {
          user: req.user.username,
          action: nextHash ? 'ADMIN_PASSWORD_RESET' : 'ADMIN_UPDATED',
          target: user.username,
          details: nextHash
            ? 'Password reset by Super Admin'
            : `active=${user.active}, role=${user.role}, name=${user.name}`,
        });

        const { passwordHash: _ph, ...safe } = user;
        return safe;
      });

      return res.json({ ok: true, admin: updated });
    } catch (err) {
      if (err.status) return res.status(err.status).json({ error: err.message });
      next(err);
    }
  });

  router.delete('/:id', async (req, res, next) => {
    try {
      const targetId = String(req.params.id || '').trim();
      await db.transact((draft) => {
        const idx = draft.Users.findIndex((u) => u.id === targetId);
        if (idx === -1) {
          const err = new Error('Admin user not found');
          err.status = 404;
          throw err;
        }
        const user = draft.Users[idx];
        if (user.id === req.user.id) {
          const err = new Error('You cannot delete your own active account');
          err.status = 400;
          throw err;
        }
        const remainingSuperAdmins = draft.Users.filter(
          (u) => u.id !== targetId && u.role === 'super_admin' && u.active
        ).length;
        if (user.role === 'super_admin' && remainingSuperAdmins === 0) {
          const err = new Error('At least one active Super Admin must remain');
          err.status = 400;
          throw err;
        }
        draft.Users.splice(idx, 1);
        bumpTokenVersion(targetId);
        db.appendAudit(draft, {
          user: req.user.username,
          action: 'ADMIN_DELETED',
          target: user.username,
          details: `${user.name} (${user.role}) removed`,
        });
      });

      return res.json({ ok: true });
    } catch (err) {
      if (err.status) return res.status(err.status).json({ error: err.message });
      next(err);
    }
  });

  return router;
}
