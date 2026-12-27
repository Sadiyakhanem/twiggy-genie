export function approve(pending, cart, clicked, now = Date.now()) {
  if (
    !pending ||
    !clicked ||
    pending.confirmation_id !== clicked.confirmation_id ||
    pending.version !== clicked.version ||
    cart.version !== pending.version ||
    Date.parse(pending.expiresAt) <= now
  )
    throw Error("Preview changed or expired. Review again.");
  return { confirmation_id: pending.confirmation_id, confirmed: true };
}
