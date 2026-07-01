import { env } from '../config/env';

/** Swap-in point for Resend / SES later — all senders implement this. */
export interface EmailSender {
  sendOtp(email: string, code: string): Promise<void>;
  sendMessage(email: string, subject: string, body: string): Promise<void>;
}

/** Dev stub: prints messages to the server log so flows work without a gateway. */
class ConsoleEmailSender implements EmailSender {
  async sendOtp(email: string, code: string): Promise<void> {
    console.log(`[EMAIL:console] verification code for ${email}: ${code}`);
  }
  async sendMessage(email: string, subject: string, body: string): Promise<void> {
    console.log(`[EMAIL:console] to ${email} — ${subject}: ${body}`);
  }
}

/** Placeholder for real providers until credentials/integration are added. */
class UnimplementedEmailSender implements EmailSender {
  constructor(private readonly provider: string) {}
  async sendOtp(): Promise<void> {
    throw new Error(
      `Email provider "${this.provider}" is not implemented yet. Use EMAIL_PROVIDER=console in dev.`,
    );
  }
  async sendMessage(): Promise<void> {
    throw new Error(`Email provider "${this.provider}" is not implemented yet.`);
  }
}

let cached: EmailSender | undefined;

/** Returns the email sender selected by EMAIL_PROVIDER (memoized). */
export function getEmailSender(): EmailSender {
  if (cached) return cached;
  switch (env.EMAIL_PROVIDER) {
    case 'resend':
      cached = new UnimplementedEmailSender(env.EMAIL_PROVIDER);
      break;
    case 'console':
    default:
      cached = new ConsoleEmailSender();
  }
  return cached;
}
