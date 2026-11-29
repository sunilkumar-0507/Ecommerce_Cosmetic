import { z } from 'zod';
import { query } from '../db/pool.js';
import { cached } from '../lib/cache.js';
import { config } from '../config.js';

const paise = z.number().int().min(0).max(100_000_000);

export const settingsSchema = z.object({
  store: z.object({
    name: z.string().trim().min(1).max(80),
    tagline: z.string().trim().max(160).default(''),
    email: z.string().trim().email(),
    phone: z.string().trim().max(30).default(''),
    address: z.string().trim().max(300).default(''),
    currency: z.literal('INR').default('INR'),
    support_hours: z.string().trim().max(120).default(''),
    whatsapp: z.string().trim().regex(/^[0-9+\s-]{0,20}$/, 'Digits, spaces, + and - only').default(''),
  }),
  shipping: z.object({
    methods: z.array(z.object({
      code: z.string().regex(/^[a-z0-9_-]{2,30}$/),
      label: z.string().trim().min(1).max(60),
      description: z.string().trim().max(160).default(''),
      fee_paise: paise,
      free_over_paise: paise.nullable().default(null),
      enabled: z.boolean().default(true),
    })).min(1).max(6),
    delivery_note: z.string().trim().max(300).default(''),
  }),
  payments: z.object({
    cod: z.object({ enabled: z.boolean(), max_order_paise: paise.nullable().default(null) }),
    dev_simulated: z.object({ enabled: z.boolean() }),
  }),
  tax: z.object({
    enabled: z.boolean(),
    label: z.string().trim().max(30).default('GST'),
    rate_percent: z.number().min(0).max(40),
    inclusive: z.boolean(),
  }),
  inventory: z.object({ low_stock_default: z.number().int().min(0).max(10000) }),
  returns: z.object({ window_days: z.number().int().min(0).max(365), summary: z.string().trim().max(400).default('') }),
  maintenance: z.object({ enabled: z.boolean(), message: z.string().trim().max(300).default('') }),
});

export const DEFAULT_SETTINGS = {
  store: {
    name: 'Qirevane',
    tagline: 'Thoughtful everyday care',
    email: 'care@qirevane.example',
    phone: '+91 80000 00000',
    address: 'Qirevane Studio, Indiranagar, Bengaluru 560038, India',
    currency: 'INR',
    support_hours: 'Mon–Sat, 10am–6pm IST',
    whatsapp: '',
  },
  shipping: {
    methods: [
      { code: 'standard', label: 'Standard delivery', description: '3–6 business days', fee_paise: 7900, free_over_paise: 99900, enabled: true },
      { code: 'express', label: 'Express delivery', description: '1–2 business days in metro cities', fee_paise: 14900, free_over_paise: null, enabled: true },
    ],
    delivery_note: 'Orders placed before 2pm IST on business days are dispatched the same day.',
  },
  payments: { cod: { enabled: true, max_order_paise: 500000 }, dev_simulated: { enabled: true } },
  tax: { enabled: true, label: 'GST', rate_percent: 18, inclusive: true },
  inventory: { low_stock_default: 10 },
  returns: { window_days: 14, summary: 'Unopened products can be returned within 14 days of delivery.' },
  maintenance: { enabled: false, message: '' },
};

export async function getSettings() {
  return cached('settings', 30_000, async () => {
    const rows = await query('SELECT setting_key, value FROM store_settings');
    const merged = structuredClone(DEFAULT_SETTINGS);
    for (const r of rows) {
      const v = typeof r.value === 'string' ? JSON.parse(r.value) : r.value;
      if (r.setting_key in merged) merged[r.setting_key] = { ...merged[r.setting_key], ...v };
    }
    // Development payments can never be enabled when the server disallows them.
    if (!config.devPayments) merged.payments.dev_simulated.enabled = false;
    return merged;
  });
}

/** The subset safe to expose publicly (no credentials are ever stored in settings). */
export function publicSettings(s) {
  return {
    store: s.store,
    shipping: { methods: s.shipping.methods.filter((m) => m.enabled), delivery_note: s.shipping.delivery_note },
    payments: {
      methods: [
        s.payments.cod.enabled && { code: 'cod', label: 'Cash on delivery', max_order_paise: s.payments.cod.max_order_paise },
        s.payments.dev_simulated.enabled && { code: 'dev_simulated', label: 'Test payment (development mode — no real charge)' },
      ].filter(Boolean),
    },
    tax: s.tax,
    returns: s.returns,
    maintenance: s.maintenance,
  };
}
