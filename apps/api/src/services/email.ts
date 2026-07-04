import nodemailer, { type Transporter } from 'nodemailer';
import { env } from '../config/env';
import { otpEmailHtml } from './email-templates';

/** PDF (or other file) attached to a transactional email. */
export interface EmailAttachment {
  filename: string;
  path: string;
}

export interface EmailOptions {
  /** Branded HTML body; the plain-text `body` stays as the fallback. */
  html?: string;
  attachments?: EmailAttachment[];
}

/** Swap-in point for Resend / SES later — all senders implement this. */
export interface EmailSender {
  sendOtp(email: string, code: string): Promise<void>;
  sendMessage(email: string, subject: string, body: string, opts?: EmailOptions): Promise<void>;
}

/** Dev stub: prints messages to the server log so flows work without a gateway. */
class ConsoleEmailSender implements EmailSender {
  async sendOtp(email: string, code: string): Promise<void> {
    console.log(`[EMAIL:console] verification code for ${email}: ${code}`);
  }
  async sendMessage(email: string, subject: string, body: string, opts?: EmailOptions): Promise<void> {
    const extras = [
      opts?.html ? 'html body' : null,
      ...(opts?.attachments?.map((a) => `attachment: ${a.filename}`) ?? []),
    ].filter(Boolean);
    console.log(
      `[EMAIL:console] to ${email} — ${subject}: ${body}${extras.length ? ` [${extras.join(', ')}]` : ''}`,
    );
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

/** Real SMTP sender (Gmail app password, SES SMTP, etc.). */
class SmtpEmailSender implements EmailSender {
  private readonly transporter: Transporter;

  constructor() {
    if (!env.EMAIL_USER || !env.EMAIL_PASS) {
      throw new Error('EMAIL_PROVIDER=smtp requires EMAIL_USER and EMAIL_PASS to be set.');
    }
    this.transporter = nodemailer.createTransport({
      host: env.EMAIL_HOST,
      port: env.EMAIL_PORT,
      secure: env.EMAIL_PORT === 465, // 465 = implicit TLS, 587 = STARTTLS
      auth: { user: env.EMAIL_USER, pass: env.EMAIL_PASS },
    });
  }

  async sendOtp(email: string, code: string): Promise<void> {
    const minutes = Math.max(1, Math.round(env.OTP_TTL / 60));
    await this.transporter.sendMail({
      from: env.EMAIL_FROM,
      to: email,
      subject: `${code} is your Mobile Planet verification code`,
      text: `${code} is your Mobile Planet verification code — valid for ${minutes} minutes. Never share it with anyone. If you didn't request this, ignore this email.`,
      html: otpEmailHtml(code, minutes),
    });
  }

  async sendMessage(email: string, subject: string, body: string, opts?: EmailOptions): Promise<void> {
    await this.transporter.sendMail({
      from: env.EMAIL_FROM,
      to: email,
      subject,
      text: body,
      ...(opts?.html ? { html: opts.html } : {}),
      ...(opts?.attachments?.length ? { attachments: opts.attachments } : {}),
    });
  }
}

let cached: EmailSender | undefined;

/** Returns the email sender selected by EMAIL_PROVIDER (memoized). */
export function getEmailSender(): EmailSender {
  if (cached) return cached;
  switch (env.EMAIL_PROVIDER) {
    case 'smtp':
      cached = new SmtpEmailSender();
      break;
    case 'resend':
      cached = new UnimplementedEmailSender(env.EMAIL_PROVIDER);
      break;
    case 'console':
    default:
      cached = new ConsoleEmailSender();
  }
  return cached;
}
