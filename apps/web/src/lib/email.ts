import nodemailer from 'nodemailer';
import { resolveConfig, invalidateConfigCache, type SmtpConfig } from '@genvid/db';
import { getDb } from './db';

let transport: nodemailer.Transporter | undefined;
let lastCfgSig: string | undefined;

async function getTransport(): Promise<{ transport: nodemailer.Transporter; cfg: SmtpConfig }> {
  const { config } = await resolveConfig(getDb(), 'smtp');
  if (!config.host || !config.user || !config.pass || !config.fromEmail) {
    throw new Error('SMTP not configured — set SMTP_* env or enable in /owner/settings');
  }
  const sig = [config.host, config.port, config.user, config.pass, config.secure].join('|');
  if (!transport || sig !== lastCfgSig) {
    transport = nodemailer.createTransport({
      host: config.host,
      port: config.port,
      secure: config.secure,
      auth: { user: config.user, pass: config.pass },
    });
    lastCfgSig = sig;
  }
  return { transport, cfg: config };
}

export function invalidateSmtpCache(): void {
  transport = undefined;
  lastCfgSig = undefined;
  invalidateConfigCache('smtp');
}

function fromHeader(cfg: SmtpConfig): string {
  const name = cfg.fromName ?? 'Genvid Motekreatif';
  return `"${name}" <${cfg.fromEmail}>`;
}

interface EmailLayoutOpts {
  title: string;
  greeting: string;
  body: string;
  cta?: { label: string; href: string };
  footer?: string;
}

function layout(opts: EmailLayoutOpts): string {
  const cta = opts.cta
    ? `<p style="text-align:center;margin:32px 0;">
         <a href="${opts.cta.href}"
            style="display:inline-block;background:#0D47A1;color:#ffffff;
                   text-decoration:none;padding:12px 24px;border-radius:8px;
                   font-weight:600;font-size:14px;">
           ${opts.cta.label}
         </a>
       </p>
       <p style="font-size:12px;color:#666;text-align:center;">
         Atau buka link ini di browser: <br/>
         <a href="${opts.cta.href}" style="color:#0D47A1;word-break:break-all;">${opts.cta.href}</a>
       </p>`
    : '';

  return `<!doctype html>
<html lang="id">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${opts.title}</title>
</head>
<body style="margin:0;padding:0;background:#f5f5f5;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,'Plus Jakarta Sans',sans-serif;color:#0a0a0a;">
  <div style="max-width:560px;margin:40px auto;background:#ffffff;border-radius:12px;overflow:hidden;border:1px solid #e5e5e5;">
    <div style="padding:24px 32px;border-bottom:1px solid #e5e5e5;">
      <strong style="font-size:18px;letter-spacing:-0.01em;color:#0D47A1;">mote<span style="color:#888;">·</span>genvid</strong>
    </div>
    <div style="padding:32px;">
      <h1 style="margin:0 0 16px;font-size:20px;font-weight:600;">${opts.title}</h1>
      <p style="margin:0 0 12px;">Halo ${opts.greeting},</p>
      <div style="line-height:1.6;">${opts.body}</div>
      ${cta}
    </div>
    <div style="padding:16px 32px;background:#fafafa;border-top:1px solid #e5e5e5;font-size:12px;color:#666;">
      ${opts.footer ?? 'Email ini dikirim otomatis dari Genvid Motekreatif. Jangan balas email ini.'}
    </div>
  </div>
</body>
</html>`;
}

export async function sendVerificationEmail(opts: {
  to: string;
  name: string;
  url: string;
}): Promise<void> {
  try {
    const { transport, cfg } = await getTransport();
    await transport.sendMail({
      from: fromHeader(cfg),
      to: opts.to,
      subject: 'Verifikasi email — Genvid Motekreatif',
      html: layout({
        title: 'Selamat datang di Genvid',
        greeting: opts.name || 'kreator',
        body: `<p>Terima kasih sudah daftar di <strong>Genvid Motekreatif</strong>. Klik tombol di bawah untuk verifikasi email kamu.</p>
               <p>Setelah verifikasi, kamu bisa langsung mulai bikin video TikTok dari prompt.</p>`,
        cta: { label: 'Verifikasi Email', href: opts.url },
      }),
    });
  } catch (err) {
    console.error('[email] sendVerificationEmail failed:', (err as Error).message);
  }
}

export async function sendResetPasswordEmail(opts: {
  to: string;
  name: string;
  url: string;
}): Promise<void> {
  try {
    const { transport, cfg } = await getTransport();
    await transport.sendMail({
      from: fromHeader(cfg),
      to: opts.to,
      subject: 'Reset password — Genvid Motekreatif',
      html: layout({
        title: 'Reset password kamu',
        greeting: opts.name || 'kreator',
        body: `<p>Klik tombol di bawah untuk membuat password baru. Link berlaku 1 jam.</p>
               <p>Kalau kamu tidak meminta reset password, abaikan email ini.</p>`,
        cta: { label: 'Reset Password', href: opts.url },
      }),
    });
  } catch (err) {
    console.error('[email] sendResetPasswordEmail failed:', (err as Error).message);
  }
}

/**
 * Send a no-op test email — used by /owner/settings to verify SMTP credentials.
 * Throws on failure so caller can surface the error.
 */
export async function sendTestEmail(to: string): Promise<void> {
  const { transport, cfg } = await getTransport();
  await transport.sendMail({
    from: fromHeader(cfg),
    to,
    subject: '[Test] SMTP — Genvid Motekreatif',
    html: layout({
      title: 'SMTP test',
      greeting: to,
      body: '<p>SMTP terkonfigurasi dengan benar. Email berhasil dikirim dari Genvid Motekreatif.</p>',
    }),
  });
}
