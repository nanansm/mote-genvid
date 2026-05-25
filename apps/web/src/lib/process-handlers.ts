/**
 * Global error handlers — PRD §11.3.
 * Logs uncaught exceptions and unhandled rejections without crashing the process.
 * Idempotent: safe to call multiple times.
 */
let installed = false;

export function installGlobalErrorHandlers(scope: 'web' | 'worker'): void {
  if (installed) return;
  installed = true;

  process.on('uncaughtException', (err) => {
    console.error(`[${scope}] uncaughtException:`, err);
  });

  process.on('unhandledRejection', (reason) => {
    console.error(`[${scope}] unhandledRejection:`, reason);
  });

  process.on('SIGTERM', () => {
    console.log(`[${scope}] SIGTERM received, shutting down gracefully…`);
  });
}
