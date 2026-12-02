import express from 'express';
import {
  config,
  isAppsScriptConfigured,
  isCloudinaryConfigured,
  isCloudinarySignedConfigured,
  isCloudinaryUnsignedConfigured,
  isSheetsConfigured,
} from '../config.js';
import { todayDateStr } from '../utils/validation.js';

export function createSettingsRouter({ db, requireAuth, requireSuperAdmin }) {
  const router = express.Router();
  router.use(requireAuth, requireSuperAdmin);

  function buildSystemInfo() {
    const integration = db.getIntegrationStatus
      ? db.getIntegrationStatus()
      : {
          activeDriver: db.driver,
          spreadsheetId: config.googleSheets.spreadsheetId,
          spreadsheetUrl: '',
          appsScript: { configured: isAppsScriptConfigured(), connected: false },
        };

    return {
      storageDriver: db.driver,
      sheetsConfigured: isSheetsConfigured() || isAppsScriptConfigured(),
      appsScriptConfigured: isAppsScriptConfigured(),
      cloudinaryConfigured: isCloudinaryConfigured(),
      cloudinaryMode: isCloudinarySignedConfigured()
        ? 'signed'
        : isCloudinaryUnsignedConfigured()
          ? 'unsigned'
          : 'local',
      cloudinaryCloudName: config.cloudinary.cloudName || '',
      cloudinaryUploadPreset: config.cloudinary.uploadPreset || '',
      integration,
    };
  }

  router.get('/', async (_req, res, next) => {
    try {
      const store = await db.read();
      return res.json({
        settings: store.Settings,
        system: buildSystemInfo(),
        auditLog: store.AuditLog.slice(0, 80),
      });
    } catch (err) {
      next(err);
    }
  });

  router.post('/sheets/test', async (_req, res, next) => {
    try {
      const result = db.testAppsScriptConnection
        ? await db.testAppsScriptConnection()
        : { ok: false, error: 'Apps Script helper not available' };
      return res.json({ ...result, system: buildSystemInfo() });
    } catch (err) {
      next(err);
    }
  });

  router.post('/sheets/sync', async (_req, res, next) => {
    try {
      if (!db.syncLocalToAppsScript) {
        return res.status(400).json({ error: 'Sheets sync is not available for this DB instance' });
      }
      const result = await db.syncLocalToAppsScript();
      return res.json({ ...result, system: buildSystemInfo() });
    } catch (err) {
      return res.status(400).json({ error: err.message, system: buildSystemInfo() });
    }
  });

  router.put('/', async (req, res, next) => {
    try {
      const body = req.body || {};
      const updated = await db.transact((draft) => {
        if (body.blackMarkWarnAt !== undefined) {
          draft.Settings.blackMarkWarnAt = Math.max(1, Number(body.blackMarkWarnAt) || 3);
        }
        if (body.blackMarkAlertAt !== undefined) {
          draft.Settings.blackMarkAlertAt = Math.max(1, Number(body.blackMarkAlertAt) || 5);
        }
        if (body.blackMarkSuspendAbove !== undefined) {
          draft.Settings.blackMarkSuspendAbove = Math.max(
            1,
            Number(body.blackMarkSuspendAbove) || 5
          );
        }
        if (body.allowNormalAdminPastAttendance !== undefined) {
          draft.Settings.allowNormalAdminPastAttendance = Boolean(
            body.allowNormalAdminPastAttendance
          );
        }
        if (body.showBlackMarksToStudents !== undefined) {
          draft.Settings.showBlackMarksToStudents = Boolean(body.showBlackMarksToStudents);
        }
        if (
          body.normalFeeCountingMode !== undefined &&
          ['calendar', 'every30days'].includes(body.normalFeeCountingMode)
        ) {
          draft.Settings.normalFeeCountingMode = body.normalFeeCountingMode;
        }
        if (body.centerContactPhone !== undefined) {
          draft.Settings.centerContactPhone = String(body.centerContactPhone).trim();
        }
        if (body.academicYear !== undefined && String(body.academicYear).trim()) {
          draft.Settings.academicYear = String(body.academicYear).trim();
        }
        if (body.autoLogoutMinutes !== undefined) {
          draft.Settings.autoLogoutMinutes = Math.max(
            5,
            Math.min(240, Number(body.autoLogoutMinutes) || 30)
          );
        }

        db.appendAudit(draft, {
          user: req.user.username,
          action: 'SETTINGS_UPDATED',
          target: 'Settings',
          details: `Warn=${draft.Settings.blackMarkWarnAt}, SuspendAbove=${draft.Settings.blackMarkSuspendAbove}, PastAttendance=${draft.Settings.allowNormalAdminPastAttendance}`,
        });

        return draft.Settings;
      });

      return res.json({ ok: true, settings: updated });
    } catch (err) {
      next(err);
    }
  });

  router.get('/backup', async (req, res, next) => {
    try {
      const store = await db.read();
      const safeStore = {
        ...store,
        Users: store.Users.map(({ passwordHash: _ph, ...u }) => u),
        Students_Spoken: store.Students_Spoken.map(({ passwordHash: _ph, ...s }) => s),
        Students_Normal: store.Students_Normal.map(({ passwordHash: _ph, ...s }) => s),
      };
      const filename = `kalai-backup-${todayDateStr()}.json`;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
      return res.send(JSON.stringify(safeStore, null, 2));
    } catch (err) {
      next(err);
    }
  });

  return router;
}
