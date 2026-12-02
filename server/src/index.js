import { config } from './config.js';
import { db } from './db/index.js';
import { ensureSeeded } from './db/seed.js';
import { createApp } from './app.js';

async function start() {
  await db.init();
  const status = db.getIntegrationStatus();
  if (status.appsScript.configured && !status.appsScript.connected) {
    console.warn(
      `[Kalai API] Apps Script bridge not active yet (${status.appsScript.error}). Using local JSON DB until Code.gs is deployed.`
    );
  }
  await ensureSeeded(db);
  const app = createApp({ db });
  app.listen(config.port, () => {
    console.log(
      `[Kalai API] Running on http://localhost:${config.port} (storage: ${db.driver})`
    );
  });
}

start().catch((err) => {
  console.error('Failed to start Kalai API:', err);
  process.exit(1);
});
