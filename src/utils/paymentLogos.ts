export const OFFICIAL_PAYMENT_LOGOS = {
  bkash: '/assets/aistudio/Screenshot_20261219-225115_Google_Play_Store_23f57c93.jpg',
  nagad: '/assets/aistudio/Screenshot_20261219-225139_Google_Play_Store_be4c2b8f.jpg',
  upi: '/assets/aistudio/Screenshot_20261219-225052_Google_Play_Store_4ecd4abb.jpg',
  payhub: '/assets/aistudio/Screenshot_20261219-225052_Google_Play_Store_4ecd4abb.jpg',
} as const;

export const getOfficialPaymentLogo = (method?: string): string => {
  const key = (method || '').toLowerCase();
  if (key === 'bkash') return OFFICIAL_PAYMENT_LOGOS.bkash;
  if (key === 'nagad') return OFFICIAL_PAYMENT_LOGOS.nagad;
  if (key === 'upi' || key === 'payhub' || key === 'paytm' || key === 'phonepe') {
    return OFFICIAL_PAYMENT_LOGOS.upi;
  }
  return OFFICIAL_PAYMENT_LOGOS.bkash;
};

export const OFFICIAL_SOCIAL_LOGOS = {
  whatsapp: '/assets/aistudio/Screenshot_20261220-204410_Google_Play_Store_ebe82642.jpg',
  telegram: '/assets/aistudio/Screenshot_20261220-204341_Google_Play_Store_22ad0390.jpg',
} as const;
