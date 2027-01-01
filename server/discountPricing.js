export function isValidDiscountPercent(percent) {
  return typeof percent === 'number' && percent >= 0 && percent <= 100 &&
    Math.round(percent * 100) / 100 === percent;
}

export function wholeRupeesAfterDiscount(mrp, percent) {
  const originalPaise = Math.round(mrp * 100);
  const discountBasisPoints = Math.round(percent * 100);
  return Math.round(originalPaise * (10_000 - discountBasisPoints) / 1_000_000);
}
