import 'dotenv/config';
import { env } from '../config/env';
import {
  bluedartConfigured,
  bluedartProfileConfigured,
  BluedartError,
  cancelWaybill,
  generateWaybill,
  getBluedartToken,
  getTransitTime,
  trackShipment,
} from '../services/bluedart.service';

/**
 * Live smoke test against the Blue Dart sandbox:
 *
 *   pnpm --filter @mobile-planet/api check-bluedart
 *
 * Walks the whole delivery lifecycle — JWT login, transit time (EDD), waybill
 * generation, tracking the fresh AWB, and cancelling it — and prints a
 * PASS/FAIL line per step so you can see exactly what your credentials unlock.
 */

let pass = 0;
let fail = 0;
let skip = 0;

function ok(step: string, detail: string): void {
  pass++;
  console.log(`  ✅ PASS  ${step} — ${detail}`);
}
function bad(step: string, err: unknown): void {
  fail++;
  const msg = err instanceof BluedartError ? `${err.message}${err.httpStatus ? ` (HTTP ${err.httpStatus})` : ''}` : String(err);
  console.log(`  ❌ FAIL  ${step} — ${msg}`);
}
function skipped(step: string, why: string): void {
  skip++;
  console.log(`  ⏭️  SKIP  ${step} — ${why}`);
}

async function main(): Promise<void> {
  console.log(`\nBlue Dart sandbox check — ${env.BLUEDART_BASE_URL}\n`);

  if (!bluedartConfigured()) {
    console.log('BLUEDART_CLIENT_ID / BLUEDART_CLIENT_SECRET are not set — nothing to test.');
    process.exit(1);
  }

  /* 1 — JWT login */
  try {
    const token = await getBluedartToken();
    ok('JWT login (/token/v1/login)', `token issued, ${token.length} chars`);
  } catch (err) {
    bad('JWT login (/token/v1/login)', err);
    console.log('\nAuth failed — the remaining calls cannot run. Check the API key/secret.');
    summary();
    return;
  }

  const hasProfile = bluedartProfileConfigured();
  if (!hasProfile) {
    console.log(
      '\n  ⚠️  BLUEDART_LOGIN_ID / BLUEDART_LICENSE_KEY are not set. Blue Dart issues these\n' +
        '     profile credentials separately (developer portal → Get Started → sandbox test\n' +
        '     credentials). Waybill, transit-time and tracking need them — trying anyway to\n' +
        '     show the exact sandbox responses.\n',
    );
  }

  /* 2 — transit time (EDD) */
  try {
    const t = await getTransitTime('411001', '400050');
    ok(
      'Transit time (/transit/v1/GetDomesticTransitTimeForPinCodeandProduct)',
      `Pune → Mumbai EDD: ${t.expectedAt ? t.expectedAt.toDateString() : JSON.stringify(t.raw).slice(0, 120)}`,
    );
  } catch (err) {
    bad('Transit time', err);
  }

  /* 3 — waybill generation */
  let awb: string | null = null;
  try {
    const wb = await generateWaybill({
      orderNo: `MPTEST${Date.now().toString(36).toUpperCase()}`,
      consignee: {
        name: 'Test Customer',
        phone: '9876543210',
        line1: 'Linking Road, Bandra West',
        city: 'Mumbai',
        pincode: '400050',
      },
      declaredValue: 1500,
      codAmount: 0,
    });
    awb = wb.awbNo;
    ok(
      'Generate waybill (/waybill/v1/GenerateWayBill)',
      `AWB ${wb.awbNo}${wb.destinationArea ? ` via ${wb.destinationArea}` : ''}${wb.expectedAt ? `, EDD ${wb.expectedAt.toDateString()}` : ''}`,
    );
  } catch (err) {
    bad('Generate waybill', err);
  }

  /* 4 — tracking */
  if (awb) {
    try {
      const t = await trackShipment(awb);
      ok(
        'Tracking (/tracking/v1)',
        `status: ${t.statusText ?? 'n/a'}, scans: ${t.scans.length}`,
      );
    } catch (err) {
      bad('Tracking', err);
    }
  } else {
    skipped('Tracking', 'no AWB from the waybill step');
  }

  /* 5 — cancel waybill */
  if (awb) {
    try {
      await cancelWaybill(awb);
      ok('Cancel waybill (/waybill/v1/CancelWaybill)', `AWB ${awb} cancelled`);
    } catch (err) {
      bad('Cancel waybill', err);
    }
  } else {
    skipped('Cancel waybill', 'no AWB from the waybill step');
  }

  summary();
}

function summary(): void {
  console.log(`\n${pass} passed · ${fail} failed · ${skip} skipped\n`);
  if (fail > 0 && !bluedartProfileConfigured()) {
    console.log(
      'Next step: add BLUEDART_LOGIN_ID + BLUEDART_LICENSE_KEY (and BLUEDART_CUSTOMER_CODE)\n' +
        'from the Blue Dart sandbox welcome email, then re-run this check.\n',
    );
  }
}

main().catch((err) => {
  console.error('check-bluedart crashed:', err);
  process.exit(1);
});
