import fs from 'node:fs';
import path from 'node:path';
import PDFDocument from 'pdfkit';
import { env } from '../config/env';
import type { OrderDoc } from '../models/order.model';

function inr(paise: number): string {
  return `INR ${Math.round(paise / 100).toLocaleString('en-IN')}`;
}

/** Generate a GST tax-invoice PDF for an order; returns the saved file path. */
export async function generateInvoice(order: OrderDoc): Promise<string> {
  const dir = path.resolve(env.INVOICE_DIR);
  fs.mkdirSync(dir, { recursive: true });
  const filePath = path.join(dir, `${order.orderNo}.pdf`);
  const t = order.totals;
  const a = order.address;

  await new Promise<void>((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margin: 50 });
    const stream = fs.createWriteStream(filePath);
    doc.pipe(stream);

    doc.fontSize(20).text('Mobile Planet');
    doc.fontSize(10).fillColor('#666666').text('Tax Invoice').fillColor('#000000');
    doc.moveDown();

    doc.fontSize(10);
    doc.text(`Invoice / Order No: ${order.orderNo}`);
    doc.text(`Date: ${new Date(order.createdAt ?? Date.now()).toLocaleString('en-IN')}`);
    doc.text(`Payment: ${order.paymentMethod.toUpperCase()} (${order.paymentStatus})`);
    doc.moveDown();

    doc.font('Helvetica-Bold').text('Bill to:');
    doc.font('Helvetica');
    doc.text(`${a.name} · ${a.phone}`);
    doc.text(`${a.line1}${a.line2 ? `, ${a.line2}` : ''}`);
    doc.text(`${a.city}, ${a.state} - ${a.pincode}`);
    doc.moveDown();

    doc.font('Helvetica-Bold').text('Items');
    doc.font('Helvetica');
    for (const it of order.items) {
      doc.text(
        `${it.title} (${it.color}, ${it.ramGb}GB/${it.storageGb}GB)  x${it.qty}    ${inr(it.lineTotal)}`,
      );
    }
    doc.moveDown();

    doc.text(`Subtotal: ${inr(t.subtotal)}`);
    if (t.discount > 0) {
      doc.text(`Discount${t.couponCode ? ` (${t.couponCode})` : ''}: -${inr(t.discount)}`);
    }
    doc.text(`Shipping: ${t.shipping === 0 ? 'FREE' : inr(t.shipping)}`);
    doc.text(`Taxable value: ${inr(t.taxableValue)}`);
    if (t.igst > 0) {
      doc.text(`IGST (${t.gstRate}%): ${inr(t.igst)}`);
    } else {
      doc.text(`CGST (${t.gstRate / 2}%): ${inr(t.cgst)}`);
      doc.text(`SGST (${t.gstRate / 2}%): ${inr(t.sgst)}`);
    }
    if ((t.buybackAdjustment ?? 0) > 0) {
      doc.text(`Buyback / trade-in credit: -${inr(t.buybackAdjustment)}`);
    }
    doc.moveDown(0.5);
    doc.font('Helvetica-Bold').text(`Net payable: ${inr(t.total)}`);
    doc.font('Helvetica');
    doc.moveDown();

    doc
      .fontSize(8)
      .fillColor('#666666')
      .text('Prices are inclusive of GST. This is a computer-generated invoice.');

    doc.end();
    stream.on('finish', () => resolve());
    stream.on('error', reject);
  });

  return filePath;
}
