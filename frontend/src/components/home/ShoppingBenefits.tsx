const SHOPPING_BENEFITS = [
  {
    number: "01",
    title: "Complimentary Shipping",
    detail:
      "Insured standard delivery is complimentary on all orders of ₹5,000 and above (₹250 flat rate below ₹5,000).",
  },
  {
    number: "02",
    title: "3–5 Business Day Delivery",
    detail:
      "Every confirmed order is scheduled for standard insured delivery within 3–5 business days with status tracking in My Orders.",
  },
  {
    number: "03",
    title: "Flexible Payment Options",
    detail:
      "Pay securely via UPI, Credit/Debit Cards, or Net Banking through Razorpay, or choose Cash on Delivery (COD).",
  },
  {
    number: "04",
    title: "Instant Tax Invoices",
    detail:
      "Download your official ATELIER PDF invoice anytime from Order Confirmation, My Orders, and confirmation emails.",
  },
] as const;

export function ShoppingBenefits() {
  return (
    <section className="border-b border-hairline bg-surface py-16 lg:py-20">
      <div className="mx-auto max-w-7xl px-6 lg:px-10">
        <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {SHOPPING_BENEFITS.map((benefit) => (
            <div
              key={benefit.number}
              className="border border-hairline bg-background p-6"
            >
              <span className="font-serif text-sm italic text-burgundy">
                {benefit.number}
              </span>
              <h3 className="mt-3 font-serif text-xl font-normal text-foreground">
                {benefit.title}
              </h3>
              <p className="mt-2.5 text-xs leading-relaxed text-muted-brown">
                {benefit.detail}
              </p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
