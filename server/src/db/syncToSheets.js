import { createDatabase } from './index.js';
import { ensureSeeded } from './seed.js';

async function main() {
  const localDb = createDatabase({ driver: 'local' });
  await ensureSeeded(localDb);

  const remoteDb = createDatabase({ driver: 'auto' });
  console.log('Testing Apps Script connection...');
  const ping = await remoteDb.testAppsScriptConnection();

  if (!ping.ok) {
    console.error('❌ Cannot sync yet:', ping.error);
    console.error(
      'Next step: Paste server/google-apps-script/Code.gs into Extensions -> Apps Script on your spreadsheet, deploy a New version, and run `npm run sync:sheets` again.'
    );
    process.exit(1);
  }

  console.log(
    `Connected to "${ping.spreadsheetName || ping.spreadsheetId}". Pushing local DB to all 12 tabs...`
  );
  const result = await remoteDb.syncLocalToAppsScript();
  console.log('✅ Google Sheets sync complete:', JSON.stringify(result.counts));
}

main().catch((err) => {
  console.error('Sync failed:', err);
  process.exit(1);
});
