import { createApp } from './app.js';
import { config } from './config.js';
import { query } from './db/pool.js';

const app = createApp();
app.listen(config.port, () => {
  console.log(`Qirevane API listening on http://localhost:${config.port}`);
  if (config.devPayments) console.log('Development payment mode is ON — payments are simulated, nobody is charged.');
});

// Remove expired sessions every hour.
setInterval(() => {
  query('DELETE FROM sessions WHERE expires_at < UTC_TIMESTAMP()').catch((e) => console.error('Session cleanup failed:', e.message));
}, 3600_000).unref();
