import jwt from 'jsonwebtoken';
import { config } from '../config.js';

const subjectTokenState = new Map();

export function getSubjectVersions(subjectId) {
  const key = String(subjectId || '').toLowerCase();
  return subjectTokenState.get(key) || { tv: 0, rv: 0 };
}

export function bumpTokenVersion(subjectId) {
  const key = String(subjectId || '').toLowerCase();
  if (!key) return;
  const prev = getSubjectVersions(key);
  subjectTokenState.set(key, { tv: prev.tv + 1, rv: prev.rv + 1 });
}

export function bumpRefreshVersion(subjectId) {
  const key = String(subjectId || '').toLowerCase();
  if (!key) return;
  const prev = getSubjectVersions(key);
  subjectTokenState.set(key, { tv: prev.tv, rv: prev.rv + 1 });
}

export function signAccessToken(user) {
  const { tv } = getSubjectVersions(user.id);
  return jwt.sign(
    {
      sub: user.id,
      username: user.username,
      role: user.role,
      name: user.name,
      tv,
      type: 'access',
    },
    config.jwtSecret,
    { expiresIn: config.jwtAccessExpires }
  );
}

export function signRefreshToken(user) {
  const { tv, rv } = getSubjectVersions(user.id);
  return jwt.sign(
    {
      sub: user.id,
      username: user.username,
      role: user.role,
      tv,
      rv,
      type: 'refresh',
    },
    config.jwtRefreshSecret,
    { expiresIn: config.jwtRefreshExpires }
  );
}

export function findStudentAccount(store, studentId) {
  const target = String(studentId || '').trim().toLowerCase();
  if (!target) return null;
  const spoken = store.Students_Spoken.find(
    (s) => s.studentId.toLowerCase() === target && s.status !== 'Removed'
  );
  if (spoken) {
    return {
      id: spoken.studentId,
      username: spoken.studentId,
      name: spoken.fullName,
      role: 'student',
      phone: spoken.phone || '',
      batch: spoken.batch,
      isSpoken: true,
      status: spoken.status,
      passwordHash: spoken.passwordHash || '',
    };
  }
  const normal = store.Students_Normal.find(
    (s) => s.studentId.toLowerCase() === target && s.status !== 'Removed'
  );
  if (normal) {
    return {
      id: normal.studentId,
      username: normal.studentId,
      name: normal.fullName,
      role: 'student',
      phone: normal.phone || '',
      batch: 'Normal Tuition',
      isSpoken: false,
      status: normal.status,
      passwordHash: normal.passwordHash || '',
    };
  }
  return null;
}

export function createAuthMiddleware(db) {
  return async function requireAuth(req, res, next) {
    try {
      const header = req.headers.authorization || '';
      const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
      if (!token) {
        return res.status(401).json({ error: 'Authentication required' });
      }

      const payload = jwt.verify(token, config.jwtSecret);
      if (payload.type !== 'access') {
        return res.status(401).json({ error: 'Invalid token type' });
      }
      const { tv } = getSubjectVersions(payload.sub);
      if ((payload.tv ?? 0) !== tv) {
        return res.status(401).json({ error: 'Session expired or revoked' });
      }

      const store = await db.read();

      if (payload.role === 'student') {
        const student = findStudentAccount(store, payload.sub);
        if (!student) {
          return res.status(401).json({ error: 'Student account inactive or not found' });
        }
        req.user = {
          id: student.id,
          username: student.username,
          name: student.name,
          role: 'student',
          phone: student.phone,
          batch: student.batch,
          isSpoken: student.isSpoken,
          status: student.status,
        };
        return next();
      }

      const user = store.Users.find((u) => u.id === payload.sub);
      if (!user || !user.active) {
        return res.status(401).json({ error: 'Account inactive or not found' });
      }

      req.user = {
        id: user.id,
        username: user.username,
        name: user.name,
        role: user.role,
        phone: user.phone,
      };
      next();
    } catch (err) {
      return res.status(401).json({ error: 'Session expired or invalid token' });
    }
  };
}
