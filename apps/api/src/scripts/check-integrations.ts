import 'dotenv/config';
import { uploadImage } from '../services/cloudinary';
import { getEmailSender } from '../services/email';
import { env } from '../config/env';

/** One-off: verify Cloudinary + email credentials actually work.
 * Run: `tsx src/scripts/check-integrations.ts`. */
const PNG_1x1 = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+M8AAAMBAQAY3Y2wAAAAAElFTkSuQmCC',
  'base64',
);

async function main(): Promise<void> {
  try {
    const r = await uploadImage(PNG_1x1, 'mobile-planet/_healthcheck');
    console.log('✓ Cloudinary upload OK ->', r.url);
  } catch (e) {
    console.error('✗ Cloudinary FAILED:', e instanceof Error ? e.message : e);
  }

  try {
    const to = env.EMAIL_USER ?? 'test@example.com';
    await getEmailSender().sendOtp(to, '123456');
    console.log(`✓ Email (${env.EMAIL_PROVIDER}) sent a test code to ${to} — check that inbox`);
  } catch (e) {
    console.error('✗ Email FAILED:', e instanceof Error ? e.message : e);
  }

  // Twilio: verify the credentials by fetching the account (does NOT send an SMS).
  if (env.TWILIO_ACCOUNT_SID && env.TWILIO_AUTH_TOKEN) {
    try {
      const res = await fetch(
        `https://api.twilio.com/2010-04-01/Accounts/${env.TWILIO_ACCOUNT_SID}.json`,
        {
          headers: {
            authorization: `Basic ${Buffer.from(`${env.TWILIO_ACCOUNT_SID}:${env.TWILIO_AUTH_TOKEN}`).toString('base64')}`,
          },
        },
      );
      const body = (await res.json()) as { status?: string; friendly_name?: string };
      if (res.ok) {
        console.log(
          `✓ Twilio credentials OK — account "${body.friendly_name ?? ''}" status=${body.status} (SMS_PROVIDER=${env.SMS_PROVIDER}, from=${env.TWILIO_FROM})`,
        );
      } else {
        console.error(`✗ Twilio auth FAILED (${res.status}):`, JSON.stringify(body).slice(0, 200));
      }
    } catch (e) {
      console.error('✗ Twilio check FAILED:', e instanceof Error ? e.message : e);
    }
  }

  process.exit(0);
}

void main();
