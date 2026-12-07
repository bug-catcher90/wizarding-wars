/**
 * Purchases never grant a box until a provider confirms them.
 * This build has no payment provider, so the only adapter is the marked
 * development one. It confirms locally and never talks to a processor.
 */

export type PurchaseConfirmation = { confirmed: true; grantId: string } | { confirmed: false; reason: string }

export type PurchaseAdapter = {
  /** sku is the catalog id, purchaseId is the caller's idempotency key. */
  confirm(sku: string, purchaseId: string): Promise<PurchaseConfirmation>
}

export const DEV_PURCHASE_NOTE = 'Development purchase. No real payment is taken.'

export const devPurchaseAdapter: PurchaseAdapter = {
  async confirm(_sku, purchaseId) {
    return { confirmed: true, grantId: purchaseId }
  },
}
