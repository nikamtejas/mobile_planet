import { getSmsSender } from './sms';
import { getEmailSender } from './email';
import { UserModel } from '../models/user.model';
import type { OrderDoc } from '../models/order.model';

/** Email provider stub — swap for SES/Resend later (same interface). */
export interface EmailSender {
  sendOrderConfirmation(to: string, order: OrderDoc): Promise<void>;
}

class ConsoleEmailSender implements EmailSender {
  async sendOrderConfirmation(to: string, order: OrderDoc): Promise<void> {
    console.log(
      `[EMAIL:console] to ${to}: Order ${order.orderNo} confirmed — total INR ${Math.round(
        order.totals.total / 100,
      )}`,
    );
  }
}

const emailSender: EmailSender = new ConsoleEmailSender();

/** Fire order-confirmation notifications via the (stubbed) SMS + email providers. */
export async function notifyOrderConfirmed(
  order: OrderDoc,
  phone?: string,
  email?: string,
): Promise<void> {
  const message = `Mobile Planet: Order ${order.orderNo} confirmed. Total INR ${Math.round(
    order.totals.total / 100,
  )}.`;
  try {
    if (phone) await getSmsSender().sendMessage(phone, message);
  } catch (err) {
    console.error('SMS notification failed:', err);
  }
  try {
    await emailSender.sendOrderConfirmation(email ?? 'customer@mobileplanet.test', order);
  } catch (err) {
    console.error('Email notification failed:', err);
  }
}

/**
 * Best-effort transactional email to a user by id via the configured provider.
 * Silently skips accounts with no email on file (e.g. OTP-only sign-ups).
 */
export async function notifyUserEmail(userId: string, subject: string, body: string): Promise<void> {
  try {
    const user = await UserModel.findById(userId).lean();
    if (!user?.email) return;
    await getEmailSender().sendMessage(user.email, subject, body);
  } catch (err) {
    console.error('User email notification failed:', err);
  }
}
