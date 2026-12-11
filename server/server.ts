import { createApp, analytics, files, lakebase, server } from '@databricks/appkit';
import express from 'express';
import { bootstrapDatabase, type BootstrapResult } from './db/bootstrap';
import { registerRoutes } from './routes';

// The Apps platform may inject a volume resource as `catalog.schema.volume`;
// AppKit's files plugin and our SQL expect `/Volumes/catalog/schema/volume`.
const vol = process.env.DATABRICKS_VOLUME_FILES;
if (vol && !vol.startsWith('/Volumes/') && vol.split('.').length === 3) {
  process.env.DATABRICKS_VOLUME_FILES = `/Volumes/${vol.split('.').join('/')}`;
}

let bootstrap: BootstrapResult = { ok: false, error: 'Database setup has not finished yet.' };

createApp({
  plugins: [analytics(), files(), lakebase(), server()],
  async onPluginsReady(appkit) {
    const pool = appkit.lakebase.pool;

    appkit.server.extend((app) => {
      app.use('/api', express.json({ limit: '256kb' }));
      registerRoutes(app, pool, () => bootstrap, (path) => appkit.files('files').download(path));
    });

    // Bootstrap in the background so the UI can come up and explain any
    // permission problem (Lab 1 expects the first start to fail until the
    // app's service principal is granted a Lakebase role).
    const run = async () => {
      bootstrap = await bootstrapDatabase(pool);
    };
    await run();
    if (!bootstrap.ok) {
      const retry = setInterval(() => {
        void run().then(() => {
          if (bootstrap.ok) clearInterval(retry);
        });
      }, 30_000);
      retry.unref();
    }
  },
}).catch(console.error);
