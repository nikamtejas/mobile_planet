import { env } from '../config/env';
import type { OrderDoc } from '../models/order.model';

/**
 * Transactional email templates. Table-based layout with inline styles only —
 * that is what survives Gmail/Outlook rendering. Brand green matches the PDF
 * invoice header.
 */

const BRAND = '#15803d';
const INK = '#111827';
const GRAY = '#6b7280';
const BORDER = '#e5e7eb';
const BG = '#f4f5f7';

const esc = (s: string): string =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const inr = (paise: number): string => `₹${Math.round(paise / 100).toLocaleString('en-IN')}`;

const fmtDate = (d: Date): string =>
  d.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' });

/** Shared shell: brand header band, white card, legal footer. */
export function wrapEmail(args: { preheader: string; contentHtml: string }): string {
  return `<!doctype html>
<html>
<body style="margin:0;padding:0;background:${BG};font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;color:${INK}">
  <div style="display:none;max-height:0;overflow:hidden">${esc(args.preheader)}</div>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${BG};padding:24px 12px">
    <tr><td align="center">
      <table role="presentation" width="560" cellpadding="0" cellspacing="0" style="max-width:560px;width:100%">
        <tr><td style="background:${BRAND};border-radius:12px 12px 0 0;padding:18px 28px">
          <span style="color:#ffffff;font-size:20px;font-weight:800;letter-spacing:.3px">Mobile Planet</span>
        </td></tr>
        <tr><td style="background:#ffffff;border-radius:0 0 12px 12px;padding:28px">
          ${args.contentHtml}
        </td></tr>
        <tr><td style="padding:18px 28px;color:${GRAY};font-size:12px;line-height:1.6">
          ${esc(env.STORE_LEGAL_NAME)} · ${esc(env.STORE_ADDRESS)}<br/>
          ${esc(env.STORE_CONTACT)}<br/>
          You received this email about your Mobile Planet account or order.
        </td></tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`;
}

const button = (label: string, url: string): string =>
  `<a href="${url}" style="display:inline-block;background:${BRAND};color:#ffffff;text-decoration:none;font-weight:700;font-size:14px;padding:12px 22px;border-radius:8px">${esc(label)}</a>`;

/* ------------------------------- OTP email ------------------------------- */

export function otpEmailHtml(code: string, minutes: number): string {
  return wrapEmail({
    preheader: `${code} is your Mobile Planet verification code`,
    contentHtml: `
      <h1 style="margin:0 0 8px;font-size:20px">Your verification code</h1>
      <p style="margin:0 0 20px;color:${GRAY};font-size:14px;line-height:1.6">
        Use this code to continue signing in to Mobile Planet. It is valid for ${minutes} minutes.
      </p>
      <p style="margin:0 0 20px;text-align:center">
        <span style="display:inline-block;background:${BG};border:1px solid ${BORDER};border-radius:10px;padding:14px 26px;font-size:30px;font-weight:800;letter-spacing:10px">${esc(code)}</span>
      </p>
      <p style="margin:0;color:${GRAY};font-size:12px;line-height:1.6">
        Never share this code with anyone — Mobile Planet will never ask for it on a call or chat.
        If you didn't request it, you can safely ignore this email.
      </p>`,
  });
}

/* ------------------------------ Order emails ------------------------------ */

/** The products bought: name, variant, qty, price — one row per item. */
function itemsTable(order: OrderDoc): string {
  const rows = order.items
    .map(
      (i) => `
      <tr>
        <td style="padding:10px 0;border-bottom:1px solid ${BORDER}">
          <span style="font-weight:600;font-size:14px">${esc(i.title)}</span><br/>
          <span style="color:${GRAY};font-size:12px">${esc(i.color)} · ${i.ramGb}GB/${i.storageGb}GB${i.qty > 1 ? ` · Qty ${i.qty}` : ''}</span>
        </td>
        <td align="right" style="padding:10px 0;border-bottom:1px solid ${BORDER};font-size:14px;font-weight:600;white-space:nowrap">${inr(i.lineTotal)}</td>
      </tr>`,
    )
    .join('');

  const t = order.totals;
  const totalRows = [
    t.discount > 0 ? `<tr><td style="padding:4px 0;color:${GRAY};font-size:13px">Discount${t.couponCode ? ` (${esc(t.couponCode)})` : ''}</td><td align="right" style="font-size:13px">− ${inr(t.discount)}</td></tr>` : '',
    `<tr><td style="padding:4px 0;color:${GRAY};font-size:13px">Delivery</td><td align="right" style="font-size:13px">${t.shipping > 0 ? inr(t.shipping) : 'Free'}</td></tr>`,
    t.buybackAdjustment > 0 ? `<tr><td style="padding:4px 0;color:${GRAY};font-size:13px">Trade-in credit</td><td align="right" style="font-size:13px">− ${inr(t.buybackAdjustment)}</td></tr>` : '',
    `<tr><td style="padding:8px 0 0;font-size:15px;font-weight:800">Total</td><td align="right" style="padding:8px 0 0;font-size:15px;font-weight:800">${inr(t.total)}</td></tr>`,
    `<tr><td colspan="2" style="color:${GRAY};font-size:11px">Includes GST of ${inr(t.gst)}</td></tr>`,
  ].join('');

  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:16px 0">
    ${rows}
    ${totalRows}
  </table>`;
}

/** Where it's going (or being collected), plus live tracking when available. */
function fulfilmentBlock(order: OrderDoc): string {
  const a = order.address;
  const isPickup = order.fulfilment?.mode === 'pickup';
  const trackUrl = `${env.WEB_URL}/order/${String(order._id)}`;

  const destination = isPickup
    ? `<p style="margin:0 0 4px;font-size:13px;color:${GRAY}">Store pickup</p>
       <p style="margin:0;font-size:14px;line-height:1.6"><b>${esc(order.fulfilment?.storeName ?? '')}</b><br/>
       ${esc(a.line1)}, ${esc(a.city)} ${esc(a.pincode)}${order.fulfilment?.slot ? `<br/>Appointment: <b>${esc(order.fulfilment.slot)}</b>` : ''}<br/>
       <span style="color:${GRAY};font-size:12px">Carry a valid ID and your order number.</span></p>`
    : `<p style="margin:0 0 4px;font-size:13px;color:${GRAY}">Delivering to</p>
       <p style="margin:0;font-size:14px;line-height:1.6"><b>${esc(a.name)}</b><br/>
       ${esc(a.line1)}${a.line2 ? `, ${esc(a.line2)}` : ''}, ${esc(a.city)}, ${esc(a.state)} ${esc(a.pincode)}</p>`;

  const sh = order.shipment;
  const tracking = sh
    ? `<p style="margin:12px 0 0;font-size:13px;line-height:1.7">
         Tracking ID: <b style="font-family:monospace">${esc(sh.trackingId)}</b>
         ${sh.expectedAt ? `<br/>Arriving by <b>${fmtDate(sh.expectedAt)}</b>` : ''}
       </p>`
    : order.promisedAt && !isPickup
      ? `<p style="margin:12px 0 0;font-size:13px">Arriving by <b>${fmtDate(order.promisedAt)}</b></p>`
      : '';

  return `<div style="background:${BG};border-radius:10px;padding:14px 16px;margin:4px 0 20px">${destination}${tracking}</div>
    <p style="margin:0 0 24px;text-align:center">${button('Track your order', trackUrl)}</p>
    <p style="margin:0 0 8px;color:${GRAY};font-size:12px;text-align:center;word-break:break-all">or open ${trackUrl}</p>`;
}

export type OrderEmailKind = 'confirmed' | 'shipped' | 'delivered';

/** Full order email: what you bought, what you paid, where it's going, and
 *  how to track it. Used for confirmed / shipped / delivered. */
export function orderEmailHtml(order: OrderDoc, kind: OrderEmailKind): string {
  const codDue = order.paymentMethod === 'cod' && order.paymentStatus === 'pending';

  const heading =
    kind === 'confirmed'
      ? 'Your order is confirmed'
      : kind === 'shipped'
        ? 'Your order is on its way'
        : 'Delivered — enjoy your new phone!';

  const intro =
    kind === 'confirmed'
      ? `Hi ${esc(order.address.name)}, thanks for shopping with Mobile Planet. Order <b style="font-family:monospace">${esc(order.orderNo)}</b> is confirmed${codDue ? ` — please keep <b>${inr(order.totals.total)}</b> ready to pay at handover (Cash on Delivery)` : ''}.`
      : kind === 'shipped'
        ? `Hi ${esc(order.address.name)}, good news — order <b style="font-family:monospace">${esc(order.orderNo)}</b> has been shipped. Track it live on your order page${codDue ? `, and keep <b>${inr(order.totals.total)}</b> ready for Cash on Delivery` : ''}.`
        : `Hi ${esc(order.address.name)}, order <b style="font-family:monospace">${esc(order.orderNo)}</b> was delivered${order.shipment?.agentName ? ` by ${esc(order.shipment.agentName)}` : ''}${order.shipment?.deliveredAt ? ` on ${fmtDate(order.shipment.deliveredAt)}` : ''}. We hope you love it!`;

  const invoiceNote = order.invoicePath
    ? `<p style="margin:0;color:${GRAY};font-size:12px;line-height:1.6">Your GST tax invoice (${esc(order.orderNo)}.pdf) is attached to this email${kind === 'delivered' ? ' — keep it safe for warranty claims' : ''}.</p>`
    : '';

  const returnsNote =
    kind === 'delivered'
      ? `<p style="margin:8px 0 0;color:${GRAY};font-size:12px;line-height:1.6">Changed your mind? You can request a return or refund from your order page within the return window.</p>`
      : '';

  return wrapEmail({
    preheader: `${heading} — order ${order.orderNo}`,
    contentHtml: `
      <h1 style="margin:0 0 8px;font-size:20px">${heading}</h1>
      <p style="margin:0 0 8px;color:${GRAY};font-size:14px;line-height:1.7">${intro}</p>
      ${itemsTable(order)}
      ${fulfilmentBlock(order)}
      ${invoiceNote}
      ${returnsNote}`,
  });
}

/** Plain-text fallback carrying the same facts as the HTML. */
export function orderEmailText(order: OrderDoc, kind: OrderEmailKind): string {
  const lines = [
    kind === 'confirmed'
      ? `Your Mobile Planet order ${order.orderNo} is confirmed.`
      : kind === 'shipped'
        ? `Your Mobile Planet order ${order.orderNo} has been shipped.`
        : `Your Mobile Planet order ${order.orderNo} was delivered.`,
    '',
    'Items:',
    ...order.items.map(
      (i) =>
        `  • ${i.title} (${i.color}, ${i.ramGb}GB/${i.storageGb}GB)${i.qty > 1 ? ` x${i.qty}` : ''} — ${inr(i.lineTotal)}`,
    ),
    `Total: ${inr(order.totals.total)}${order.paymentMethod === 'cod' && order.paymentStatus === 'pending' ? ' (Cash on Delivery)' : ''}`,
    '',
    ...(order.shipment ? [`Tracking ID: ${order.shipment.trackingId}`] : []),
    `Track your order: ${env.WEB_URL}/order/${String(order._id)}`,
    '',
    '— Mobile Planet',
  ];
  return lines.join('\n');
}
