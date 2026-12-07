import type { CommercePolicySetting } from '@/types';
import {
  commercePolicyHandlingText,
  commercePolicyReturnWindowText,
  commercePolicyTransitText,
} from '@/lib/commerce-policy';

export interface FaqEntry {
  question: string;
  answer: string;
}

export type FaqCategoryKey = 'shipping' | 'payment' | 'returns' | 'engines';

export interface CategorizedFaqEntry extends FaqEntry {
  id: string;
  category: FaqCategoryKey;
  linkHref?: string;
  linkLabel?: string;
}

export interface FaqCategoryMeta {
  key: FaqCategoryKey;
  label: string;
  description: string;
}

export const FAQ_CATEGORIES: FaqCategoryMeta[] = [
  {
    key: 'shipping',
    label: 'Shipping & Delivery',
    description: 'Worldwide dispatch, delivery estimates, tracking, and customs.',
  },
  {
    key: 'payment',
    label: 'Payment & Orders',
    description: 'PayPal & card checkout, cancellations, security, and address changes.',
  },
  {
    key: 'returns',
    label: 'Returns & Warranty',
    description: '30-day RMA returns, 7-day inspection, replacement parts, and refunds.',
  },
  {
    key: 'engines',
    label: 'Engines & Tech Help',
    description: 'Beginner picks, fuel safety, spare parts, and builder support.',
  },
];

export function buildCategorizedFaqs(policy?: CommercePolicySetting): CategorizedFaqEntry[] {
  const handling = commercePolicyHandlingText(policy);
  const transit = commercePolicyTransitText(policy);
  const returnWindow = commercePolicyReturnWindowText(policy);

  return [
    // Shipping & Delivery
    {
      id: 'ship-worldwide',
      category: 'shipping',
      question: 'Do you ship worldwide?',
      answer:
        'Yes, Kavten ships worldwide to the United States, Canada, United Kingdom, Europe, Australia, Japan, Southeast Asia, South America, and most other countries with tracked delivery.',
      linkHref: '/shipping-policy',
      linkLabel: 'View full Shipping & Delivery table →',
    },
    {
      id: 'ship-from',
      category: 'shipping',
      question: 'Where do you ship orders from?',
      answer:
        'Orders are inspected, foam-packed, and dispatched directly from our fulfillment warehouse in mainland China.',
    },
    {
      id: 'ship-time',
      category: 'shipping',
      question: 'How long does processing and delivery take?',
      answer: `In-stock items normally process within ${handling}. Standard tracked international delivery takes approximately ${transit} to major destinations (US, UK, Canada, EU, Australia, Japan), 5–15 business days to Benelux & South Africa, 7–21 business days to South America, and up to 30 days for remote regions.`,
      linkHref: '/shipping-policy',
      linkLabel: 'See regional delivery estimates →',
    },
    {
      id: 'ship-cost',
      category: 'shipping',
      question: 'How much is shipping, and is express shipping available?',
      answer:
        'Shipping costs (and any applicable free-shipping promotions) are calculated transparently at checkout based on destination and package weight. Express courier options are available at checkout for urgent orders, though express parcels may be subject to stricter local customs inspections and duties.',
    },
    {
      id: 'ship-track',
      category: 'shipping',
      question: 'How do I track my package?',
      answer:
        'As soon as your order ships, we email you a tracking number. You can check order status anytime on our Track Order page using your Order Number or Tracking Number, or follow carrier scans directly on 17TRACK. Need help checking a shipment? Email service@kavten.com or WhatsApp +86 193 0621 0855.',
      linkHref: '/track-order',
      linkLabel: 'Track your order now →',
    },

    // Payment & Orders
    {
      id: 'pay-methods',
      category: 'payment',
      question: 'What payment methods do you accept?',
      answer:
        'We accept PayPal as well as major credit and debit cards (Visa, MasterCard, American Express) through encrypted checkout.',
    },
    {
      id: 'pay-declined',
      category: 'payment',
      question: 'My card payment was declined — what should I do?',
      answer:
        'International hobby purchases are occasionally flagged by a bank’s automated fraud filter. Please verify your billing details or approve the transaction with your card issuer—or select PayPal at checkout for a fast alternative. If you still run into trouble, contact sales@kavten.com.',
    },
    {
      id: 'pay-cancel',
      category: 'payment',
      question: 'Can I cancel or change my order?',
      answer:
        'Yes—if your order has not shipped yet, email service@kavten.com or message WhatsApp +86 193 0621 0855 immediately with your Order Number. We will cancel it and issue a full refund. Once a parcel has been dispatched, cancellation is no longer possible and our 30-day Return Policy applies.',
    },
    {
      id: 'pay-security',
      category: 'payment',
      question: 'Is my payment and personal information secure?',
      answer:
        'Yes. Kavten uses HTTPS encryption across the entire store, passwords are stored in encrypted hash form, and card/PayPal transactions are handled directly by certified payment processors. We never sell or rent customer information.',
      linkHref: '/privacy',
      linkLabel: 'Read our Privacy Policy →',
    },
    {
      id: 'pay-address',
      category: 'payment',
      question: 'What happens if I entered the wrong shipping address?',
      answer:
        'Contact us immediately before dispatch so we can update it. If the parcel has already shipped and fails delivery due to an incorrect address, the carrier will return it to our warehouse; once it arrives back, we will contact you for an updated address and arrange re-delivery (re-shipping postage may apply).',
    },

    // Returns & Warranty
    {
      id: 'ret-eligible',
      category: 'returns',
      question: 'What items are eligible for return or exchange?',
      answer: `We accept returns or exchanges within ${returnWindow} of delivery for faulty/damaged-on-arrival items, wrong items received, or unused, unassembled, unfueled items in their original intact packaging with all manuals and accessories included. All returns require prior RMA authorization.`,
      linkHref: '/returns',
      linkLabel: 'Read full Return Policy →',
    },
    {
      id: 'ret-how',
      category: 'returns',
      question: 'How do I start a return or warranty claim (RMA)?',
      answer:
        'Email service@kavten.com or message WhatsApp +86 193 0621 0855 with your Order Number, Product SKU, a brief explanation, and clear photos or a short video showing the issue. Our team responds within 24 hours on business days with either a replacement spare part solution or official RMA return instructions.',
      linkHref: '/warranty-policy',
      linkLabel: 'Read Warranty Policy →',
    },
    {
      id: 'ret-refund-time',
      category: 'returns',
      question: 'How long do refunds take, and how will I be refunded?',
      answer:
        'Once your returned parcel arrives at our warehouse and passes inspection, refunds are processed within 1–3 business days directly back to your original payment method (PayPal or credit/debit card).',
    },

    // Engines & Tech Help
    {
      id: 'eng-real',
      category: 'engines',
      question: 'Do Kavten model engines actually run, and is fuel included?',
      answer:
        'Yes! Gas and nitro engines run on real fuel, Stirling engines run on heat from a burner or hot water, steam engines run on live steam, and electric full-metal kits (like TECHING) run via built-in motors. Due to international air-transport safety rules, flammable fuel (nitro, gasoline, alcohol) is never included—please buy hobby fuel locally.',
    },
    {
      id: 'eng-beginner',
      category: 'engines',
      question: 'Which model engine is best for a beginner?',
      answer:
        'If it is your very first build, electric full-metal DIY kits (such as TECHING V8 / L4 kits) or assembled Stirling engines are clean, indoor-friendly, and great for learning mechanical timing. Working nitro and gasoline engines (such as TOYAN or CISON) are best suited for builders aged 16+ who enjoy mechanical tuning and outdoor/bench running.',
      linkHref: '/forum',
      linkLabel: 'Ask fellow builders in our Forum →',
    },
    {
      id: 'eng-parts',
      category: 'engines',
      question: 'Can I buy replacement parts, starters, or bulk/educational kits?',
      answer:
        'Yes. We stock genuine spare parts, glow plugs, ignition modules, starters, cooling kits, and accessories across our Parts & Accessories catalog. For hard-to-find replacement parts, school STEM orders, or wholesale inquiries, email sales@kavten.com with the SKU and quantity.',
      linkHref: '/contact',
      linkLabel: 'Contact our team →',
    },
  ];
}

/**
 * Single source for JSON-LD FAQPage structured data and storefront FAQ helpers.
 */
export function buildHomeFaqEntries(
  locale: string,
  policy?: CommercePolicySetting,
): FaqEntry[] {
  const categorized = buildCategorizedFaqs(policy);
  if (locale === 'zh') {
    const handling = commercePolicyHandlingText(policy);
    const transit = commercePolicyTransitText(policy);
    const returnWindow = commercePolicyReturnWindowText(policy);
    return [
      {
        question: '你们支持全球配送吗？多久能送到？',
        answer: `支持全球配送，订单由中国大陆仓库质检打包后发出。常规备货时间 ${handling}，欧美日澳等主要国家预计 ${transit} 送达，全程提供物流单号追踪。`,
      },
      {
        question: '退换货和质保政策是什么？',
        answer: `收货后请于 7 天内检查商品成色与配件完整性；未使用且保持原包装完整的商品支持收货起 ${returnWindow} 内申请 RMA 退换货。质保及退货均需先联系 service@kavten.com 或 WhatsApp +86 193 0621 0855 获取 RMA 授权。`,
      },
      {
        question: '这些模型发动机真的能运转吗？会附带燃油吗？',
        answer:
          '是的！燃油/甲醇发动机可真实点火运转，斯特林发动机靠热源驱动，蒸汽机靠蒸汽运转，TECHING 等全金属电动套件内置电机驱动。受国际航空安全规定限制，包裹不含任何易燃燃油或酒精，需在当地自行购买。',
      },
      {
        question: '如何查询订单物流或获取技术支持？',
        answer:
          '发货后您会收到含单号的邮件，也可以在网站「Track Order」页面输入订单号或物流单号查询。装机、调油或配件咨询可发送邮件至 sales@kavten.com、联系 WhatsApp +86 193 0621 0855，或直接在 Model Engine Forum 社区发帖交流。',
      },
    ];
  }

  return categorized.map(({ question, answer }) => ({ question, answer }));
}
