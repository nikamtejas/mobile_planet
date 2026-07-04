import fs from 'node:fs';
import { getSmsSender } from './sms';
import { getEmailSender, type EmailOptions } from './email';
import { orderEmailHtml, orderEmailText, type OrderEmailKind } from './email-templates';
import { UserModel } from '../models/user.model';
import type { OrderDoc } from '../models/order.model';

/** The GST invoice PDF, when it has been generated and still exists on disk. */
function invoiceAttachment(order: OrderDoc): EmailOptions['attachments'] {
  if (!order.invoicePath || !fs.existsSync(order.invoicePath)) return undefined;
  return [{ filename: `${order.orderNo}-invoice.pdf`, path: order.invoicePath }];
}

/** One branded order email: products bought, totals, tracking link — with the
 *  invoice PDF attached when available. Best-effort: failures only log. */
async function sendOrderEmail(order: OrderDoc, kind: OrderEmailKind, email?: string): Promise<void> {
  const to = email ?? (await UserModel.findById(order.userId).lean())?.email;
  if (!to) return;
  const subject =
    kind === 'confirmed'
      ? `Order confirmed — ${order.orderNo}`
      : kind === 'shipped'
        ? `Your order is on its way — ${order.orderNo}`
        : `Delivered — ${order.orderNo}`;
  const attachments = invoiceAttachment(order);
  try {
    await getEmailSender().sendMessage(to, subject, orderEmailText(order, kind), {
      html: orderEmailHtml(order, kind),
      ...(attachments ? { attachments } : {}),
    });
  } catch (err) {
    console.error(`Order ${kind} email failed:`, err);
  }
}

/** Order placed/paid: SMS + full confirmation email with the invoice attached. */
export async function notifyOrderConfirmed(
  order: OrderDoc,
  phone?: string,
  email?: string,
): Promise<void> {
  const item = order.items[0];
  const what = item ? `${item.title}${order.items.length > 1 ? ` +${order.items.length - 1} more` : ''}` : 'your order';
  const message = `Mobile Planet: Order ${order.orderNo} confirmed — ${what}, total INR ${Math.round(
    order.totals.total / 100,
  )}. We'll message you when it ships.`;
  try {
    if (phone) await getSmsSender().sendMessage(phone, message);
  } catch (err) {
    console.error('SMS notification failed:', err);
  }
  await sendOrderEmail(order, 'confirmed', email);
}

/** Shipment booked: email with the tracking ID and live-tracking link. */
export async function notifyOrderShipped(order: OrderDoc): Promise<void> {
  await sendOrderEmail(order, 'shipped');
}

/** Handover done: thank-you email with the invoice attached for warranty. */
export async function notifyOrderDelivered(order: OrderDoc): Promise<void> {
  await sendOrderEmail(order, 'delivered');
}

/**
 * Best-effort transactional email to a user by id via the configured provider.
 * Silently skips accounts with no email on file (e.g. OTP-only sign-ups).
 */
export async function notifyUserEmail(
  userId: string,
  subject: string,
  body: string,
  opts?: EmailOptions,
): Promise<void> {
  try {
    const user = await UserModel.findById(userId).lean();
    if (!user?.email) return;
    await getEmailSender().sendMessage(user.email, subject, body, opts);
  } catch (err) {
    console.error('User email notification failed:', err);
  }
}
