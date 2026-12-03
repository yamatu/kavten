import type { PublicLocale } from './config';

export type RepairStepCopy = {
  title: string;
  description: string;
};

export type RepairPageCopy = {
  kicker: string;
  title: string;
  description: string;
  beforeSubmit: string;
  informationTitle: string;
  checklist: string[];
  reviewTitle: string;
  reviewDescription: string;
  quoteTitle: string;
  quoteDescription: string;
  quoteButton: string;
  formTitle: string;
  formDescription: string;
  modelLabel: string;
  modelPlaceholder: string;
  quantityLabel: string;
  priorityLabel: string;
  standardPriority: string;
  stoppedPriority: string;
  maintenancePriority: string;
  faultLabel: string;
  faultPlaceholder: string;
  submitNote: string;
  submitButton: string;
  submittingButton: string;
  processKicker: string;
  processTitle: string;
  stepLabel: string;
  steps: RepairStepCopy[];
};

const englishCopy: RepairPageCopy = {
  kicker: 'Parts & setup support',
  title: 'Model Engine & RC Support Request',
  description: 'Send the model name, SKU, and issue details for your working model engine, Stirling or steam kit, RC vehicle, or replacement part. Our team will review spare-part options and troubleshooting steps.',
  beforeSubmit: 'Before you submit',
  informationTitle: 'Information that speeds up support',
  checklist: [
    'Exact brand, model name, and product SKU',
    'Description of the symptom, misfire, or missing hardware',
    'Fuel, battery, or power supply being used',
    'Clear photos or a short video of the engine or assembly',
    'Order number (if purchased from Kavten)',
  ],
  reviewTitle: 'Free initial check',
  reviewDescription: 'Our hobbyist team reviews your photos and symptoms to recommend adjustments, compatible replacement spares (starters, plugs, gaskets, CDI modules, clutches), or warranty options.',
  quoteTitle: 'Looking for spare parts?',
  quoteDescription: 'Send the engine or RC model name and the part you need. We can check compatible spares in stock and worldwide shipping options.',
  quoteButton: 'Ask About Parts',
  formTitle: 'Submit a Support Request',
  formDescription: 'Required fields help us identify your model and prepare a helpful first response.',
  modelLabel: 'Model / SKU',
  modelPlaceholder: 'e.g. TOYAN FS-V800G or SKU',
  quantityLabel: 'Quantity',
  priorityLabel: 'Urgency',
  standardPriority: 'General troubleshooting',
  stoppedPriority: 'Missing / damaged part',
  maintenancePriority: 'Routine rebuild / spares',
  faultLabel: 'Issue details and setup context',
  faultPlaceholder: 'Fuel or battery used, symptoms during startup or running, any adjustments tried, and parts needed.',
  submitNote: 'After submitting, reply to our confirmation email with clear photos or a short clip showing the engine or assembly.',
  submitButton: 'Send Support Request',
  submittingButton: 'Sending request...',
  processKicker: 'Clear next steps',
  processTitle: 'How Support Works',
  stepLabel: 'STEP',
  steps: [
    { title: 'Share model details', description: 'Provide the brand, model name or SKU, and what happened during assembly or running.' },
    { title: 'Initial review', description: 'We check the technical setup and identify likely adjustments or matching spare parts.' },
    { title: 'Spare-part match', description: 'If a component needs replacing, we confirm exact part compatibility before you order.' },
    { title: 'Setup guidance', description: 'We share practical tuning, ignition, or assembly tips tailored to your build.' },
    { title: 'Worldwide dispatch', description: 'Replacement spares ship out with protective packing and tracking.' },
  ],
};

const zhCopy: RepairPageCopy = {
  kicker: '配件与装机支持',
  title: '模型发动机与 RC 技术支持',
  description: '提交模型品牌、SKU 与具体现象，我们的团队将协助核对兼容配件、启动调试建议或售后方案。',
  beforeSubmit: '提交前准备',
  informationTitle: '提供这些信息可加快处理',
  checklist: [
    '模型品牌、准确型号与产品 SKU',
    '遇到的现象、启动问题或缺失/损坏零件说明',
    '使用的燃油比例、电池或电源规格',
    '清晰照片或短视频',
    '订单号（如已在 Kavten 下单）',
  ],
  reviewTitle: '免费初步排查',
  reviewDescription: '我们将根据您提供的照片和说明，协助判断调试方向、匹配替换配件（启动马达、火花塞、点火器、垫片、离合器等）或售后方案。',
  quoteTitle: '需要匹配备件？',
  quoteDescription: '发送发动机或 RC 车型号与所需零件名称，我们可协助核对库存适配配件及全球物流方式。',
  quoteButton: '咨询配件',
  formTitle: '提交支持申请',
  formDescription: '填写必要信息有助于我们快速定位型号并回复有效建议。',
  modelLabel: '型号 / SKU',
  modelPlaceholder: '例如 TOYAN FS-V800G 或 SKU',
  quantityLabel: '数量',
  priorityLabel: '需求类型',
  standardPriority: '常规调试咨询',
  stoppedPriority: '缺件 / 损坏排查',
  maintenancePriority: '保养翻新 / 备件匹配',
  faultLabel: '现象说明与使用环境',
  faultPlaceholder: '所使用的燃油/电池、启动或运行现象、已尝试的调整及所需配件。',
  submitNote: '提交后请回复确认邮件并附上清晰照片或短视频，便于团队更快为您核对。',
  submitButton: '提交支持申请',
  submittingButton: '正在提交...',
  processKicker: '后续流程',
  processTitle: '支持处理步骤',
  stepLabel: '步骤',
  steps: [
    { title: '提交型号与现象', description: '提供品牌、型号或 SKU 及组装/运行中的问题。' },
    { title: '技术核查', description: '团队结合结构与参数判断调整建议或替换备件。' },
    { title: '核对兼容件', description: '如需更换零件，提前为您确认精确适配型号。' },
    { title: '调试建议', description: '提供针对性的磨合、点火或组装指导。' },
    { title: '发货追踪', description: '备件做好防护包装后全球寄出并提供物流追踪。' },
  ],
};

export const REPAIR_PAGE_COPY: Partial<Record<PublicLocale, RepairPageCopy>> = {
  en: englishCopy,
  zh: zhCopy,
};

export function getRepairPageCopy(locale: PublicLocale): RepairPageCopy {
  return REPAIR_PAGE_COPY[locale] || englishCopy;
}
