import { env } from './env';

export type Tier = 'none' | 'starter' | 'pro' | 'business';

export interface TierConfig {
  id: Exclude<Tier, 'none'>;
  label: string;
  priceIDR: number;
  credits: number;
  allowsMultiScene: boolean;
}

export function tierCatalog(): TierConfig[] {
  const e = env();
  return [
    {
      id: 'starter',
      label: 'Starter',
      priceIDR: e.TIER_STARTER_PRICE,
      credits: e.TIER_STARTER_CREDITS,
      allowsMultiScene: false,
    },
    {
      id: 'pro',
      label: 'Pro',
      priceIDR: e.TIER_PRO_PRICE,
      credits: e.TIER_PRO_CREDITS,
      allowsMultiScene: true,
    },
    {
      id: 'business',
      label: 'Business',
      priceIDR: e.TIER_BUSINESS_PRICE,
      credits: e.TIER_BUSINESS_CREDITS,
      allowsMultiScene: true,
    },
  ];
}

export function tierConfig(tier: Tier): TierConfig | null {
  if (tier === 'none') return null;
  return tierCatalog().find((t) => t.id === tier) ?? null;
}
