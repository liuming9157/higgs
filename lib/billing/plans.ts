
export interface CreditPack {
  id: string;
  name: { en: string; zh: string };
  description: { en: string; zh: string };
  credits: number;
  priceCents: number;
  currency: string;
  popular?: boolean;
}

export interface SubscriptionPlan {
  id: string;
  name: { en: string; zh: string };
  creditsPerMonth: number;
  priceCents: number;
  currency: string;
  features: { en: string[]; zh: string[] };
}

export const CREDIT_PACKS: CreditPack[] = [
  {
    id: "credits-starter",
    name: { en: "Starter", zh: "入门包" },
    description: { en: "500 credits to explore every model.", zh: "500 点数，体验全部模型。" },
    credits: 500,
    priceCents: 900,
    currency: "usd",
  },
  {
    id: "credits-pro",
    name: { en: "Pro", zh: "专业包" },
    description: { en: "1,500 credits — best value for creators.", zh: "1,500 点数，创作者超值之选。" },
    credits: 1500,
    priceCents: 2400,
    currency: "usd",
    popular: true,
  },
  {
    id: "credits-studio",
    name: { en: "Studio", zh: "工作室包" },
    description: { en: "4,000 credits for teams and heavy use.", zh: "4,000 点数，适合团队高频使用。" },
    credits: 4000,
    priceCents: 5900,
    currency: "usd",
  },
];

export const SUBSCRIPTION_PLANS: SubscriptionPlan[] = [
  {
    id: "creator-monthly",
    name: { en: "Creator", zh: "创作者版" },
    creditsPerMonth: 2000,
    priceCents: 2900,
    currency: "usd",
    features: {
      en: ["2,000 credits / month", "All video & image models", "Infinite canvas", "Commercial license"],
      zh: ["每月 2,000 点数", "全部视频与图片模型", "无限画布", "商用授权"],
    },
  },
  {
    id: "studio-monthly",
    name: { en: "Studio", zh: "工作室版" },
    creditsPerMonth: 6000,
    priceCents: 7900,
    currency: "usd",
    features: {
      en: ["6,000 credits / month", "Priority queue", "Team asset library", "Priority support"],
      zh: ["每月 6,000 点数", "优先生成队列", "团队资产库", "优先支持"],
    },
  },
];

export function findCreditPack(id: string): CreditPack | undefined {
  return CREDIT_PACKS.find((p) => p.id === id);
}

export function findSubscriptionPlan(id: string): SubscriptionPlan | undefined {
  return SUBSCRIPTION_PLANS.find((p) => p.id === id);
}
