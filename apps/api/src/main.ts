import { loadConfig } from './config.js';
import { buildContainer } from './composition.js';
import { buildServer } from './http/server.js';

const config = loadConfig();
const container = buildContainer(config);
const server = buildServer(container, config);

const timer = config.gmailSyncMinutes > 0
  ? setInterval(() => void container.app.gmail.syncAll().catch((e) => console.error('gmail sync', e)), config.gmailSyncMinutes * 60_000)
  : null;
timer?.unref();

for (const sig of ['SIGINT', 'SIGTERM'] as const) {
  process.on(sig, () => void server.close().then(() => { container.close(); process.exit(0); }));
}

server.listen({ port: config.port, host: config.host }).then(
  () => console.log(`catetin api listening on :${config.port} (market: ${config.marketProvider}, gmail: ${config.gmailProvider}, receipts: ${config.receiptProvider})`),
  (e) => { console.error(e); process.exit(1); },
);
