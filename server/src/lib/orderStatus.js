/** Allowed fulfillment transitions. Cancellation is allowed until the parcel ships. */
export const FULFILLMENT_TRANSITIONS = {
  pending: ['confirmed', 'cancelled'],
  confirmed: ['processing', 'cancelled'],
  processing: ['shipped', 'cancelled'],
  shipped: ['delivered'],
  delivered: [],
  cancelled: [],
};

export const FULFILLMENT_STATUSES = Object.keys(FULFILLMENT_TRANSITIONS);
export const PAYMENT_STATUSES = ['pending', 'paid', 'failed', 'void', 'refund_pending', 'refunded'];

export function canTransition(from, to) {
  return (FULFILLMENT_TRANSITIONS[from] || []).includes(to);
}

/**
 * Payment status after an order is cancelled.
 * - Paid orders move to refund_pending; an admin must record a confirmed refund to reach "refunded".
 * - Unpaid orders (e.g. cash on delivery) are voided.
 */
export function paymentStatusAfterCancel(paymentStatus) {
  if (paymentStatus === 'paid') return 'refund_pending';
  if (paymentStatus === 'pending') return 'void';
  return paymentStatus;
}
