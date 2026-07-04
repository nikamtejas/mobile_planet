import { env } from '../config/env';

/** All SMS providers implement this. */
export interface SmsSender {
  sendOtp(mobile: string, code: string): Promise<void>;
  sendMessage(mobile: string, message: string): Promise<void>;
}

/** Dev stub: prints messages to the server log so flows work without a gateway. */
class ConsoleSmsSender implements SmsSender {
  async sendOtp(mobile: string, code: string): Promise<void> {
    console.log(`[SMS:console] OTP for ${mobile}: ${code}`);
  }
  async sendMessage(mobile: string, message: string): Promise<void> {
    console.log(`[SMS:console] to ${mobile}: ${message}`);
  }
}

/**
 * Twilio Programmable Messaging via the REST API (no SDK needed). FROM may be a
 * phone number (+E.164) or a Messaging Service SID (MG…). Used for testing.
 */
class TwilioSmsSender implements SmsSender {
  private readonly sid: string;
  private readonly token: string;
  private readonly from: string;

  constructor() {
    if (!env.TWILIO_ACCOUNT_SID || !env.TWILIO_AUTH_TOKEN || !env.TWILIO_FROM) {
      throw new Error(
        'SMS_PROVIDER=twilio requires TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN and TWILIO_FROM.',
      );
    }
    this.sid = env.TWILIO_ACCOUNT_SID;
    this.token = env.TWILIO_AUTH_TOKEN;
    this.from = env.TWILIO_FROM;
  }

  private async send(to: string, body: string): Promise<void> {
    const params = new URLSearchParams({ To: to, Body: body });
    if (this.from.startsWith('MG')) params.set('MessagingServiceSid', this.from);
    else params.set('From', this.from);

    const res = await fetch(
      `https://api.twilio.com/2010-04-01/Accounts/${this.sid}/Messages.json`,
      {
        method: 'POST',
        headers: {
          authorization: `Basic ${Buffer.from(`${this.sid}:${this.token}`).toString('base64')}`,
          'content-type': 'application/x-www-form-urlencoded',
        },
        body: params.toString(),
      },
    );
    if (!res.ok) {
      const detail = await res.text().catch(() => '');
      throw new Error(`Twilio SMS failed (${res.status}): ${detail.slice(0, 300)}`);
    }
  }

  async sendOtp(mobile: string, code: string): Promise<void> {
    const minutes = Math.max(1, Math.round(env.OTP_TTL / 60));
    await this.send(
      mobile,
      `${code} is your Mobile Planet verification code. Valid for ${minutes} minutes. Never share it with anyone.`,
    );
  }
  async sendMessage(mobile: string, message: string): Promise<void> {
    await this.send(mobile, message);
  }
}

/**
 * MSG91 (India) — production. Uses the v5 Flow API with a DLT-approved template.
 * Provide MSG91_AUTH_KEY (+ template IDs). The OTP is passed as the template
 * variable named MSG91_OTP_VAR (default "OTP") — set it to match your template.
 */
class Msg91SmsSender implements SmsSender {
  private readonly authKey: string;

  constructor() {
    if (!env.MSG91_AUTH_KEY) {
      throw new Error('SMS_PROVIDER=msg91 requires MSG91_AUTH_KEY (and template IDs).');
    }
    this.authKey = env.MSG91_AUTH_KEY;
  }

  /** MSG91 wants country-code + number without the leading '+', e.g. 91XXXXXXXXXX. */
  private normalize(mobile: string): string {
    return mobile.replace(/^\+/, '');
  }

  private async flow(
    templateId: string,
    mobile: string,
    vars: Record<string, string>,
  ): Promise<void> {
    const res = await fetch('https://control.msg91.com/api/v5/flow/', {
      method: 'POST',
      headers: {
        authkey: this.authKey,
        'content-type': 'application/json',
        accept: 'application/json',
      },
      body: JSON.stringify({
        template_id: templateId,
        ...(env.MSG91_SENDER_ID ? { sender: env.MSG91_SENDER_ID } : {}),
        recipients: [{ mobiles: this.normalize(mobile), ...vars }],
      }),
    });
    if (!res.ok) {
      const detail = await res.text().catch(() => '');
      throw new Error(`MSG91 SMS failed (${res.status}): ${detail.slice(0, 300)}`);
    }
  }

  async sendOtp(mobile: string, code: string): Promise<void> {
    if (!env.MSG91_OTP_TEMPLATE_ID) throw new Error('MSG91_OTP_TEMPLATE_ID is not set.');
    await this.flow(env.MSG91_OTP_TEMPLATE_ID, mobile, { [env.MSG91_OTP_VAR]: code });
  }
  async sendMessage(mobile: string, message: string): Promise<void> {
    if (!env.MSG91_FLOW_TEMPLATE_ID) throw new Error('MSG91_FLOW_TEMPLATE_ID is not set.');
    await this.flow(env.MSG91_FLOW_TEMPLATE_ID, mobile, { MESSAGE: message });
  }
}

/** Always-available console sender (used for demo accounts outside production). */
export const consoleSmsSender: SmsSender = new ConsoleSmsSender();

let cached: SmsSender | undefined;

/** Returns the SMS sender selected by SMS_PROVIDER (memoized). */
export function getSmsSender(): SmsSender {
  if (cached) return cached;
  switch (env.SMS_PROVIDER) {
    case 'twilio':
      cached = new TwilioSmsSender();
      break;
    case 'msg91':
      cached = new Msg91SmsSender();
      break;
    case 'console':
    default:
      cached = new ConsoleSmsSender();
  }
  return cached;
}
