import { db } from '../server/src/db/index.js';
import { ensureSeeded } from '../server/src/db/seed.js';
import { createApp } from '../server/src/app.js';

let appPromise = null;

async function getApp() {
  if (!appPromise) {
    appPromise = (async () => {
      await db.init();
      const status = db.getIntegrationStatus();
      if (
        status.configuredDriver !== 'local' &&
        status.appsScript.configured &&
        !status.appsScript.connected
      ) {
        console.warn(
          `[Kalai API] Apps Script bridge not active yet (${status.appsScript.error}). Using local JSON DB fallback.`
        );
      }
      await ensureSeeded(db);
      return createApp({ db });
    })().catch((err) => {
      appPromise = null;
      throw err;
    });
  }
  return appPromise;
}

export default async function handler(req, res) {
  const app = await getApp();
  return app(req, res);
}
