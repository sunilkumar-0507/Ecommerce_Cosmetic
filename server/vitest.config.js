import { defineConfig, loadEnv } from 'vite';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['tests/**/*.test.js'],
    // The DB integration suite shares one database; run files sequentially.
    fileParallelism: false,
    // Load server/.env (all keys) so the optional DB suite can connect.
    env: { ...loadEnv('test', process.cwd(), ''), NODE_ENV: 'test' },
  },
});
