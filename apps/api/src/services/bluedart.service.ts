import { env } from '../config/env';

/**
 * Blue Dart (DHL eCommerce India) API Suite client.
 *
 * Auth: GET /token/v1/login with ClientID/clientSecret headers → JWT, sent as
 * the `JWTToken` header on every call (cached until near expiry, one retry on
 * 401/403). Waybill/pickup/transit/tracking calls additionally need the
 * Profile credentials Blue Dart issues separately (LoginID + LicenceKey).
 */

const ENDPOINTS = {
  login: '/token/v1/login',
  generateWaybill: '/waybill/v1/GenerateWayBill',
  cancelWaybill: '/waybill/v1/CancelWaybill',
  registerPickup: '/pickup/v1/RegisterPickup',
  transitTime: '/transit/v1/GetDomesticTransitTimeForPinCodeandProduct',
  tracking: '/tracking/v1',
} as const;

export class BluedartError extends Error {
  constructor(
    message: string,
    readonly httpStatus?: number,
  ) {
    super(message);
    this.name = 'BluedartError';
  }
}

export const bluedartConfigured = (): boolean =>
  Boolean(env.BLUEDART_CLIENT_ID && env.BLUEDART_CLIENT_SECRET);

/** Waybill/tracking calls need the separately-issued profile credentials. */
export const bluedartProfileConfigured = (): boolean =>
  Boolean(env.BLUEDART_LOGIN_ID && env.BLUEDART_LICENSE_KEY);

const profile = () => ({
  LoginID: env.BLUEDART_LOGIN_ID ?? '',
  LicenceKey: env.BLUEDART_LICENSE_KEY ?? '',
  Api_type: env.BLUEDART_API_TYPE,
});

/* ------------------------------- JWT token ------------------------------- */

let cachedToken: { token: string; exp: number } | null = null;

function jwtExp(token: string): number {
  try {
    const payload = JSON.parse(Buffer.from(token.split('.')[1] ?? '', 'base64url').toString());
    return typeof payload.exp === 'number' ? payload.exp : 0;
  } catch {
    return 0;
  }
}

export function clearBluedartToken(): void {
  cachedToken = null;
}

export async function getBluedartToken(): Promise<string> {
  if (cachedToken && cachedToken.exp - Math.floor(Date.now() / 1000) > 30) {
    return cachedToken.token;
  }
  if (!bluedartConfigured()) {
    throw new BluedartError('Blue Dart is not configured — set BLUEDART_CLIENT_ID/SECRET');
  }
  const res = await fetch(env.BLUEDART_BASE_URL + ENDPOINTS.login, {
    headers: {
      ClientID: env.BLUEDART_CLIENT_ID!,
      clientSecret: env.BLUEDART_CLIENT_SECRET!,
      Accept: 'application/json',
    },
  });
  const raw = await res.text();
  if (!res.ok) {
    throw new BluedartError(`Blue Dart auth failed (HTTP ${res.status}): ${raw.slice(0, 300)}`, res.status);
  }
  let token = raw;
  try {
    const parsed = JSON.parse(raw) as { JWTToken?: string };
    if (parsed.JWTToken) token = parsed.JWTToken;
  } catch {
    /* some deployments return the bare token string */
  }
  if (!token || token.length < 20) {
    throw new BluedartError(`Blue Dart auth response had no JWTToken: ${raw.slice(0, 200)}`);
  }
  cachedToken = { token, exp: jwtExp(token) || Math.floor(Date.now() / 1000) + 10 * 60 };
  return token;
}

/* ------------------------------ HTTP plumbing ----------------------------- */

/** Blue Dart flags failures inside 200 responses — dig the message out. */
function extractError(data: unknown): string | undefined {
  if (!data || typeof data !== 'object') return undefined;
  const d = data as Record<string, unknown>;
  // Errors can sit at the top level or nested one result-object deep.
  for (const container of [d, ...Object.values(d).filter((v) => v && typeof v === 'object')]) {
    const c = container as Record<string, unknown>;
    const status = c.Status as { StatusInformation?: string }[] | undefined;
    if (Array.isArray(status) && typeof status[0]?.StatusInformation === 'string' && status[0].StatusInformation.trim()) {
      if (c.IsError === true || c.IsError === 'true' || d.IsError === true) {
        return status[0].StatusInformation;
      }
    }
    for (const key of ['ErrorMessage', 'ErrorDescription', 'error-message', 'fault']) {
      const v = c[key];
      if (typeof v === 'string' && v.trim()) return v;
      if (v && typeof v === 'object') return JSON.stringify(v).slice(0, 300);
    }
  }
  return undefined;
}

async function request<T = unknown>(
  method: 'GET' | 'POST',
  path: string,
  body?: unknown,
  query?: Record<string, string>,
  retried = false,
): Promise<T> {
  const token = await getBluedartToken();
  const qs = query ? `?${new URLSearchParams(query).toString()}` : '';
  const res = await fetch(env.BLUEDART_BASE_URL + path + qs, {
    method,
    headers: {
      JWTToken: token,
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
  if ((res.status === 401 || res.status === 403) && !retried) {
    clearBluedartToken();
    return request(method, path, body, query, true);
  }
  const raw = await res.text();
  let data: unknown = raw;
  try {
    data = JSON.parse(raw);
  } catch {
    /* keep raw text */
  }
  const apiError = extractError(data);
  if (!res.ok || apiError) {
    throw new BluedartError(
      apiError ?? `Blue Dart ${path} failed (HTTP ${res.status}): ${raw.slice(0, 300)}`,
      res.status,
    );
  }
  return data as T;
}

/* ------------------------------ Date helpers ------------------------------ */

/** Blue Dart serialises dates as "/Date(<ms>)/". */
const toBdDate = (d: Date): string => `/Date(${d.getTime()})/`;

export function parseBdDate(value: unknown): Date | undefined {
  if (typeof value !== 'string') return undefined;
  const m = value.match(/\/Date\((\d+)/);
  if (m) return new Date(Number(m[1]));
  const ms = Date.parse(value);
  return Number.isNaN(ms) ? undefined : new Date(ms);
}

/** Deep-search a response object for the first defined value of any key. */
export function deepFind(data: unknown, keys: string[]): unknown {
  if (!data || typeof data !== 'object') return undefined;
  const d = data as Record<string, unknown>;
  for (const key of keys) {
    if (d[key] !== undefined && d[key] !== null && d[key] !== '') return d[key];
  }
  for (const v of Object.values(d)) {
    const found = deepFind(v, keys);
    if (found !== undefined) return found;
  }
  return undefined;
}

/* ------------------------------- Operations ------------------------------- */

export interface BdWaybillInput {
  orderNo: string;
  consignee: {
    name: string;
    phone: string;
    line1: string;
    line2?: string;
    city: string;
    pincode: string;
  };
  /** Declared value in rupees. */
  declaredValue: number;
  /** COD amount in rupees; 0 for prepaid. */
  codAmount: number;
  weightKg?: number;
}

export interface BdWaybill {
  awbNo: string;
  destinationArea?: string | undefined;
  expectedAt?: Date | undefined;
  raw: unknown;
}

/** Create the forward AWB for an order (the real courier booking). */
export async function generateWaybill(input: BdWaybillInput): Promise<BdWaybill> {
  if (!bluedartProfileConfigured()) {
    throw new BluedartError(
      'Blue Dart profile credentials missing — set BLUEDART_LOGIN_ID and BLUEDART_LICENSE_KEY (issued by Blue Dart alongside the API key)',
    );
  }
  const pickup = new Date(Date.now() + 24 * 60 * 60 * 1000); // tomorrow
  const c = input.consignee;
  const body = {
    Request: {
      Consignee: {
        ConsigneeName: c.name.slice(0, 30),
        ConsigneeAddress1: c.line1.slice(0, 90),
        ...(c.line2 ? { ConsigneeAddress2: c.line2.slice(0, 90) } : {}),
        ConsigneePincode: c.pincode,
        ConsigneeMobile: c.phone.replace(/^\+91/, '').slice(-10),
      },
      Shipper: {
        OriginArea: env.BLUEDART_ORIGIN_AREA,
        CustomerCode: env.BLUEDART_CUSTOMER_CODE ?? '',
        CustomerName: env.STORE_LEGAL_NAME.slice(0, 30),
        CustomerAddress1: env.STORE_ADDRESS.slice(0, 90),
        CustomerPincode: env.BLUEDART_SHIPPER_PINCODE,
        CustomerMobile: env.BLUEDART_SHIPPER_MOBILE,
        IsToPayCustomer: false,
      },
      Returnadds: {
        ManifestNumber: '',
        ReturnAddress1: env.STORE_ADDRESS.slice(0, 90),
        ReturnPincode: env.BLUEDART_SHIPPER_PINCODE,
        ReturnMobile: env.BLUEDART_SHIPPER_MOBILE,
      },
      Services: {
        ProductCode: 'A', // Apex (B2C air express)
        ProductType: 1, // NDOX parcel
        SubProductCode: input.codAmount > 0 ? 'C' : 'P',
        PieceCount: 1,
        ActualWeight: input.weightKg ?? 0.5,
        DeclaredValue: input.declaredValue,
        CollectableAmount: input.codAmount,
        CreditReferenceNo: input.orderNo.slice(0, 20),
        Dimensions: [],
        PickupDate: toBdDate(pickup),
        PickupTime: '1400',
        RegisterPickup: false,
        PDFOutputNotRequired: true,
        itemdtl: [],
        noOfDCGiven: 0,
      },
    },
    Profile: profile(),
  };
  const data = await request('POST', ENDPOINTS.generateWaybill, body);
  const awbNo = deepFind(data, ['AWBNo', 'AWBNumber', 'AwbNo']);
  if (typeof awbNo !== 'string' || !awbNo.trim()) {
    throw new BluedartError(`Waybill response had no AWB number: ${JSON.stringify(data).slice(0, 300)}`);
  }
  return {
    awbNo,
    destinationArea: deepFind(data, ['DestinationArea']) as string | undefined,
    expectedAt: parseBdDate(deepFind(data, ['ExpectedDeliveryDate', 'ExpectedDateDelivery'])),
    raw: data,
  };
}

/** Cancel an AWB (only possible before the parcel is in-scanned). */
export async function cancelWaybill(awbNo: string): Promise<void> {
  await request('POST', ENDPOINTS.cancelWaybill, {
    Request: { AWBNo: awbNo },
    Profile: profile(),
  });
}

/** Register a reverse pickup at the customer's address (returns flow). */
export async function registerPickup(input: {
  reference: string;
  address: { name: string; phone: string; line1: string; pincode: string };
  pickupDate: Date;
  areaCode?: string;
}): Promise<{ tokenNumber: string; raw: unknown }> {
  if (!bluedartProfileConfigured()) {
    throw new BluedartError('Blue Dart profile credentials missing for pickup registration');
  }
  const data = await request('POST', ENDPOINTS.registerPickup, {
    Request: {
      ProductCode: 'A',
      AreaCode: input.areaCode ?? env.BLUEDART_ORIGIN_AREA,
      CustomerCode: env.BLUEDART_CUSTOMER_CODE ?? '',
      CustomerName: input.address.name.slice(0, 30),
      CustomerAddress1: input.address.line1.slice(0, 30),
      ContactPersonName: input.address.name.slice(0, 30),
      CustomerPincode: input.address.pincode,
      MobileTelNo: input.address.phone.replace(/^\+91/, '').slice(-10),
      ShipmentPickupDate: input.pickupDate.toISOString().slice(0, 10),
      ShipmentPickupTime: '14:00',
      NumberofPieces: 1,
      WeightofShipment: 0.5,
      VolumeWeight: 0.5,
      RouteCode: '99',
      isToPayShipper: false,
    },
    Profile: profile(),
  });
  const token = deepFind(data, ['TokenNumber', 'PickupTokenNo', 'TokenNo']);
  if (typeof token !== 'string' && typeof token !== 'number') {
    throw new BluedartError(`Pickup response had no token number: ${JSON.stringify(data).slice(0, 300)}`);
  }
  return { tokenNumber: String(token), raw: data };
}

/** Expected delivery date between two pincodes for product A (Apex). */
export async function getTransitTime(fromPincode: string, toPincode: string): Promise<{
  expectedAt?: Date | undefined;
  raw: unknown;
}> {
  if (!bluedartProfileConfigured()) {
    throw new BluedartError('Blue Dart profile credentials missing for transit time');
  }
  const data = await request('POST', ENDPOINTS.transitTime, {
    pPinCodeFrom: fromPincode,
    pPinCodeTo: toPincode,
    pProductCode: 'A',
    pSubProductCode: 'P',
    pPudate: toBdDate(new Date(Date.now() + 24 * 60 * 60 * 1000)),
    pPickupTime: '14:00',
    profile: profile(),
  });
  return {
    expectedAt: parseBdDate(deepFind(data, ['ExpectedDateDelivery', 'ExpectedDeliveryDate'])),
    raw: data,
  };
}

export interface BdScan {
  at?: Date;
  description: string;
  location?: string;
  code?: string;
}

/** Live tracking for an AWB: current status + scan trail. */
export async function trackShipment(awbNo: string): Promise<{
  statusText?: string | undefined;
  expectedAt?: Date | undefined;
  scans: BdScan[];
  raw: unknown;
}> {
  if (!bluedartProfileConfigured()) {
    throw new BluedartError('Blue Dart profile credentials missing for tracking');
  }
  const data = await request('GET', ENDPOINTS.tracking, undefined, {
    handler: 'tnt',
    action: 'custawbquery',
    loginid: env.BLUEDART_LOGIN_ID!,
    lickey: env.BLUEDART_LICENSE_KEY!,
    awb: 'awb',
    numbers: awbNo,
    verno: '1',
    scan: '1',
    format: 'json',
  });

  const shipment =
    (deepFind(data, ['Shipment']) as Record<string, unknown> | Record<string, unknown>[] | undefined) ?? {};
  const s = (Array.isArray(shipment) ? shipment[0] : shipment) as Record<string, unknown>;
  const scansRaw = deepFind(s, ['Scans', 'ScanDetail']) ?? [];
  const list = Array.isArray(scansRaw) ? scansRaw : [scansRaw];
  const scans: BdScan[] = list
    .map((entry) => {
      const scan = ((entry as Record<string, unknown>)?.ScanDetail ?? entry) as Record<string, unknown>;
      if (!scan || typeof scan !== 'object') return null;
      const description = String(scan.Scan ?? scan.ScanType ?? scan.Status ?? '').trim();
      if (!description) return null;
      const dateStr = [scan.ScanDate, scan.ScanTime].filter(Boolean).join(' ');
      return {
        description,
        ...(scan.ScannedLocation ? { location: String(scan.ScannedLocation) } : {}),
        ...(scan.ScanCode ? { code: String(scan.ScanCode) } : {}),
        ...(dateStr ? { at: parseBdDate(dateStr) ?? new Date(dateStr) } : {}),
      };
    })
    .filter((x): x is BdScan => x !== null);

  return {
    statusText: (deepFind(s, ['Status', 'StatusType']) as string | undefined)?.toString(),
    expectedAt: parseBdDate(deepFind(s, ['ExpectedDeliveryDate', 'ExpectedDelivery'])),
    scans,
    raw: data,
  };
}
