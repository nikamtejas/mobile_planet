import crypto from 'node:crypto';
import type { CarrierCode } from '@mobile-planet/types';
import { ApiError } from '../utils/errors';
import { env } from '../config/env';
import { bluedartConfigured, generateWaybill, getTransitTime, registerPickup } from './bluedart.service';

/**
 * Carrier abstraction for reverse logistics (return pickups).
 *
 * The order flow only ever talks to a CarrierAdapter — it never knows which
 * company runs the pickup. Today that's our own field team ('internal', driven
 * manually from the ops console); when DHL goes live, implement the same
 * interface against the MyDHL Express API and flip the default below. Nothing
 * upstream (routes, order service, UI) changes.
 */

export interface PickupAddress {
  name: string;
  phone: string;
  line1: string;
  line2?: string;
  city: string;
  state: string;
  pincode: string;
}

export interface PickupBooking {
  /** Our order number — doubles as the carrier's customer reference. */
  orderNo: string;
  address: PickupAddress;
}

export interface ScheduledPickup {
  carrier: CarrierCode;
  trackingId: string;
  /** When the customer should expect the agent. */
  expectedAt: Date;
}

export interface DeliveryBooking {
  orderNo: string;
  address: PickupAddress;
  /** Serviceability ETA for the destination pincode, in days. */
  etaDays: number;
  /** Declared parcel value in rupees (customs/insurance on real carriers). */
  declaredValue?: number;
  /** COD amount in rupees the agent must collect; 0/absent for prepaid. */
  codAmount?: number;
}

export interface BookedDelivery {
  carrier: CarrierCode;
  trackingId: string;
  /** Estimated delivery date. */
  expectedAt: Date;
}

export interface CarrierAdapter {
  readonly code: CarrierCode;
  schedulePickup(booking: PickupBooking): Promise<ScheduledPickup>;
  bookDelivery(booking: DeliveryBooking): Promise<BookedDelivery>;
}

/** Our field team books next-day-plus-one pickups. */
const INTERNAL_PICKUP_DAYS = 2;

const internalCarrier: CarrierAdapter = {
  code: 'internal',
  async schedulePickup(): Promise<ScheduledPickup> {
    return {
      carrier: 'internal',
      trackingId: `PU-${crypto.randomBytes(4).toString('hex').toUpperCase()}`,
      expectedAt: new Date(Date.now() + INTERNAL_PICKUP_DAYS * 24 * 60 * 60 * 1000),
    };
  },
  async bookDelivery(booking): Promise<BookedDelivery> {
    return {
      carrier: 'internal',
      trackingId: `SH-${crypto.randomBytes(4).toString('hex').toUpperCase()}`,
      expectedAt: new Date(Date.now() + Math.max(1, booking.etaDays) * 24 * 60 * 60 * 1000),
    };
  },
};

/**
 * Blue Dart (DHL eCommerce India) adapter — real waybills, pickups and EDDs
 * via the Blue Dart API Suite (see bluedart.service).
 */
const bluedartCarrier: CarrierAdapter = {
  code: 'bluedart',
  async schedulePickup(booking): Promise<ScheduledPickup> {
    const pickupDate = new Date(Date.now() + 24 * 60 * 60 * 1000);
    const res = await registerPickup({
      reference: booking.orderNo,
      address: booking.address,
      pickupDate,
    });
    return { carrier: 'bluedart', trackingId: res.tokenNumber, expectedAt: pickupDate };
  },
  async bookDelivery(booking): Promise<BookedDelivery> {
    const wb = await generateWaybill({
      orderNo: booking.orderNo,
      consignee: booking.address,
      declaredValue: booking.declaredValue ?? 0,
      codAmount: booking.codAmount ?? 0,
    });
    let expectedAt = wb.expectedAt;
    if (!expectedAt) {
      // Waybill responses don't always carry an EDD — ask the transit-time API.
      expectedAt = await getTransitTime(env.BLUEDART_SHIPPER_PINCODE, booking.address.pincode)
        .then((t) => t.expectedAt)
        .catch(() => undefined);
    }
    return {
      carrier: 'bluedart',
      trackingId: wb.awbNo,
      expectedAt:
        expectedAt ?? new Date(Date.now() + Math.max(1, booking.etaDays) * 24 * 60 * 60 * 1000),
    };
  },
};

/**
 * DHL Express adapter slot. To go live:
 *  1. Add DHL_API_KEY / DHL_ACCOUNT_NUMBER to config/env.
 *  2. Call the MyDHL API `POST /pickups` with the booking address and map the
 *     response's dispatchConfirmationNumber → trackingId and the confirmed
 *     readyByTime → expectedAt.
 *  3. Mirror carrier webhooks/tracking events onto the order via
 *     updateReturnPickup (order.service) so the customer tracker stays live.
 */
const dhlCarrier: CarrierAdapter = {
  code: 'dhl',
  async schedulePickup(): Promise<ScheduledPickup> {
    throw new ApiError(
      501,
      'CARRIER_NOT_CONFIGURED',
      'DHL pickups are not configured yet — bookings run on the internal field team for now',
    );
  },
  async bookDelivery(): Promise<BookedDelivery> {
    throw new ApiError(
      501,
      'CARRIER_NOT_CONFIGURED',
      'DHL deliveries are not configured yet — shipments run on the internal field team for now',
    );
  },
};

/** A carrier that tries the real one and books internally when it fails, so a
 *  carrier outage (or incomplete sandbox credentials) never blocks an order. */
function withInternalFallback(primary: CarrierAdapter): CarrierAdapter {
  return {
    code: primary.code,
    async schedulePickup(booking) {
      try {
        return await primary.schedulePickup(booking);
      } catch (err) {
        console.error(`[carrier] ${primary.code} pickup failed — falling back to internal:`, err);
        return internalCarrier.schedulePickup(booking);
      }
    },
    async bookDelivery(booking) {
      try {
        return await primary.bookDelivery(booking);
      } catch (err) {
        console.error(`[carrier] ${primary.code} booking failed — falling back to internal:`, err);
        return internalCarrier.bookDelivery(booking);
      }
    },
  };
}

const carriers: Record<CarrierCode, CarrierAdapter> = {
  internal: internalCarrier,
  bluedart: withInternalFallback(bluedartCarrier),
  dhl: dhlCarrier,
};

/** The carrier for new bookings: CARRIER_PROVIDER env (Blue Dart only when
 *  its API credentials are actually present). */
export const DEFAULT_PICKUP_CARRIER: CarrierCode =
  env.CARRIER_PROVIDER === 'bluedart' && bluedartConfigured() ? 'bluedart' : 'internal';

export function getCarrier(code: CarrierCode = DEFAULT_PICKUP_CARRIER): CarrierAdapter {
  return carriers[code];
}
