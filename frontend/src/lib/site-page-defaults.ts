export interface SitePageDefault {
  pageKey: string;
  title: string;
  summary: string;
  metaDescription: string;
  metaKeywords: string;
  content: string;
}

export const sitePageDefaults: SitePageDefault[] = [
  {
    pageKey: 'shipping-policy',
    title: 'Shipping & Delivery',
    summary: 'Worldwide tracked delivery from our China warehouse, processing times, regional delivery estimates, and customs information.',
    metaDescription: 'Kavten worldwide shipping & delivery times for working model engines, 3D metal kits, RC vehicles, and spare parts.',
    metaKeywords: 'shipping policy, delivery time, model engine worldwide shipping, Kavten tracking',
    content: `## Shipping Method & Delivery Time

1. After placing an order on Kavten.com, you will receive an **order confirmation email** summarizing your items. Once your parcel ships, we send a second email containing your **tracking number and carrier details**.
2. **Total Delivery Time = Processing Time + Shipping Time**

- **Processing Time (1–3 Business Days):** The time required to prepare your order at our warehouse in mainland China—including pre-shipment quality inspection, parts verification, protective foam packing, and export labeling. Custom or pre-order kits may require extra handling time, which is noted on the product page.
- **Shipping Time:** The transit time from our warehouse to your destination address via tracked international shipping.

> Need to check an existing parcel? Visit our [Track Order](/track-order) page anytime using your Order Number or Tracking Number.

## Expected Delivery Time by Region

Delivery times below are realistic business-day estimates after dispatch. Peak holiday periods, severe weather, or local customs inspections may occasionally add a few extra days.

| Destination Region | Estimated Delivery Time |
| --- | --- |
| United States, Canada, United Kingdom, Germany, France, Spain, Italy, Australia, Japan, South Korea, Singapore, Malaysia, Thailand, Philippines, Vietnam, Hong Kong, Taiwan | 3–14 Business Days |
| Netherlands, Belgium, Luxembourg, South Africa | 5–15 Business Days |
| Austria, Bulgaria, Croatia, Cyprus, Czech Republic, Denmark, Estonia, Finland, Greece, Hungary, Ireland, Latvia, Lithuania, Malta, New Zealand, Poland, Portugal, Romania, Slovakia, Slovenia, Sweden, Switzerland | 7–14 Business Days |
| Brazil, Mexico, Colombia, Peru, Chile, Argentina | 7–21 Business Days |
| Other Countries & Remote Areas | Up to 30 Days |

## Shipping Rates & Express Options

- **Standard Tracked Shipping:** Shipping costs (including any eligible free-shipping thresholds or promotions) are calculated transparently at checkout based on destination and package weight.
- **Express Shipping:** Need your build urgently? Express courier options are available at checkout for most destinations at an additional fee. Please note that express shipments may be more likely to undergo formal customs inspection and incur local import duties.
- **Carrier Selection:** To ensure reliable delivery of metal engine kits and accessories, our fulfillment team selects the most stable tracked international carrier available for your route.

## Protective Packaging & Fuel Safety

- Every working engine, Stirling model, and 3D metal kit is packed with **protective foam inserts and export-grade cartons** to survive international transit.
- In compliance with international air-transport regulations, **flammable fuel (nitro, gasoline, methanol, alcohol) is never included** in engine shipments. Please source hobby fuel locally.
- If a parcel arrives visibly damaged, photograph the outer carton and contents within **7 days of delivery** and email [service@kavten.com](mailto:service@kavten.com).

## Customs, Duties & Address Accuracy

- International orders may be subject to local import duties, VAT, or customs brokerage fees assessed by your country's customs authority. These charges are the **recipient's responsibility**.
- Please double-check your shipping address and phone number before checkout. If a parcel is returned to us due to an incorrect or undeliverable address, we will contact you upon return to arrange re-delivery (re-shipping postage may apply).

## Shipping Questions

Contact our support team anytime at [service@kavten.com](mailto:service@kavten.com) or WhatsApp [+86 193 0621 0855](https://wa.me/8619306210855).`,
  },
  {
    pageKey: 'returns',
    title: 'Returns & Refunds Policy',
    summary: '30-day return and exchange guidelines, RMA authorization steps, eligibility rules, and refund timelines for Kavten orders.',
    metaDescription: 'Read Kavten 30-day return policy, RMA authorization steps, eligibility criteria, return postage rules, and 1–3 business day refund processing.',
    metaKeywords: 'return policy, refund policy, RMA, model engine return, Kavten',
    content: `## General Policy

This Return & Refund Policy applies to products purchased directly from **Kavten.com**. **All returns require prior Return Merchandise Authorization (RMA)** from our support team before shipping any item back.

## Eligible Returns (Within 30 Days of Delivery)

Items may be returned for a refund or exchange within **30 days of receiving your parcel** if they meet one of the following criteria:

- Faulty items that arrived damaged, broken, or defective upon delivery (please notify us within **7 days** of receipt with photos/video).
- Items received in the wrong model, version, or color compared to your order.
- Unused, unassembled, and unfueled items in their **original intact packaging** with all accessories, manuals, and parts included that did not meet your expectations.

## Non-Returnable Conditions

Products falling under the following conditions are **not eligible** for return and will be sent back at the sender's expense if shipped without approval:

- Orders received more than **30 days** ago (or parcels arriving back more than 1 month after RMA approval / 2 months after original receipt).
- Any product not purchased directly from Kavten.com.
- Items missing original retail box, foam inserts, manuals, tools, cables, spare fasteners, or accessories.
- Products with missing, damaged, or altered serial plates or packaging codes.
- Engines that have been fueled, fired, modified, or disassembled, kits that have been partially or fully assembled, or items showing physical/crash damage caused by improper use.
- Return parcels lost in transit without a valid tracking number (we strongly recommend a tracked shipping method for all returns).

## Return Postage & Refund Timing

- **Return Shipping Cost:** For preference / change-of-mind returns, the buyer is responsible for all return postage. For verified defective-on-arrival or wrong items shipped by us, please contact us first—we will arrange a replacement part or discuss return postage based on the actual case.
- **Return Window:** Once RMA is approved, please ship the item back promptly so it reaches our warehouse within **1 month**.
- **Refund Processing:** Refunds or replacements are processed within **1–3 business days** after our warehouse receives and inspects the returned parcel. Refunds are always issued back to your **original payment method** (PayPal or credit/debit card). Original outbound shipping fees and local customs duties are non-refundable.

## 3-Step RMA Return Process

1. **Request RMA Authorization:** Email [service@kavten.com](mailto:service@kavten.com) (or message WhatsApp [+86 193 0621 0855](https://wa.me/8619306210855)) with your **Order Number, Product SKU, reason for return, clear photos or short video**, and whether you prefer a replacement or refund.
2. **Ship with Tracking:** Once our team approves your RMA and sends the designated return warehouse address, pack the item securely in its original box with all accessories. Send us the **return tracking number** as soon as you ship. Kavten cannot take responsibility for untracked or lost return shipments.
3. **Inspection & Refund / Replacement:** Within **1–3 business days** of receiving and inspecting your return, we will dispatch your replacement or process your refund to the original payment method and notify you by email.

> Have a defective part on an engine you already started building? Often we can ship a replacement spare part directly without making you return the entire engine—see our [Warranty Policy](/warranty-policy).`,
  },
  {
    pageKey: 'warranty-policy',
    title: 'Warranty Policy',
    summary: 'Product warranty coverage, 7-day arrival inspection, RMA claim procedures, and practical exclusions for working model engines and kits.',
    metaDescription: 'Kavten product warranty coverage, 7-day inspection window, photo/video RMA claim procedure, and exclusions for model engines and DIY kits.',
    metaKeywords: 'warranty policy, model engine warranty, RMA claim, replacement parts, Kavten',
    content: `## Product Warranty Overview

If a product you purchased from **Kavten.com** develops a verified manufacturing or quality issue within its warranty period, you may request a **Return Merchandise Authorization (RMA)** or replacement part evaluation. All warranty returns are activated only after receiving RMA approval from our support team.

> **Important Inspection Note:** Please inspect all items and verify part completeness within **7 days of delivery**. The warranty period begins on the **date the parcel is delivered** according to carrier tracking.

## Warranty Claim Procedure

1. **Send Evidence with Your Claim:** Contact [service@kavten.com](mailto:service@kavten.com) or WhatsApp [+86 193 0621 0855](https://wa.me/8619306210855) with your **Order Number, Product SKU, a short description of the problem, and clear photos or a short video** showing the issue.
2. **24-Hour Support Response:** Our technical support team will review your photos/video and reply within **24 hours** (business days) with troubleshooting steps, replacement part confirmation, or RMA instructions.
3. **Resolution & Return Shipping:** For many mechanical kit issues (such as a missing screw, damaged gasket, or faulty accessory), we prioritize sending the **exact replacement spare part** so you don't have to ship the entire engine back. If a full unit return is required under warranty, return shipping fee responsibility depends on the actual condition and case verified during RMA review.

## What Is Covered

- Verified factory machining defects, faulty castings, or missing parts reported within the inspection window.
- Electronic components (such as starter motors, ignition modules, or battery packs) that arrive dead-on-arrival (DOA).
- Incorrect model or version shipped in error.

## What Is Not Covered

Working miniature engines and precision DIY kits require proper assembly, lubrication, and fuel handling. Warranty does not cover:

- Normal wear-and-tear consumables including spark plugs, glow plugs, O-rings, gaskets, drive belts, pull-start cords, and tires.
- Damage caused by improper assembly, over-tightened fasteners, incorrect fuel/oil mix, lack of lubrication, overheating, or water/coolant neglect.
- Physical impact, RC crash damage, corrosion/moisture exposure, or unauthorized structural modification.
- Products purchased outside Kavten.com or returned without prior RMA authorization.

## Need Technical or Warranty Help?

- **Email:** [sales@kavten.com](mailto:sales@kavten.com)
- **WhatsApp / Phone:** [+86 193 0621 0855](https://wa.me/8619306210855)
- **Community Troubleshooting:** Ask fellow builders in our [Model Engine Forum](/forum) for carb tuning, timing, and assembly tips.
- For change-of-mind returns and refund timelines, see our [Returns & Refunds Policy](/returns).`,
  },
  {
    pageKey: 'privacy',
    title: 'Privacy Policy',
    summary: 'How Kavten collects, safeguards, and uses your personal information when you browse, shop, or participate in our community.',
    metaDescription: 'Read Kavten Privacy Policy covering order data, PayPal and card security, encrypted accounts, community profiles, and your privacy rights.',
    metaKeywords: 'privacy policy, personal data protection, Kavten',
    content: `## Our Commitment to Your Privacy

Thank you for visiting **Kavten.com**. We take practical precautions to protect your personal information both online and offline. Access to personal data is restricted strictly to authorized team members who need it to fulfill orders or provide customer support.

**Kavten is the sole owner of information collected on this website. We never sell, rent, or trade your personal information to outside parties.**

## Information We Collect

Depending on how you interact with Kavten.com, we may collect:

- **When Browsing:** IP address, browser type, operating system, device type, and requested URLs for site performance, security, and fraud prevention.
- **When Creating an Account or Posting in the Forum:** Email address, encrypted password (our staff cannot view your password), chosen display name, optional bio/avatar, and forum posts or verified product reviews you submit.
- **When Placing an Order:** Full name, checkout email, phone number, billing and shipping address, order items, and payment confirmation details from PayPal or our card payment processor (we do not store full raw credit card numbers on our servers).
- **When Contacting Support or Business Inquiries:** Details you share via our contact form, email, or WhatsApp—such as order numbers, photos/videos of a build issue, or wholesale/distributor inquiry details.

## How We Use Your Information

- Process orders, verify payments, dispatch tracked international shipments, and send order confirmation & tracking emails.
- Verify real purchases for our **Verified Buyer** product reviews and respond to warranty, RMA, or technical support requests.
- Maintain website security, prevent spam or fraudulent transactions, and improve our storefront experience.
- Send optional product updates or promotions **only if you have opted in**—you may unsubscribe or opt out at any time.

## Third-Party Services & External Links

To operate our store, necessary fulfillment data is shared only with trusted service providers (such as payment processors, international shipping carriers, cloud hosting, and transactional email services). Our site also includes external links (for example, carrier tracking sites like 17TRACK or embedded YouTube build videos). Kavten is not responsible for the privacy practices of external websites; we encourage you to review their privacy policies separately.

## Data Retention & Your Rights

We retain order and account records only as long as necessary for order fulfillment, warranty support, accounting, and legal compliance. You may request access to, correction of, or deletion of your personal account data at any time.

## Policy Updates & Contact

If we make material updates to this Privacy Policy, we will post the revised version on this page. For any privacy questions or data deletion requests, please email [sales@kavten.com](mailto:sales@kavten.com) or message us on WhatsApp at [+86 193 0621 0855](https://wa.me/8619306210855).`,
  },
  {
    pageKey: 'terms',
    title: 'Terms of Service',
    summary: 'Terms and conditions governing website use, orders, payments, safety responsibilities, community content, and liability on Kavten.com.',
    metaDescription: 'Review Kavten Terms of Service including online store terms, 16+ mechanical safety notice, payments, shipping, customs, returns, and user content rules.',
    metaKeywords: 'terms of service, user agreement, model engine safety, Kavten',
    content: `## 1. Overview & Acceptance of Terms

Welcome to **Kavten.com**. By accessing this website, creating an account, posting in the Model Engine Forum, or placing an order, you agree to be bound by these Terms of Service and our referenced policies ([Shipping & Delivery](/shipping-policy), [Returns & Refunds](/returns), [Warranty Policy](/warranty-policy), and [Privacy Policy](/privacy)).

## 2. Age & Mechanical Safety Responsibility

- Many Kavten products are **working miniature internal combustion engines, live steam models, Stirling heat engines, high-speed RC vehicles, and precision metal assembly kits** containing small parts, sharp machined edges, rotating flywheels, hot surfaces, or combustible fuel requirements.
- Unless stated otherwise on the product page, working engines and DIY assembly kits are intended for hobbyists **aged 16 and above** (or younger builders only under direct, continuous adult supervision).
- Buyers are solely responsible for safe operation, proper ventilation, eye protection, fuel handling, heat precautions, and compliance with local hobby/RC regulations.

## 3. Products, Descriptions & Typographical Errors

- We work hard to ensure product photos, specifications, dimensions, and pricing are accurate. However, minor variations in anodized color shade, packaging updates, or factory revisions may occur without prior notice.
- In the event of an obvious typographical error in price or availability, Kavten reserves the right to cancel or correct an unshipped order and issue a full refund for any amount paid.

## 4. Orders & Payments

- All orders are subject to payment verification and inventory availability. We accept secure checkout via **PayPal** and supported **credit/debit cards** in USD (or the currency displayed at checkout).
- If you need to cancel or modify an order before it ships, contact [service@kavten.com](mailto:service@kavten.com) immediately with your Order Number. Once a parcel has been handed to the carrier, cancellation is no longer possible and our standard [Returns & Refunds Policy](/returns) applies.

## 5. Shipping, Delivery & Customs

- Orders ship from our warehouse with tracked delivery. Stated delivery windows are good-faith estimates and may vary due to carrier congestion or customs clearance.
- Recipient customers are responsible for any import duties, VAT, taxes, or customs fees levied by their destination country.

## 6. Returns, Exchanges & Warranty

- All returns require prior **RMA approval** and are governed by our [Returns & Refunds Policy](/returns) and [Warranty Policy](/warranty-policy).

## 7. Community Forum & Product Reviews

- By posting topics, replies, photos, or product reviews on Kavten.com, you confirm that your content is truthful, original, and free of spam, harassment, malware, or copyright infringement.
- Product reviews are restricted to verified buyers. Kavten reserves the right to moderate, hide, or remove content that violates our community guidelines or applicable law.

## 8. Intellectual Property

- All original text, storefront branding, logos, layout designs, and custom photography published by Kavten are protected by intellectual property laws and may not be reproduced commercially without written permission. Brand names such as TOYAN, TECHING, CISON, ENJOMOR, RETROL, and SEMTO belong to their respective manufacturers.

## 9. Disclaimer & Limitation of Liability

- To the fullest extent permitted by applicable law, Kavten's total liability for any claim arising out of a product purchase is limited to the actual purchase price paid for the affected product. Kavten is not liable for indirect, incidental, or consequential damages resulting from improper assembly, misuse, or unauthorized modification.

## 10. Changes & Contact

We may update these Terms of Service from time to time by posting the latest version here. Questions regarding these Terms can be sent to [sales@kavten.com](mailto:sales@kavten.com) or WhatsApp [+86 193 0621 0855](https://wa.me/8619306210855).`,
  },
  {
    pageKey: 'technical-support',
    title: 'Technical Support',
    summary: 'Assembly guidance, fuel & break-in tips, spare part matching, and troubleshooting support for Kavten builders.',
    metaDescription: 'Get model engine assembly, carb tuning, compatibility, and spare parts support from Kavten.',
    metaKeywords: 'technical support, model engine troubleshooting, engine spare parts, Kavten',
    content: `## How Our Team Helps

- Engine selection and beginner vs. advanced kit recommendations
- Spare part compatibility and replacement part matching
- Fuel blend, glow/spark plug, cooling loop, and break-in guidance
- Remote troubleshooting from your photos or short startup videos

## Before Contacting Support

To help us diagnose faster, please include your **Order Number (if applicable), Product SKU, power/fuel type, and clear photos or a short video** of the issue.

## Support Channels

- **After-Sales & Support Email:** [service@kavten.com](mailto:service@kavten.com) (shipping, warranty, RMA, technical help)
- **Pre-Sales & Wholesale Email:** [sales@kavten.com](mailto:sales@kavten.com) (quotes, bulk/STEM orders)
- **WhatsApp / Phone:** [+86 193 0621 0855](https://wa.me/8619306210855)
- **Community Forum:** Post your build question in our [Model Engine Forum](/forum) to get advice from both Kavten staff and fellow builders.`,
  },
];

export function getSitePageDefault(pageKey: string) {
  return sitePageDefaults.find((page) => page.pageKey === pageKey);
}
