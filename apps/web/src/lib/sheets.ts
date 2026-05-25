import { google } from 'googleapis';
import { env } from './env';

/**
 * Google Sheets sync — upsert user records by email.
 * Service account: modaltekun-agent (shared with Modal Tekun, Blaster, Toko Kartini).
 *
 * Sheet columns (in this order):
 *   A: email | B: name | C: phone | D: tier | E: credits_remaining
 *   F: subscription_status | G: subscription_expires_at | H: created_at | I: updated_at
 */

const SHEET_RANGE = 'A:I';

function getSheetsClient() {
  const e = env();
  if (!e.GOOGLE_SERVICE_ACCOUNT_JSON) {
    throw new Error('GOOGLE_SERVICE_ACCOUNT_JSON not configured');
  }
  if (!e.GENVID_USERS_SHEET_ID) {
    throw new Error('GENVID_USERS_SHEET_ID not configured');
  }
  const creds = JSON.parse(e.GOOGLE_SERVICE_ACCOUNT_JSON) as {
    client_email: string;
    private_key: string;
  };
  const auth = new google.auth.JWT({
    email: creds.client_email,
    key: creds.private_key,
    scopes: ['https://www.googleapis.com/auth/spreadsheets'],
  });
  return { sheets: google.sheets({ version: 'v4', auth }), spreadsheetId: e.GENVID_USERS_SHEET_ID };
}

export interface SheetUserRecord {
  email: string;
  name: string;
  phone: string | null;
  tier: string;
  creditsRemaining: number;
  subscriptionStatus: string;
  subscriptionExpiresAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

function toRow(r: SheetUserRecord): (string | number)[] {
  return [
    r.email,
    r.name,
    r.phone ?? '',
    r.tier,
    r.creditsRemaining,
    r.subscriptionStatus,
    r.subscriptionExpiresAt?.toISOString() ?? '',
    r.createdAt.toISOString(),
    r.updatedAt.toISOString(),
  ];
}

/**
 * Idempotent upsert by email. If the row exists (lookup column A), update it
 * in place; otherwise append. Best-effort: failures are logged and swallowed
 * so they never block user-facing flows.
 */
export async function upsertUserRow(record: SheetUserRecord): Promise<void> {
  try {
    const { sheets, spreadsheetId } = getSheetsClient();
    const existing = await sheets.spreadsheets.values.get({
      spreadsheetId,
      range: SHEET_RANGE,
    });
    const rows = existing.data.values ?? [];
    // Find email match (column A). Assume row 1 is header — start lookup at row 2.
    let idx = -1;
    for (let i = 1; i < rows.length; i++) {
      if (rows[i]?.[0] === record.email) {
        idx = i;
        break;
      }
    }

    const row = toRow(record);
    if (idx >= 0) {
      const targetRange = `A${idx + 1}:I${idx + 1}`;
      await sheets.spreadsheets.values.update({
        spreadsheetId,
        range: targetRange,
        valueInputOption: 'RAW',
        requestBody: { values: [row] },
      });
    } else {
      await sheets.spreadsheets.values.append({
        spreadsheetId,
        range: SHEET_RANGE,
        valueInputOption: 'RAW',
        insertDataOption: 'INSERT_ROWS',
        requestBody: { values: [row] },
      });
    }
  } catch (err) {
    console.warn('[sheets] upsert failed (non-fatal):', (err as Error).message);
  }
}
