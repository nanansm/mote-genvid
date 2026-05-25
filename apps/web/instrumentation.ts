/**
 * Next.js instrumentation — runs once on server boot (Node runtime only).
 * Wires up §11 reliability fixes: global error handlers + KeepAlive ping.
 */
export async function register() {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return;

  const { installGlobalErrorHandlers } = await import('./src/lib/process-handlers');
  installGlobalErrorHandlers('web');

  // Delay heavy warmup ~10s after server ready (PRD §11.6).
  setTimeout(async () => {
    const { startKeepAlive } = await import('./src/lib/keepalive');
    startKeepAlive();
  }, 10_000);
}
