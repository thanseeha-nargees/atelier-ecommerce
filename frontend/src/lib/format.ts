const currencyFormatter = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
});

export function formatPrice(amount: number): string {
  return currencyFormatter.format(amount);
}

export function getDiscountPercentage(
  price: number,
  discountPrice?: number,
): number | null {
  if (discountPrice === undefined || discountPrice >= price || price <= 0) {
    return null;
  }
  return Math.round(((price - discountPrice) / price) * 100);
}
