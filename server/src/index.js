import { app } from './app.js';
import { config } from './config/env.js';

const server = app.listen(config.port, () => {
  console.log(`[SalesPilot Server] Running in ${config.nodeEnv} mode on http://localhost:${config.port}`);
});

// Graceful shutdown handling
process.on('SIGTERM', () => {
  console.log('[SalesPilot Server] SIGTERM signal received. Closing HTTP server gracefully.');
  server.close(() => {
    console.log('[SalesPilot Server] HTTP server closed.');
    process.exit(0);
  });
});
