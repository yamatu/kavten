export interface SitePageDefault {
  pageKey: string;
  title: string;
  summary: string;
  metaDescription: string;
  metaKeywords: string;
  content: string;
}

export const sitePageDefaults: SitePageDefault[] = [
  { pageKey: 'privacy', title: 'Privacy Policy', summary: 'How Kavten collects, uses, and protects personal information.', metaDescription: 'Learn how Kavten protects personal information and handles data for customers purchasing model engines and parts.', metaKeywords: 'privacy policy, data protection, Kavten', content: `## Information We Collect

We collect information you provide when placing an order, requesting a quote, contacting support, creating an account, or subscribing to updates. This may include your name, company, email address, phone number, billing and shipping details, and order information.

## How We Use Information

- Process orders, payments, shipping, and customer service requests
- Respond to product, compatibility, and technical support questions
- Improve website security, performance, and customer experience
- Send service updates or marketing messages when permitted

## Data Sharing

We share information only with service providers needed to operate our business, such as payment processors, shipping carriers, hosting providers, and email services. We do not sell personal information.

## Data Security and Retention

We use reasonable technical and organizational safeguards. Information is retained only as long as needed for business, legal, tax, fraud-prevention, and support purposes.

## Your Choices

You may request access, correction, or deletion of personal information where applicable. You may unsubscribe from marketing messages at any time.

## Contact

For privacy questions, contact [flora@kavten.com](mailto:flora@kavten.com).` },
  { pageKey: 'terms', title: 'Terms of Service', summary: 'Terms that apply when using the Kavten website and purchasing products.', metaDescription: 'Read Kavten terms for orders, payment, shipping, returns, warranties, website use, and model engine parts purchases.', metaKeywords: 'terms of service, Kavten purchase policy', content: `## Acceptance of Terms

By using this website or purchasing from Kavten, you agree to these terms. Product quotations, invoices, and separately agreed written terms may also apply.

## Products and Availability

Product descriptions and compatibility information are provided in good faith. Availability, condition, lead time, and specifications should be confirmed before purchase when they are critical to your application.

## Pricing and Payment

Prices may change before an order is confirmed. Shipping, taxes, duties, and customs charges are excluded unless stated otherwise. Payment must follow the terms shown on the accepted quotation or invoice.

## Shipping and Delivery

Delivery dates are estimates unless expressly guaranteed in writing. Risk transfers according to the shipping terms on the order documents.

## Returns and Warranty

Returns require prior authorization and are subject to the published returns and warranty policies. Special-order, configured, used, or opened items may have additional restrictions.

## Limitation of Liability

To the extent permitted by law, liability is limited to the amount paid for the affected product. Kavten is not responsible for indirect or consequential loss or improper operation.

## Contact

Questions may be sent to [flora@kavten.com](mailto:flora@kavten.com).` },
  { pageKey: 'warranty-policy', title: 'Warranty Policy', summary: 'Coverage, exclusions, and claims process for products supplied by Kavten.', metaDescription: 'Review warranty coverage, exclusions, and the claims process for Kavten model engines and spare parts.', metaKeywords: 'warranty policy, model engine warranty, engine parts claim', content: `## Coverage

- Standard coverage is 12 months (1 year) unless the quotation or product page states otherwise
- Coverage applies to verified manufacturing defects under normal hobby operation
- Replacement parts, repair, or another appropriate remedy is determined after review

Warranty coverage depends on the product condition, manufacturer, and order terms.

## Exclusions

- Incorrect assembly, fuel mixture, wiring, storage, or operation
- Physical damage, crash impact, contamination, moisture, or overheating
- Unauthorized modification or improper disassembly
- Normal wear on consumables such as gaskets, spark plugs, glow plugs, belts, or tires

## Claims Process

1. Contact us with your order number and product SKU.
2. Provide a clear description plus photos or short video where possible.
3. Follow the issued return and packaging instructions.
4. We inspect the item and confirm the available remedy.

Do not return an item until return instructions are issued. See our [Returns & Refunds Policy](/returns) for return eligibility and refund terms.

## Contact

Email [flora@kavten.com](mailto:flora@kavten.com) for warranty support.` },
  { pageKey: 'shipping-policy', title: 'Shipping Policy', summary: 'Shipping destinations, handling times, carriers, tracking, and customs information.', metaDescription: 'Shipping policy for Kavten orders, including handling, worldwide delivery, tracking, packaging, duties, and customs.', metaKeywords: 'shipping policy, model engine delivery, worldwide parts shipping', content: `## Handling Times

In-stock items are normally dispatched within 1-2 days after payment and order verification, with an estimated transit time of 4-5 DAYS. Lead times for backordered or special-order products are confirmed separately.

## Destinations and Carriers

We ship worldwide using established express and freight carriers such as DHL, FedEx, and UPS, selected according to destination, package size, and urgency. Tracking details are provided when available.

## Packaging

Model engines, RC models, assembly kits, and electronic components are packed with protective foam and export cartons. Customers should report visible transit damage promptly and retain the original packaging.

## Duties and Customs

Unless otherwise agreed, import duties, taxes, brokerage charges, and customs requirements are the recipient's responsibility.` },
  { pageKey: 'returns', title: 'Returns & Refunds Policy', summary: '30-day no-reason returns: send back any eligible item within 30 days of delivery for a refund.', metaDescription: 'Kavten offers 30-day no-reason returns on model engines, RC models and kits. How to start a return, eligibility, return shipping and refunds.', metaKeywords: 'returns policy, 30 day returns, model engine return, refund policy', content: `## 30-Day No-Reason Returns

Changed your mind? You can return an eligible item within **30 days of delivery** for a refund of the product price. No reason is required.

## How to Start a Return

1. Email [flora@kavten.com](mailto:flora@kavten.com) with your order number, the item (SKU) and whether it is a change-of-mind return or a problem with the product.
2. We reply with the return address and instructions. Please do not ship an item back before you receive them, so the parcel can be matched to your order.
3. Pack the item securely and send it with a tracked service. Keep the tracking number until the refund is complete.

## Eligibility

- The return is requested within 30 days of the delivery date shown in tracking.
- The item is in new, resalable condition: complete with all parts, accessories, manuals and the original packaging. Opening the box to inspect the item is fine.
- Engines that have been fueled or run, kits that have been assembled, and custom or special-order items cannot be returned for change of mind. If they are defective or not as described, they are covered by our [warranty](/warranty) instead.

## Return Shipping

- **Change of mind:** the buyer pays the return shipping.
- **Defective, damaged in transit, or wrong item:** Kavten covers the return shipping or sends a replacement part at no cost.

## Refunds

- Refunds are issued to the original payment method after the returned item arrives and passes inspection.
- For change-of-mind returns, the original shipping charge is not refunded.
- Import duties and taxes collected by customs are not refunded by Kavten; you may be able to reclaim them from your local customs authority.

## Damaged on Arrival

If a parcel arrives damaged, take photos of the box and the item before unpacking further and contact us within 7 days of delivery so we can open a claim with the carrier.` },
  { pageKey: 'technical-support', title: 'Technical Support', summary: 'Model selection, compatibility, assembly, and running support.', metaDescription: 'Get product selection, compatibility, assembly, and running support for model engines, RC vehicles, and parts.', metaKeywords: 'technical support, model engine troubleshooting, engine parts support', content: `## How We Help

- Model selection and spare part matching
- Fitment and specification verification
- Fuel, ignition, and initial break-in guidance
- Remote review of fault descriptions, photos, and short video

## Before Contacting Support

Prepare the product SKU, model name, power or fuel type, order number, and a brief description or video of the issue.

## Contact

Email [flora@kavten.com](mailto:flora@kavten.com) or call [+86 13301553506](tel:+8613301553506).` },
];

export function getSitePageDefault(pageKey: string) {
  return sitePageDefaults.find((page) => page.pageKey === pageKey);
}
