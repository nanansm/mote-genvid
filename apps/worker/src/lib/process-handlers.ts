let installed = false;

export function installGlobalErrorHandlers(scope = 'worker'): void {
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
