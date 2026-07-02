import fs from 'node:fs';
import path from 'node:path';
import PDFDocument from 'pdfkit';
import { env } from '../config/env';
import type { OrderDoc } from '../models/order.model';

/* ------------------------------- palette ------------------------------- */
const BRAND = '#15803d';
const INK = '#111827';
const GRAY = '#6b7280';
const BORDER = '#d1d5db';
const ZEBRA = '#f7f8fa';
const HEAD_BG = '#eef2f0';

const HSN_MOBILE = '8517'; // HSN code for telephones / smartphones

/** WinAnsi-safe money (the built-in PDF fonts have no rupee glyph). */
const rs = (paise: number): string => `Rs. ${Math.round(paise / 100).toLocaleString('en-IN')}`;

/* --------------------- amount in words (Indian system) --------------------- */
const ONES = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten',
  'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
const TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

function below100(n: number): string {
  if (n < 20) return ONES[n] ?? '';
  return `${TENS[Math.floor(n / 10)]}${n % 10 ? ` ${ONES[n % 10]}` : ''}`;
}
function below1000(n: number): string {
  const h = Math.floor(n / 100);
  const rest = n % 100;
  return `${h ? `${ONES[h]} Hundred${rest ? ' ' : ''}` : ''}${rest ? below100(rest) : ''}`;
}
/** e.g. 1259900 paise → "Rupees Twelve Thousand Five Hundred Ninety Nine Only". */
export function amountInWords(paise: number): string {
  let n = Math.round(paise / 100);
  if (n === 0) return 'Rupees Zero Only';
  const parts: string[] = [];
  const crore = Math.floor(n / 1e7);
  n %= 1e7;
  const lakh = Math.floor(n / 1e5);
  n %= 1e5;
  const thousand = Math.floor(n / 1000);
  const rest = n % 1000;
  if (crore) parts.push(`${below100(crore)} Crore`);
  if (lakh) parts.push(`${below100(lakh)} Lakh`);
  if (thousand) parts.push(`${below100(thousand)} Thousand`);
  if (rest) parts.push(below1000(rest));
  return `Rupees ${parts.join(' ')} Only`;
}

/* ------------------------------ generator ------------------------------ */

/** Generate a professional GST tax-invoice PDF; returns the saved file path. */
export async function generateInvoice(order: OrderDoc): Promise<string> {
  const dir = path.resolve(env.INVOICE_DIR);
  fs.mkdirSync(dir, { recursive: true });
  const filePath = path.join(dir, `${order.orderNo}.pdf`);
  const t = order.totals;
  const a = order.address;
  const isPickup = order.fulfilment?.mode === 'pickup';

  await new Promise<void>((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margin: 40 });
    const stream = fs.createWriteStream(filePath);
    doc.pipe(stream);

    const M = 40; // page margin
    const W = doc.page.width - M * 2; // 515pt content width
    const RIGHT = M + W;

    /* ------------------------------ header ------------------------------ */
    doc.rect(0, 0, doc.page.width, 6).fill(BRAND); // brand top band

    doc.fillColor(BRAND).font('Helvetica-Bold').fontSize(22).text(env.STORE_LEGAL_NAME, M, 28);
    doc
      .fillColor(GRAY)
      .font('Helvetica')
      .fontSize(9)
      .text(env.STORE_ADDRESS, M, doc.y + 2, { width: 300 })
      .text(env.STORE_CONTACT, { width: 300 })
      .font('Helvetica-Bold')
      .fillColor(INK)
      .text(`GSTIN: ${env.STORE_GSTIN}`, { width: 300 });

    doc.fillColor(INK).font('Helvetica-Bold').fontSize(16).text('TAX INVOICE', M, 32, {
      width: W,
      align: 'right',
    });
    doc
      .font('Helvetica')
      .fontSize(9)
      .fillColor(GRAY)
      .text('(Original for recipient)', M, doc.y + 1, { width: W, align: 'right' });

    let y = 112;
    doc.moveTo(M, y).lineTo(RIGHT, y).lineWidth(1).strokeColor(BORDER).stroke();
    y += 12;

    /* --------------------------- bill-to / meta --------------------------- */
    const metaX = M + W / 2 + 20;
    doc.font('Helvetica-Bold').fontSize(9).fillColor(GRAY).text(isPickup ? 'BILL TO / PICKUP BY' : 'BILL TO / SHIP TO', M, y);
    doc
      .font('Helvetica-Bold')
      .fontSize(10.5)
      .fillColor(INK)
      .text(a.name, M, y + 14, { width: W / 2 - 30 });
    doc
      .font('Helvetica')
      .fontSize(9.5)
      .fillColor(INK)
      .text(`${a.line1}${a.line2 ? `, ${a.line2}` : ''}`, { width: W / 2 - 30 })
      .text(`${a.city}, ${a.state} - ${a.pincode}`, { width: W / 2 - 30 })
      .text(`Phone: ${a.phone}`, { width: W / 2 - 30 });
    if (isPickup && order.fulfilment?.storeName) {
      doc
        .font('Helvetica-Bold')
        .fillColor(BRAND)
        .text(`Store pickup: ${order.fulfilment.storeName}`, { width: W / 2 - 30 });
      if (order.fulfilment.slot) {
        doc.font('Helvetica').fillColor(INK).text(`Appointment: ${order.fulfilment.slot}`, { width: W / 2 - 30 });
      }
    }
    const leftEndY = doc.y;

    // right meta column: label/value rows
    const meta: [string, string][] = [
      ['Invoice No.', order.orderNo],
      ['Invoice Date', new Date(order.createdAt ?? Date.now()).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })],
      ['Payment', `${order.paymentMethod.toUpperCase()} · ${order.paymentStatus}`],
      ['Place of Supply', a.state],
    ];
    let my = y;
    for (const [label, value] of meta) {
      doc.font('Helvetica').fontSize(9).fillColor(GRAY).text(label, metaX, my, { width: 100 });
      doc.font('Helvetica-Bold').fontSize(9).fillColor(INK).text(value, metaX + 100, my, {
        width: RIGHT - metaX - 100,
        align: 'right',
      });
      my += 16;
    }

    y = Math.max(leftEndY, my) + 16;

    /* ------------------------------ items table ------------------------------ */
    // columns: # | description | HSN | qty | rate | amount
    const cw = { idx: 24, desc: 231, hsn: 50, qty: 35, rate: 85, amt: 90 };
    const cx = {
      idx: M,
      desc: M + cw.idx,
      hsn: M + cw.idx + cw.desc,
      qty: M + cw.idx + cw.desc + cw.hsn,
      rate: M + cw.idx + cw.desc + cw.hsn + cw.qty,
      amt: M + cw.idx + cw.desc + cw.hsn + cw.qty + cw.rate,
    };
    const pad = 6;

    const tableTop = y;
    // header row
    doc.rect(M, y, W, 22).fill(HEAD_BG);
    doc.font('Helvetica-Bold').fontSize(8.5).fillColor(INK);
    doc.text('#', cx.idx + pad, y + 7, { width: cw.idx - pad * 2 });
    doc.text('ITEM DESCRIPTION', cx.desc + pad, y + 7, { width: cw.desc - pad * 2 });
    doc.text('HSN', cx.hsn + pad, y + 7, { width: cw.hsn - pad * 2, align: 'center' });
    doc.text('QTY', cx.qty + pad, y + 7, { width: cw.qty - pad * 2, align: 'center' });
    doc.text('RATE', cx.rate + pad, y + 7, { width: cw.rate - pad * 2, align: 'right' });
    doc.text('AMOUNT', cx.amt + pad, y + 7, { width: cw.amt - pad * 2, align: 'right' });
    y += 22;

    doc.fontSize(9.5);
    order.items.forEach((it, i) => {
      const sub = `${it.brand} | ${it.color} | ${it.ramGb}GB RAM / ${it.storageGb}GB`;
      const titleH = doc.font('Helvetica-Bold').heightOfString(it.title, { width: cw.desc - pad * 2 });
      const subH = doc.font('Helvetica').fontSize(8).heightOfString(sub, { width: cw.desc - pad * 2 });
      const rowH = Math.max(titleH + subH + pad * 2 + 2, 30);

      if (i % 2 === 1) doc.rect(M, y, W, rowH).fill(ZEBRA);

      doc.font('Helvetica').fontSize(9.5).fillColor(INK);
      doc.text(String(i + 1), cx.idx + pad, y + pad, { width: cw.idx - pad * 2 });
      doc.font('Helvetica-Bold').text(it.title, cx.desc + pad, y + pad, { width: cw.desc - pad * 2 });
      doc
        .font('Helvetica')
        .fontSize(8)
        .fillColor(GRAY)
        .text(sub, cx.desc + pad, y + pad + titleH + 2, { width: cw.desc - pad * 2 });
      doc.font('Helvetica').fontSize(9.5).fillColor(INK);
      doc.text(HSN_MOBILE, cx.hsn + pad, y + pad, { width: cw.hsn - pad * 2, align: 'center' });
      doc.text(String(it.qty), cx.qty + pad, y + pad, { width: cw.qty - pad * 2, align: 'center' });
      doc.text(rs(it.unitPrice), cx.rate + pad, y + pad, { width: cw.rate - pad * 2, align: 'right' });
      doc.text(rs(it.lineTotal), cx.amt + pad, y + pad, { width: cw.amt - pad * 2, align: 'right' });

      doc.moveTo(M, y + rowH).lineTo(RIGHT, y + rowH).lineWidth(0.5).strokeColor(BORDER).stroke();
      y += rowH;
    });

    // table outline + column separators
    doc.rect(M, tableTop, W, y - tableTop).lineWidth(0.75).strokeColor(BORDER).stroke();
    for (const x of [cx.desc, cx.hsn, cx.qty, cx.rate, cx.amt]) {
      doc.moveTo(x, tableTop).lineTo(x, y).lineWidth(0.5).strokeColor(BORDER).stroke();
    }
    y += 14;

    /* ------------------------------ totals block ------------------------------ */
    const totalsW = 250;
    const tx = RIGHT - totalsW;
    const rows: [string, string, boolean?][] = [['Subtotal', rs(t.subtotal)]];
    if (t.discount > 0) rows.push([`Discount${t.couponCode ? ` (${t.couponCode})` : ''}`, `- ${rs(t.discount)}`]);
    rows.push(['Shipping', t.shipping === 0 ? 'FREE' : rs(t.shipping)]);
    if ((t.buybackAdjustment ?? 0) > 0) rows.push(['Trade-in credit', `- ${rs(t.buybackAdjustment)}`]);
    rows.push(['Taxable Value', rs(t.taxableValue)]);
    if (t.igst > 0) rows.push([`IGST @ ${t.gstRate}%`, rs(t.igst)]);
    else {
      rows.push([`CGST @ ${t.gstRate / 2}%`, rs(t.cgst)]);
      rows.push([`SGST @ ${t.gstRate / 2}%`, rs(t.sgst)]);
    }

    doc.fontSize(9.5);
    for (const [label, value] of rows) {
      doc.font('Helvetica').fillColor(GRAY).text(label, tx, y, { width: totalsW - 110 });
      doc.font('Helvetica').fillColor(INK).text(value, tx + totalsW - 110, y, { width: 110, align: 'right' });
      y += 16;
    }
    // grand total band
    doc.rect(tx - 8, y, totalsW + 8, 24).fill(BRAND);
    doc.font('Helvetica-Bold').fontSize(11).fillColor('#ffffff');
    doc.text('NET PAYABLE', tx, y + 6, { width: totalsW - 110 });
    doc.text(rs(t.total), tx + totalsW - 110, y + 6, { width: 110, align: 'right' });
    y += 34;

    // amount in words (left of / under the totals)
    doc
      .font('Helvetica-Bold')
      .fontSize(8.5)
      .fillColor(GRAY)
      .text('AMOUNT IN WORDS', M, y);
    doc
      .font('Helvetica-Oblique')
      .fontSize(9.5)
      .fillColor(INK)
      .text(amountInWords(t.total), M, y + 12, { width: W - totalsW - 20 });
    y = Math.max(doc.y, y + 26) + 20;

    /* --------------------------- declaration + signature --------------------------- */
    if (y > doc.page.height - 170) {
      doc.addPage();
      y = 60;
    }
    doc.moveTo(M, y).lineTo(RIGHT, y).lineWidth(0.75).strokeColor(BORDER).stroke();
    y += 12;

    doc
      .font('Helvetica-Bold')
      .fontSize(8.5)
      .fillColor(GRAY)
      .text('DECLARATION', M, y);
    doc
      .font('Helvetica')
      .fontSize(8.5)
      .fillColor(INK)
      .text(
        'We declare that this invoice shows the actual price of the goods described and that all particulars are true and correct. Prices are inclusive of GST. Goods once sold are subject to our standard return policy.',
        M,
        y + 12,
        { width: W - 220 },
      );

    // signature block (right)
    const sigX = RIGHT - 190;
    doc.font('Helvetica').fontSize(9).fillColor(INK).text(`For ${env.STORE_LEGAL_NAME}`, sigX, y, {
      width: 190,
      align: 'center',
    });
    doc
      .font('Helvetica-Oblique')
      .fontSize(16)
      .fillColor(BRAND)
      .text(env.STORE_LEGAL_NAME, sigX, y + 20, { width: 190, align: 'center' });
    doc
      .moveTo(sigX + 20, y + 48)
      .lineTo(sigX + 170, y + 48)
      .lineWidth(0.75)
      .strokeColor(INK)
      .stroke();
    doc.font('Helvetica').fontSize(8.5).fillColor(GRAY).text('Authorised Signatory', sigX, y + 52, {
      width: 190,
      align: 'center',
    });

    /* ------------------------------- footer ------------------------------- */
    doc
      .font('Helvetica')
      .fontSize(7.5)
      .fillColor(GRAY)
      .text(
        'This is a computer-generated invoice and does not require a physical signature. E. & O. E.',
        M,
        doc.page.height - 50,
        { width: W, align: 'center' },
      );

    doc.end();
    stream.on('finish', () => resolve());
    stream.on('error', reject);
  });

  return filePath;
}
