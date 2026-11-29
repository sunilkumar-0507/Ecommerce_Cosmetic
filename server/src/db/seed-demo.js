/**
 * DEMO DATA for client presentations — run AFTER the base seed:
 *
 *   npm run db:seed:demo            add merchandising + demo customers, orders and reviews
 *   npm run db:seed:demo -- --clear remove demo customers, orders, reviews and enquiries
 *
 * Everything this script adds for people (customers, orders, reviews, enquiries, subscribers)
 * uses the reserved @demo.example email domain so it can be found and removed. Run --clear
 * before going live. Demo orders do not change stock levels.
 *
 * Merchandising (combos, offers, ingredients, banners, blog posts, homepage content) is
 * ordinary catalogue data and is kept by --clear; edit or delete it from the admin.
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { query, one, transaction, closePool } from './pool.js';
import { UPLOAD_DIR } from '../lib/storage.js';
import { config } from '../config.js';
import { CONTENT_SCHEMAS } from '../services/content.js';
import { getSettings } from '../services/settings.js';
import { computeTotals } from '../lib/pricing.js';
import { sanitizeRichText } from '../lib/sanitize.js';
import { productArtwork, sceneArtwork, bannerArtwork, ingredientArtwork, blogArtwork } from './artwork.js';
import { slugify, skuFor } from './seed.js';

const DEMO_DOMAIN = 'demo.example';
const SEED_DIR = path.join(UPLOAD_DIR, 'seed');
const img = (name) => `${config.storage.publicPath}/seed/${name}`;
async function writeSvg(name, svg) { await fs.writeFile(path.join(SEED_DIR, name), svg, 'utf8'); return img(name); }

// Deterministic randomness so every demo run looks the same.
let seedState = 20261129;
const rand = () => { seedState |= 0; seedState = (seedState + 0x6d2b79f5) | 0; let t = Math.imul(seedState ^ (seedState >>> 15), 1 | seedState); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const pick = (arr) => arr[Math.floor(rand() * arr.length)];
const chance = (p) => rand() < p;
const between = (a, b) => a + Math.floor(rand() * (b - a + 1));

// ---------------- Product merchandising ----------------
const TAGLINES = {
  'moss-dew-gel-cleanser': 'Clean skin. Zero tightness.',
  'oat-milk-cream-cleanser': 'A soft cleanse for calm skin.',
  'rainleaf-hydration-serum': 'Three layers of hydration in every drop.',
  'saffron-glow-vitamin-c-serum': 'Brighter mornings. Even glow.',
  'nightbloom-barrier-serum': 'Repair the barrier while you sleep.',
  'cloudsoft-daily-moisturiser': 'Weightless moisture, all day long.',
  'shea-cocoon-night-cream': 'Wake up to cushioned, comfortable skin.',
  'sunveil-spf-50-fluid': 'Invisible protection. No white cast.',
  'riverstone-pha-exfoliant': 'Smoother texture, without the sting.',
  'juniper-clay-mask': 'Ten minutes to a fresh, matte finish.',
  'hibiscus-calm-scalp-shampoo': 'A fresher scalp, wash after wash.',
  'amla-repair-shampoo': 'Strength for dry, tired lengths.',
  'coconut-cloud-conditioner': 'Slip, softness and defined curls.',
  'featherlight-rice-water-conditioner': 'Detangles without the weight.',
  'rosemary-root-scalp-tonic': 'Root care for fuller-looking hair.',
  'argan-bond-hair-mask': 'Weekly repair. Silky finish.',
  'curl-ritual-leave-in-cream': 'Defined curls, less frizz.',
  'vetiver-rain-body-wash': 'Fresh, earthy and never squeaky.',
  'oat-and-honey-body-wash': 'Comfort for dry, sensitive skin.',
  'kokum-butter-body-lotion': 'Soft skin from morning to night.',
  'aloe-mist-gel-lotion': 'Cooling hydration for humid days.',
  'coffee-seed-body-polish': 'Buff. Polish. Glow.',
  'firming-ritual-body-oil': 'A silky oil for glowing-looking skin.',
  'the-daily-skin-edit': 'Your everyday routine, sorted.',
  'scalp-reset-duo': 'A scalp-first wash day in two steps.',
};

const BADGES = {
  'saffron-glow-vitamin-c-serum': 'MOST LOVED', 'cloudsoft-daily-moisturiser': 'BEST SELLER', 'sunveil-spf-50-fluid': 'TRENDING',
  'moss-dew-gel-cleanser': 'BEST SELLER', 'rainleaf-hydration-serum': 'MOST LOVED', 'hibiscus-calm-scalp-shampoo': 'BEST SELLER',
  'rosemary-root-scalp-tonic': 'POPULAR', 'argan-bond-hair-mask': 'POPULAR', 'kokum-butter-body-lotion': 'BEST SELLER',
  'vetiver-rain-body-wash': 'TRENDING', 'juniper-clay-mask': 'NEW LAUNCH', 'featherlight-rice-water-conditioner': 'NEW LAUNCH',
  'aloe-mist-gel-lotion': 'NEW LAUNCH', 'coffee-seed-body-polish': 'LIMITED STOCK', 'amla-repair-shampoo': 'LIMITED STOCK',
  'the-daily-skin-edit': 'TRENDING', 'scalp-reset-duo': 'BEST SELLER',
};

// Offers: sale prices (rupees) for the "Ultra Sale" rail and the Offers page.
const OFFERS = {
  'moss-dew-gel-cleanser': 466, 'saffron-glow-vitamin-c-serum': 974, 'cloudsoft-daily-moisturiser': 489, 'hibiscus-calm-scalp-shampoo': 466,
  'kokum-butter-body-lotion': 454, 'coffee-seed-body-polish': 349, 'juniper-clay-mask': 519, 'amla-repair-shampoo': 419,
};

const BENEFIT_LINES = {
  hydration: 'Delivers lasting hydration for soft, supple-feeling skin',
  brightening: 'Helps even out tone for a brighter-looking complexion',
  'oil-control': 'Helps control excess oil and shine through the day',
  soothing: 'Soothes and comforts skin that feels tight or irritated',
  'barrier-support': 'Supports a healthy, resilient skin barrier',
  exfoliation: 'Gently smooths rough texture and dullness',
  'sun-protection': 'Broad-spectrum protection against daily UV exposure',
  'scalp-balance': 'Keeps the scalp feeling fresh, clean and balanced',
  'frizz-control': 'Tames frizz and flyaways for smoother hair',
  strengthening: 'Helps strengthen lengths and reduce breakage from combing',
  nourishing: 'Deeply nourishes with skin-loving butters and oils',
  smoothing: 'Leaves hair visibly smoother and easier to manage',
  softening: 'Leaves skin noticeably softer after every use',
};

const FAQ_TEMPLATES = {
  skincare: [
    { q: 'Is it suitable for daily use?', a: 'Yes. It is formulated for everyday use as part of your morning and/or evening routine. Follow the directions on the pack.' },
    { q: 'Can I use it on sensitive skin?', a: 'It is dermatologically tested, but every skin is different. Do a patch test on your inner arm 24 hours before first use.' },
    { q: 'When will I see results?', a: 'Most people notice a difference in how their skin feels within 2–4 weeks of consistent use. Results vary from person to person.' },
  ],
  haircare: [
    { q: 'How often should I use it?', a: 'Use it on every wash day, two to three times a week, or as directed on the pack.' },
    { q: 'Is it safe for colour-treated hair?', a: 'Yes, the formula is gentle enough for colour-treated hair when used as directed.' },
    { q: 'Will it help with hair fall?', a: 'It helps reduce breakage caused by dryness and combing. For persistent hair fall, consult a dermatologist.' },
  ],
  bodycare: [
    { q: 'Can the whole family use it?', a: 'Yes, it is suitable for adults and teens. For children, use under adult supervision.' },
    { q: 'Is it suitable for dry skin?', a: 'Yes. Apply on slightly damp skin after a shower to lock in moisture.' },
    { q: 'Does it have a fragrance?', a: 'Check the ingredients list on this page — fragrance-free products are clearly tagged.' },
  ],
};

const COMBOS = [
  { name: 'Complete Family Care Kit', care: 'skincare', badge: 'TRENDING', flags: ['featured'], discount: 0.15, stock: 45,
    tagline: 'Complete care for the whole family.', items: ['moss-dew-gel-cleanser', 'saffron-glow-vitamin-c-serum', 'cloudsoft-daily-moisturiser', 'hibiscus-calm-scalp-shampoo', 'argan-bond-hair-mask', 'oat-and-honey-body-wash'] },
  { name: 'Elite Glow Face and Hair Kit', care: 'skincare', badge: 'NEW', flags: ['new_arrival', 'featured'], discount: 0.2, stock: 30,
    tagline: 'The full premium routine, face to hair.', items: ['saffron-glow-vitamin-c-serum', 'nightbloom-barrier-serum', 'cloudsoft-daily-moisturiser', 'rosemary-root-scalp-tonic', 'argan-bond-hair-mask'] },
  { name: 'Face Glow Combo', care: 'skincare', badge: 'MOST LOVED', flags: ['bestseller', 'featured'], discount: 0.15, stock: 60,
    tagline: 'Everything your skin needs for a healthy glow.', items: ['moss-dew-gel-cleanser', 'saffron-glow-vitamin-c-serum', 'cloudsoft-daily-moisturiser'] },
  { name: 'Hair Strength Combo', care: 'haircare', badge: 'BEST SELLER', flags: ['bestseller', 'featured'], discount: 0.15, stock: 55,
    tagline: 'Healthy hair begins at the roots.', items: ['hibiscus-calm-scalp-shampoo', 'rosemary-root-scalp-tonic', 'argan-bond-hair-mask'] },
  { name: 'Body Ritual Combo', care: 'bodycare', badge: 'MOST LOVED', flags: [], discount: 0.18, stock: 35,
    tagline: 'Cleanse, polish and moisturise — the full ritual.', items: ['oat-and-honey-body-wash', 'coffee-seed-body-polish', 'kokum-butter-body-lotion'] },
];
const EXISTING_COMBOS = {
  'the-daily-skin-edit': ['moss-dew-gel-cleanser', 'cloudsoft-daily-moisturiser', 'sunveil-spf-50-fluid'],
  'scalp-reset-duo': ['hibiscus-calm-scalp-shampoo', 'rosemary-root-scalp-tonic'],
};

const INGREDIENTS = [
  { name: 'Niacinamide', match: ['Niacinamide'], description: 'A form of vitamin B3 that helps refine the look of pores, even out skin tone and support the skin barrier. Well tolerated by most skin types.' },
  { name: 'Hyaluronic Acid', match: ['Hyaluronate'], description: 'A humectant that holds many times its weight in water, drawing moisture into the skin for a plumper, smoother feel.' },
  { name: 'Vitamin C', match: ['Ascorbic'], description: 'An antioxidant that helps brighten dullness and protect skin from everyday environmental stress. Best used in the morning, under sunscreen.' },
  { name: 'Ceramides', match: ['Ceramide'], description: 'Lipids that occur naturally in skin. They help keep the barrier strong so skin holds on to moisture and feels comfortable.' },
  { name: 'Rice Water', match: ['Oryza', 'Rice'], description: 'Fermented rice water is rich in amino acids and antioxidants. In haircare it helps strengthen lengths and add shine.' },
  { name: 'Rosemary', match: ['Rosmarinus'], description: 'A botanical traditionally used in scalp care. It helps the scalp feel refreshed and supports a healthy-looking root area.' },
  { name: 'Shea Butter', match: ['Butyrospermum'], description: 'A rich plant butter packed with fatty acids that soften, nourish and seal in moisture for very dry skin and hair.' },
  { name: 'Aloe Vera', match: ['Aloe'], description: 'A soothing plant gel that hydrates and cools, ideal for skin that feels warm, tight or irritated.' },
  { name: 'Oat', match: ['Avena'], description: 'Colloidal oat calms and protects dry, easily irritated skin, leaving it soft and comfortable.' },
  { name: 'Argan Oil', match: ['Argania'], description: 'A lightweight oil rich in vitamin E that smooths frizz and adds softness and shine to dry hair.' },
  { name: 'Hibiscus', match: ['Hibiscus'], description: 'A flower extract used in Indian haircare for generations. It gently cleanses and conditions for a fresher-feeling scalp.' },
  { name: 'Coffee', match: ['Coffea'], description: 'Finely ground coffee seed buffs away dry, rough patches and leaves skin smooth and refreshed.' },
];

const HERO_BANNERS = [
  { placement: 'home_hero', palette: 'blush', theme: 'light', eyebrow: 'New launch', title: 'Glow Starts Here', subtitle: 'Face Glow Combo — cleanser, vitamin C serum and moisturiser in one easy kit.', cta_label: 'Shop now', href: '/products/face-glow-combo' },
  { placement: 'home_hero', palette: 'night', theme: 'dark', eyebrow: 'Mega savings week', title: 'Up to 50% Off', subtitle: 'Our bestsellers and combos at the lowest prices of the season. Limited stock.', cta_label: 'Shop offers', href: '/offers' },
  { placement: 'home_hero', palette: 'peach', theme: 'light', eyebrow: 'Hair strength', title: 'Stronger Roots, Softer Lengths', subtitle: 'A scalp-first routine with hibiscus, rosemary and argan oil.', cta_label: 'Shop hair care', href: '/products/hair-strength-combo' },
  { placement: 'home_mid', palette: 'lilac', theme: 'light', eyebrow: 'Combos & kits', title: 'Build Your Kit & Save', subtitle: 'Save up to 20% when you buy our curated combos.', cta_label: 'Explore combos', href: '/combos' },
  { placement: 'home_mid', palette: 'mint', theme: 'light', eyebrow: 'Free shipping', title: 'Free Delivery Above ₹999', subtitle: 'Cash on delivery available across India.', cta_label: 'Start shopping', href: '/all-products' },
  { placement: 'offers', palette: 'night', theme: 'dark', eyebrow: 'This week only', title: 'Flat 30% Off Body Care', subtitle: 'Lotions, polishes and washes for soft skin all season.', cta_label: 'Shop body care', href: '/collections/bodycare' },
  { placement: 'offers', palette: 'blush', theme: 'light', eyebrow: 'Use code WELCOME10', title: 'Extra 10% Off Your First Order', subtitle: 'On orders above ₹999. Maximum discount ₹300.', cta_label: 'Shop all', href: '/all-products' },
];

const POSTS = [
  { title: 'A simple morning skincare routine in four steps', author: 'Team Qirevane', excerpt: 'Cleanse, treat, moisturise, protect. Here is how to build a morning routine that takes less than five minutes.',
    body: '<p>A good morning routine does not need ten steps. Four is enough for most skin types.</p><h2>1. Cleanse</h2><p>Use a gentle, low-foam cleanser to lift overnight oil without stripping your skin.</p><h2>2. Treat</h2><p>A vitamin C or niacinamide serum helps with dullness and uneven tone. Apply 3–4 drops to damp skin.</p><h2>3. Moisturise</h2><p>Choose a gel-cream for oily skin and a richer cream for dry skin.</p><h2>4. Protect</h2><p>Finish with a broad-spectrum SPF 50 every single day, even indoors.</p>' },
  { title: 'How to reduce hair fall: habits that actually help', author: 'Team Qirevane', excerpt: 'Most everyday hair fall comes from breakage. These small habits make a big difference.',
    body: '<p>Losing 50–100 strands a day is normal. Breakage from dryness, heat and rough handling is what makes hair look thinner.</p><ul><li>Wash with a mild, sulfate-free shampoo.</li><li>Condition the lengths every wash day.</li><li>Use a weekly mask on dry or colour-treated hair.</li><li>Detangle from the ends upwards with a wide-tooth comb.</li><li>Keep heat styling to a minimum.</li></ul><p>If hair fall is sudden or persistent, see a dermatologist.</p>' },
  { title: 'Niacinamide explained: what it does and how to use it', author: 'Team Qirevane', excerpt: 'Why this vitamin B3 ingredient appears in so many serums and moisturisers.',
    body: '<p>Niacinamide is a form of vitamin B3. It is popular because it is gentle and works for most skin types.</p><h2>What it helps with</h2><ul><li>The look of enlarged pores</li><li>Uneven skin tone and dullness</li><li>Supporting a healthy skin barrier</li></ul><h2>How to use it</h2><p>Use it morning and evening after cleansing. It pairs well with hyaluronic acid and sunscreen.</p>' },
  { title: 'Choosing a face wash for your skin type', author: 'Team Qirevane', excerpt: 'Gel, cream or foam? A quick guide to picking the right cleanser.',
    body: '<p>Your cleanser should leave skin clean and comfortable — never tight.</p><h2>Oily and combination skin</h2><p>Try a clear gel cleanser with zinc to manage shine.</p><h2>Dry and sensitive skin</h2><p>A cream cleanser with oat or ceramides cleans without stripping.</p><h2>Normal skin</h2><p>Most gentle cleansers will work — pick the texture you enjoy using.</p>' },
  { title: 'Body care in humid weather: keep it light', author: 'Team Qirevane', excerpt: 'Swap heavy lotions for gel textures and keep exfoliation gentle.',
    body: '<p>Humidity changes what your skin needs. Heavy creams can feel sticky, but skin still needs hydration.</p><ul><li>Use a gel lotion with aloe for a cooling, non-sticky finish.</li><li>Exfoliate twice a week to prevent rough, bumpy patches.</li><li>Choose a fresh, sulfate-free body wash.</li></ul>' },
];

const FIRST = ['Aarav', 'Ananya', 'Diya', 'Ishaan', 'Kavya', 'Rohan', 'Meera', 'Arjun', 'Sneha', 'Vikram', 'Priya', 'Rahul', 'Nisha', 'Karthik', 'Divya', 'Siddharth', 'Pooja', 'Aditya', 'Lakshmi', 'Manoj', 'Shruti', 'Varun', 'Neha', 'Harish', 'Asha', 'Gautam', 'Ritu', 'Suresh', 'Tanvi', 'Naveen', 'Swathi', 'Ajay', 'Bhavana', 'Deepak', 'Farah', 'Irfan'];
const LAST = ['Sharma', 'Iyer', 'Reddy', 'Nair', 'Patel', 'Gupta', 'Menon', 'Rao', 'Kumar', 'Singh', 'Das', 'Joshi', 'Pillai', 'Shetty', 'Mehta', 'Kapoor', 'Bose', 'Verma'];
const CITIES = [
  ['Bengaluru', 'Karnataka', '560038'], ['Mumbai', 'Maharashtra', '400050'], ['Chennai', 'Tamil Nadu', '600040'], ['Hyderabad', 'Telangana', '500034'],
  ['New Delhi', 'Delhi', '110017'], ['Pune', 'Maharashtra', '411001'], ['Kolkata', 'West Bengal', '700019'], ['Ahmedabad', 'Gujarat', '380015'],
  ['Jaipur', 'Rajasthan', '302001'], ['Kochi', 'Kerala', '682020'], ['Coimbatore', 'Tamil Nadu', '641002'], ['Lucknow', 'Uttar Pradesh', '226010'],
  ['Chandigarh', 'Chandigarh', '160017'], ['Indore', 'Madhya Pradesh', '452001'], ['Madurai', 'Tamil Nadu', '625001'],
];
const STREETS = ['MG Road', 'Park Street', 'Anna Nagar 2nd Avenue', 'Banjara Hills Road No. 12', 'Linking Road', 'FC Road', 'Residency Road', 'Civil Lines', 'Marine Drive', 'Race Course Road'];
const REVIEW_POOL = {
  5: [['Absolutely love it', 'My skin feels so soft and the texture is lovely. Already on my second bottle.'], ['Worth every rupee', 'Saw a visible difference in two weeks. Packaging is neat and delivery was quick.'], ['Best purchase this year', 'Gentle, smells nice and does exactly what it says. Highly recommend.'], ['Holy grail product', 'I have tried many brands, this one finally works for me.'], ['Great value combo', 'Buying the kit saved me a lot and every product in it is good.']],
  4: [['Very good', 'Works well, I just wish the bottle was a little bigger.'], ['Nice and gentle', 'No irritation at all on my sensitive skin. Good results so far.'], ['Happy with it', 'Good product, delivery took a day longer than expected.'], ['Does the job', 'Lightweight and absorbs fast. Will buy again.']],
  3: [['Decent', 'It is okay. Not sure I see a big difference yet, will keep using.'], ['Average for me', 'Texture is nice but results are slow.']],
};
const CARRIERS = ['Delhivery', 'Blue Dart', 'Ekart', 'India Post'];

// ---------------- Steps ----------------
async function enrichProducts() {
  console.log('Enriching products (taglines, badges, benefits, FAQs, offers)…');
  const rows = await query("SELECT p.id, p.slug, p.care_category, p.usage_instructions, p.regular_price_paise, p.has_variants FROM products p WHERE p.status <> 'archived'");
  const attrs = await query('SELECT pa.product_id, ao.type, ao.value, ao.label FROM product_attributes pa JOIN attribute_options ao ON ao.id = pa.option_id');
  for (const p of rows) {
    const mine = attrs.filter((a) => a.product_id === p.id);
    const benefits = mine.filter((a) => a.type === 'benefit').map((a) => BENEFIT_LINES[a.value]).filter(Boolean);
    const types = mine.filter((a) => a.type === (p.care_category === 'haircare' ? 'hair_type' : 'skin_type')).map((a) => a.label.toLowerCase());
    const prefs = mine.filter((a) => a.type === 'preference').map((a) => a.label);
    const keyBenefits = [...benefits, ...(prefs.length ? [`${prefs.join(', ')}`] : []), 'Dermatologically tested formula'].join('\n');
    const kind = p.care_category === 'haircare' ? 'hair' : 'skin';
    const suitable = types.length
      ? `Suitable for ${types.includes('all skin types') || types.includes('all hair types') ? `all ${kind} types` : `${types.join(', ')} ${kind}`}. Suitable for men and women. Patch test before first use.`
      : `Suitable for all ${kind} types. Patch test before first use.`;
    const faqs = [...FAQ_TEMPLATES[p.care_category]];
    if (p.usage_instructions) faqs.unshift({ q: 'How do I use it?', a: p.usage_instructions });
    await query('UPDATE products SET tagline = COALESCE(tagline, ?), badge = COALESCE(badge, ?), key_benefits = COALESCE(key_benefits, ?), suitable_for = COALESCE(suitable_for, ?), faqs = IF(faqs IS NULL, CAST(? AS JSON), faqs) WHERE id = ?',
      [TAGLINES[p.slug] || null, BADGES[p.slug] || null, keyBenefits, suitable, JSON.stringify(faqs), p.id]);
    if (OFFERS[p.slug] && !p.has_variants && OFFERS[p.slug] * 100 < p.regular_price_paise) {
      await query('UPDATE products SET sale_price_paise = ?, sale_starts_at = NULL, sale_ends_at = NULL WHERE id = ?', [OFFERS[p.slug] * 100, p.id]);
    }
  }
}

async function setupCombos(adminId) {
  console.log('Creating combos…');
  await query("INSERT INTO categories (name, slug, description, image_url, sort_order) VALUES ('Combos', 'combos', 'Curated kits and combos at a better price than buying separately.', ?, 0) ON DUPLICATE KEY UPDATE name = VALUES(name)",
    [await writeSvg('cat-combos.svg', sceneArtwork({ care: 'bundle', width: 900, height: 1100 }))]);
  const combosCat = (await one("SELECT id FROM categories WHERE slug = 'combos'")).id;
  const idOf = async (slug) => (await one('SELECT id, regular_price_paise FROM products WHERE slug = ?', [slug]));

  for (const [slug, items] of Object.entries(EXISTING_COMBOS)) {
    const combo = await idOf(slug);
    if (!combo) continue;
    await query('UPDATE products SET is_combo = 1, category_id = ? WHERE id = ?', [combosCat, combo.id]);
    for (const [i, s] of items.entries()) { const it = await idOf(s); if (it) await query('INSERT IGNORE INTO combo_items (combo_id, product_id, quantity, sort_order) VALUES (?, ?, 1, ?)', [combo.id, it.id, i]); }
  }
  await query("UPDATE categories SET is_visible = 0 WHERE slug = 'bundles' AND NOT EXISTS (SELECT 1 FROM products p WHERE p.category_id = categories.id AND p.status = 'published')");

  for (const c of COMBOS) {
    const slug = slugify(c.name);
    if (await one('SELECT id FROM products WHERE slug = ?', [slug])) continue;
    const items = [];
    for (const s of c.items) { const it = await idOf(s); if (it) items.push(it); }
    const regular = items.reduce((sum, it) => sum + it.regular_price_paise, 0);
    const sale = Math.round((regular * (1 - c.discount)) / 100) * 100;
    const front = await writeSvg(`${slug}.svg`, productArtwork({ name: c.name, care: 'bundle', shape: 'set', sub: `${items.length} product kit` }));
    const scene = await writeSvg(`${slug}-scene.svg`, sceneArtwork({ care: 'bundle', width: 600, height: 700 }));
    await transaction(async (tx) => {
      const r = await tx.q(
        `INSERT INTO products (category_id, name, slug, sku, short_description, tagline, badge, description_html, care_category, regular_price_paise, sale_price_paise,
           stock_quantity, size_label, status, is_featured, is_bestseller, is_new_arrival, is_combo, ingredients, key_benefits, suitable_for, faqs, seo_description, published_at, created_by, updated_by)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'published', ?, ?, ?, 1, ?, ?, ?, ?, ?, UTC_TIMESTAMP(), ?, ?)`,
        [combosCat, c.name, slug, skuFor(c.name), `${c.tagline} A ${items.length}-product kit at ${Math.round(c.discount * 100)}% less than buying separately.`, c.tagline, c.badge,
          `<p>${c.tagline} This kit brings together ${items.length} of our most-loved products into one simple routine — and costs ${Math.round(c.discount * 100)}% less than buying them one by one.</p><p>Every product in the kit is dermatologically tested and made for everyday use.</p>`,
          c.care, regular, sale, c.stock, `${items.length} Product Kit`,
          c.flags.includes('featured') ? 1 : 0, c.flags.includes('bestseller') ? 1 : 0, c.flags.includes('new_arrival') ? 1 : 0,
          'See each product in the kit for its full ingredient list.',
          `Complete routine in one box\nSave ${Math.round(c.discount * 100)}% compared with buying separately\nDermatologically tested products\nGreat as a gift`,
          'Suitable for men and women. Patch test each product before first use.',
          JSON.stringify([{ q: 'Can I buy the products separately?', a: 'Yes, every product in this kit is also sold on its own. The kit simply costs less.' }, { q: 'Is the kit suitable for gifting?', a: 'Yes — it ships in one box and makes an easy gift.' }]),
          c.tagline, adminId, adminId],
      );
      const pid = r.insertId;
      await tx.q('INSERT INTO product_images (product_id, url, alt_text, sort_order) VALUES (?, ?, ?, 0), (?, ?, ?, 1)', [pid, front, `${c.name} kit`, pid, scene, `${c.name} products`]);
      for (const [i, it] of items.entries()) await tx.q('INSERT INTO combo_items (combo_id, product_id, quantity, sort_order) VALUES (?, ?, 1, ?)', [pid, it.id, i]);
      await tx.q("INSERT INTO inventory_movements (product_id, change_qty, quantity_after, reason, user_id, note) VALUES (?, ?, ?, 'initial', ?, 'Demo stock')", [pid, c.stock, c.stock, adminId]);
    });
  }
}

async function setupIngredients() {
  console.log('Linking key ingredients…');
  for (const [i, ing] of INGREDIENTS.entries()) {
    const slug = slugify(ing.name);
    const image = await writeSvg(`ingredient-${slug}.svg`, ingredientArtwork({ index: i }));
    await query('INSERT INTO ingredients (name, slug, description, image_url, sort_order) VALUES (?, ?, ?, ?, ?) ON DUPLICATE KEY UPDATE description = VALUES(description)', [ing.name, slug, ing.description, image, i]);
  }
  const ings = await query('SELECT id, slug FROM ingredients');
  const products = await query('SELECT id, ingredients, is_combo FROM products');
  for (const p of products.filter((x) => !x.is_combo)) {
    for (const [i, ing] of INGREDIENTS.entries()) {
      if (ing.match.some((m) => (p.ingredients || '').includes(m))) {
        const id = ings.find((x) => x.slug === slugify(ing.name)).id;
        await query('INSERT IGNORE INTO product_ingredients (product_id, ingredient_id, sort_order) VALUES (?, ?, ?)', [p.id, id, i]);
      }
    }
  }
  // Combos inherit the key ingredients of the products they contain.
  await query(`INSERT IGNORE INTO product_ingredients (product_id, ingredient_id, sort_order)
                 SELECT ci.combo_id, pi.ingredient_id, MIN(pi.sort_order) FROM combo_items ci JOIN product_ingredients pi ON pi.product_id = ci.product_id GROUP BY ci.combo_id, pi.ingredient_id`);
}

async function setupBanners() {
  if (Number((await one('SELECT COUNT(*) AS n FROM banners')).n) > 0) { console.log('Banners already exist — skipped.'); return; }
  console.log('Creating offer banners…');
  for (const [i, b] of HERO_BANNERS.entries()) {
    const image = await writeSvg(`banner-${i + 1}.svg`, bannerArtwork({ palette: b.palette, width: 1600, height: b.placement === 'home_hero' ? 600 : 420 }));
    const mobile = await writeSvg(`banner-${i + 1}-m.svg`, bannerArtwork({ palette: b.palette, width: 800, height: 900 }));
    await query('INSERT INTO banners (placement, eyebrow, title, subtitle, cta_label, href, image_url, mobile_image_url, theme, sort_order) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
      [b.placement, b.eyebrow, b.title, b.subtitle, b.cta_label, b.href, image, mobile, b.theme, i]);
  }
}

async function setupBlog() {
  console.log('Writing blog posts…');
  for (const [i, p] of POSTS.entries()) {
    const slug = slugify(p.title);
    const cover = await writeSvg(`blog-${i + 1}.svg`, blogArtwork({ index: i }));
    const published = new Date(Date.now() - (i * 9 + 3) * 86_400_000);
    await query("INSERT IGNORE INTO blog_posts (title, slug, excerpt, body_html, cover_image_url, author_name, status, published_at) VALUES (?, ?, ?, ?, ?, ?, 'published', ?)",
      [p.title, slug, p.excerpt, sanitizeRichText(p.body), cover, p.author, published]);
  }
}

function contentBlocks(story) {
  return {
    announcement: { enabled: true, messages: [
      { text: 'Dermatologist-reviewed & clinically tested formulas', href: '/made-safe' },
      { text: 'Free shipping on orders above ₹999 — explore our full range', href: '/all-products' },
    ] },
    home_collections: { items: [
      { title: 'Trending Now', subtitle: 'Our most-loved skin, hair and body care right now — gentle, effective formulas for every day.', rule: { type: 'flag', value: 'featured' }, limit: 10, style: 'rail', enabled: true },
      { title: 'Ultra Sale', subtitle: 'Limited-period prices on bestsellers. Grab them while stocks last.', rule: { type: 'flag', value: 'sale' }, limit: 12, style: 'rail', enabled: true },
      { title: 'Combos & Kits', subtitle: 'Complete routines in one box — and better value than buying separately.', rule: { type: 'flag', value: 'combo' }, limit: 10, style: 'rail', enabled: true },
      { title: 'Skin Care Essentials', subtitle: 'Cleanse, treat, hydrate and protect with formulas suitable for every skin type.', rule: { type: 'category', value: 'skincare' }, limit: 10, style: 'rail', enabled: true },
      { title: 'Hair Strength & Hair Fall Care', subtitle: 'Scalp-first care that helps reduce breakage and leaves hair stronger and shinier.', rule: { type: 'category', value: 'haircare' }, limit: 10, style: 'rail', enabled: true },
      { title: 'Body Care', subtitle: 'Washes, lotions and polishes for soft, comfortable skin from head to toe.', rule: { type: 'category', value: 'bodycare' }, limit: 10, style: 'rail', enabled: true },
      { title: 'New Launches', subtitle: 'Fresh additions to our shelf.', rule: { type: 'flag', value: 'new' }, limit: 10, style: 'rail', enabled: true },
    ] },
    brand_story: {
      eyebrow: 'Our philosophy', title: 'Care, Without the Clutter',
      body: 'We believe looking after yourself should feel easy. No long lists of mystery ingredients, no harsh additives and no twelve-step routines. Just focused formulas built around what your skin and hair actually need. We start with proven botanicals, pair them with gentle actives and test every product on sensitive skin before it reaches you. Fewer, better products — made to be used every day.',
      image_url: story, image_alt: 'Qirevane products with botanical leaves', cta_label: 'Shop now', cta_href: '/all-products',
    },
    pledges: {
      eyebrow: 'Our pledges', title: 'Safe Standards, Every Time',
      items: [
        { title: 'Dermatologist Reviewed', body: 'Every formula is reviewed by dermatologists and tested on sensitive skin for gentle, everyday care.', icon: 'shield' },
        { title: 'Clinically Tested', body: 'Products are clinically tested for skin compatibility before launch, so you can use them with confidence.', icon: 'flask' },
        { title: 'Quality-Certified Manufacturing', body: 'Made in quality-certified facilities with batch testing and full traceability.', icon: 'sparkle' },
      ],
      badges: [{ title: 'Cruelty Free', body: 'Never tested on animals' }, { title: 'Clean Formulas', body: 'No parabens or harsh sulphates' }],
    },
    trust: { items: [
      { title: 'Free Shipping', body: 'On orders above ₹999', icon: 'truck' },
      { title: 'Cash on Delivery', body: 'Available across India', icon: 'cash' },
      { title: 'Easy Returns', body: '14-day return window', icon: 'return' },
      { title: 'Secure Payments', body: '100% payment protection', icon: 'lock' },
    ] },
    faqs: { title: 'FAQ’s', items: [
      { q: 'How do I take care of my skin naturally?', a: 'Cleanse twice a day with a gentle face wash, moisturise, wear sunscreen daily, drink enough water and get regular sleep. Keep your routine simple and consistent.' },
      { q: 'How can I reduce hair fall?', a: 'Use a mild shampoo, condition your lengths, avoid excessive heat styling and handle wet hair gently. A scalp tonic and a weekly mask help reduce breakage.' },
      { q: 'Which face wash is best for daily use?', a: 'A gentle, sulphate-free cleanser suited to your skin type. Gel cleansers suit oily skin; cream cleansers suit dry or sensitive skin.' },
      { q: 'Are your products safe for sensitive skin?', a: 'Our products are dermatologically tested. We still recommend a patch test 24 hours before first use.' },
      { q: 'Do you offer cash on delivery?', a: 'Yes, cash on delivery is available across India on eligible orders.' },
      { q: 'How long does delivery take?', a: 'Standard delivery takes 3–6 business days. Express delivery takes 1–2 business days in metro cities.' },
    ] },
    newsletter: { title: 'Subscribe to our newsletter', body: 'New launches, offers and skincare tips. Unsubscribe any time.' },
    footer: {
      blurb: 'Qirevane makes gentle, effective skin, hair and body care for the whole family. (Demo store — products and content are illustrative.)',
      columns: [
        { title: 'Shop', links: [{ label: 'All Products', href: '/all-products' }, { label: 'Combos', href: '/combos' }, { label: 'Offers', href: '/offers' }, { label: 'New Launches', href: '/new-launches' }, { label: 'Best Sellers', href: '/best-sellers' }] },
        { title: 'Help', links: [{ label: 'Contact Us', href: '/contact-us' }, { label: 'Become a Distributor', href: '/distributor' }, { label: 'Made Safe', href: '/made-safe' }, { label: 'Ingredients', href: '/ingredients' }, { label: 'Blog', href: '/blog' }] },
        { title: 'Policies', links: [{ label: 'Terms & Conditions', href: '/pages/terms' }, { label: 'Privacy Policy', href: '/pages/privacy' }, { label: 'Shipping Policy', href: '/pages/shipping' }, { label: 'Return Policy', href: '/pages/returns' }] },
      ],
      socials: [{ network: 'instagram', href: 'https://instagram.com/' }, { network: 'facebook', href: 'https://facebook.com/' }, { network: 'youtube', href: 'https://youtube.com/' }],
      legal: '© Qirevane. All rights reserved.',
    },
    disclaimer: { title: 'Disclaimer', items: [
      'For external use only.',
      'Perform a patch test before first use.',
      'Avoid contact with eyes. If contact occurs, rinse thoroughly with water.',
      'Discontinue use if irritation, redness or discomfort develops.',
      'Keep out of reach of children unless used under adult supervision.',
      'Store in a cool, dry place away from direct sunlight.',
      'Results may vary depending on skin type, hair type and lifestyle.',
      'These products are not intended to diagnose, treat, cure or prevent any disease.',
    ] },
  };
}

async function setupContent(adminId) {
  console.log('Updating homepage content, pages and settings…');
  const blocks = contentBlocks(img('story.svg'));
  for (const [key, data] of Object.entries(blocks)) {
    const parsed = CONTENT_SCHEMAS[key].parse(data);
    await query('INSERT INTO content_blocks (block_key, data, updated_by) VALUES (?, ?, ?) ON DUPLICATE KEY UPDATE data = VALUES(data), updated_by = VALUES(updated_by)', [key, JSON.stringify(parsed), adminId]);
  }
  await query(`INSERT INTO pages (slug, title, body_html, seo_description, updated_by) VALUES ('made-safe', 'Made Safe', ?, 'How we test and make every product.', ?)
               ON DUPLICATE KEY UPDATE body_html = VALUES(body_html)`, [sanitizeRichText(
    '<p>Every product we make goes through the same safety checks before it reaches you.</p><h2>Dermatologist reviewed</h2><p>Formulas are reviewed by dermatologists and tested on sensitive skin.</p><h2>Clinically tested</h2><p>We run skin-compatibility tests on every new product before launch.</p><h2>What we leave out</h2><ul><li>Parabens</li><li>Harsh sulphates (SLS/SLES)</li><li>Mineral oil</li><li>Animal testing — we are cruelty free</li></ul><h2>Quality manufacturing</h2><p>Products are made in quality-certified facilities with batch testing and full traceability.</p><p><em>Demo content — replace with your verified certifications before going live.</em></p>'), adminId]);
}

async function setupPeopleAndOrders() {
  if (await one('SELECT id FROM users WHERE email LIKE ? LIMIT 1', [`%@${DEMO_DOMAIN}`])) { console.log('Demo customers and orders already exist — skipped (run with --clear first to regenerate).'); return; }
  console.log('Creating demo customers…');
  const hash = await bcrypt.hash(crypto.randomBytes(24).toString('hex'), 10); // nobody can sign in as a demo customer
  const customers = [];
  for (let i = 0; i < FIRST.length; i++) {
    const first = FIRST[i];
    const last = LAST[i % LAST.length];
    const [city, state, pin] = CITIES[i % CITIES.length];
    const email = `${first.toLowerCase()}.${last.toLowerCase()}@${DEMO_DOMAIN}`;
    const phone = `9${String(800000000 + i * 7919).slice(0, 9)}`;
    const created = new Date(Date.now() - between(20, 120) * 86_400_000);
    const r = await query('INSERT INTO users (email, password_hash, first_name, last_name, phone, created_at) VALUES (?, ?, ?, ?, ?, ?)', [email, hash, first, last, phone, created]);
    const line1 = `${between(1, 240)}, ${pick(STREETS)}`;
    await query("INSERT INTO addresses (user_id, label, full_name, phone, line1, city, state, postal_code, is_default) VALUES (?, 'Home', ?, ?, ?, ?, ?, ?, 1)", [r.insertId, `${first} ${last}`, phone, line1, city, state, pin]);
    customers.push({ id: r.insertId, email, name: `${first} ${last}`, phone, line1, city, state, pin, created });
  }

  console.log('Creating demo orders (last 90 days)…');
  const settings = await getSettings();
  const products = await query("SELECT p.id, p.name, p.slug, p.sku, p.regular_price_paise, p.sale_price_paise, p.is_combo, p.is_bestseller, p.is_featured, p.has_variants, (SELECT url FROM product_images pi WHERE pi.product_id = p.id ORDER BY sort_order LIMIT 1) AS image_url FROM products p WHERE p.status = 'published'");
  const variants = await query('SELECT * FROM product_variants WHERE is_active = 1');
  // Weighted catalogue: combos and bestsellers sell more.
  const weighted = products.flatMap((p) => Array(p.is_combo ? 4 : p.is_bestseller ? 3 : p.is_featured ? 2 : 1).fill(p));
  const coupon = await one("SELECT id, code FROM coupons WHERE code = 'WELCOME10'");
  const usedCoupon = new Set();
  const usedNumbers = new Set();
  const reviewsTodo = [];
  const now = Date.now();
  const ORDER_COUNT = 180;

  for (let n = 0; n < ORDER_COUNT; n++) {
    // Skew towards recent days (growing store).
    const daysAgo = Math.floor(Math.pow(rand(), 1.35) * 90);
    const placed = new Date(now - daysAgo * 86_400_000 - between(0, 20 * 3600) * 1000);
    const guest = chance(0.18);
    const c = pick(customers);
    const buyer = guest
      ? { id: null, email: `guest${n}@${DEMO_DOMAIN}`, name: `${pick(FIRST)} ${pick(LAST)}`, phone: `9${between(100000000, 999999999)}`, line1: `${between(1, 300)}, ${pick(STREETS)}`, ...(([city, state, pin]) => ({ city, state, pin }))(pick(CITIES)) }
      : c;

    const lineCount = chance(0.55) ? 1 : chance(0.7) ? 2 : 3;
    const chosen = new Map();
    while (chosen.size < lineCount) {
      const p = pick(weighted);
      const v = p.has_variants ? pick(variants.filter((x) => x.product_id === p.id)) : null;
      chosen.set(`${p.id}-${v?.id || 0}`, { p, v, qty: chance(0.85) ? 1 : 2 });
    }
    const lines = [...chosen.values()].map(({ p, v, qty }) => {
      const src = v || p;
      const unit = src.sale_price_paise != null && src.sale_price_paise < src.regular_price_paise ? src.sale_price_paise : src.regular_price_paise;
      return { p, v, qty, unit, total: unit * qty };
    });
    const subtotal = lines.reduce((s, l) => s + l.total, 0);
    let discount = 0;
    let couponRow = null;
    if (coupon && !guest && subtotal >= 99900 && !usedCoupon.has(c.id) && chance(0.3)) {
      discount = Math.min(Math.round(subtotal * 0.1), 30000);
      couponRow = coupon;
      usedCoupon.add(c.id);
    }
    const shippingMethod = chance(0.15) ? 'express' : 'standard';
    const totals = computeTotals({ subtotal, discount, shippingMethod, settings });
    const method = chance(0.55) ? 'cod' : 'dev_simulated';

    // Lifecycle based on age.
    let status;
    if (daysAgo >= 10) status = chance(0.08) ? 'cancelled' : chance(0.97) ? 'delivered' : 'shipped';
    else if (daysAgo >= 4) status = chance(0.06) ? 'cancelled' : pick(['delivered', 'delivered', 'shipped', 'shipped', 'processing']);
    else status = pick(['pending', 'pending', 'confirmed', 'processing', 'shipped', 'confirmed']);
    const steps = { pending: ['pending'], confirmed: ['pending', 'confirmed'], processing: ['pending', 'confirmed', 'processing'], shipped: ['pending', 'confirmed', 'processing', 'shipped'], delivered: ['pending', 'confirmed', 'processing', 'shipped', 'delivered'], cancelled: ['pending', 'cancelled'] }[status];
    let payment = method === 'dev_simulated' ? 'paid' : status === 'delivered' ? 'paid' : 'pending';
    if (status === 'cancelled') payment = method === 'cod' ? 'void' : daysAgo > 10 ? 'refunded' : 'refund_pending';

    let number;
    do { const d = placed.toISOString().slice(0, 10).replace(/-/g, '').slice(2); number = `QV${d}-${between(10000, 99999)}`; } while (usedNumbers.has(number));
    usedNumbers.add(number);
    const shipped = steps.includes('shipped');
    const carrier = shipped ? pick(CARRIERS) : null;
    const tracking = shipped ? `${carrier.slice(0, 2).toUpperCase()}${between(100000000, 999999999)}` : null;

    await transaction(async (tx) => {
      const r = await tx.q(
        `INSERT INTO orders (order_number, user_id, email, phone, customer_name, ship_line1, ship_city, ship_state, ship_postal_code, ship_country, shipping_method,
           subtotal_paise, discount_paise, shipping_paise, tax_paise, total_paise, coupon_id, coupon_code, payment_method, payment_status, fulfillment_status, carrier, tracking_number, placed_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'IN', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [number, buyer.id, buyer.email, buyer.phone, buyer.name, buyer.line1, buyer.city, buyer.state, buyer.pin, totals.shippingMethod.code,
          totals.subtotal, totals.discount, totals.shipping, totals.tax, totals.total, couponRow?.id ?? null, couponRow?.code ?? null, method, payment, status, carrier, tracking, placed],
      );
      const oid = r.insertId;
      for (const l of lines) {
        await tx.q(`INSERT INTO order_items (order_id, product_id, variant_id, product_name, product_slug, variant_name, sku, image_url, unit_price_paise, quantity, line_total_paise)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`, [oid, l.p.id, l.v?.id ?? null, l.p.name, l.p.slug, l.v?.name ?? null, l.v?.sku ?? l.p.sku, l.p.image_url, l.unit, l.qty, l.total]);
        if (status !== 'cancelled') await tx.q('UPDATE products SET units_sold = units_sold + ? WHERE id = ?', [l.qty, l.p.id]);
      }
      if (couponRow) {
        await tx.q('INSERT INTO coupon_usages (coupon_id, order_id, user_id, email, discount_paise, created_at) VALUES (?, ?, ?, ?, ?, ?)', [couponRow.id, oid, buyer.id, buyer.email, discount, placed]);
        await tx.q('UPDATE coupons SET used_count = used_count + 1 WHERE id = ?', [couponRow.id]);
      }
      let t = placed.getTime();
      const step = () => new Date((t += between(4, 30) * 3600_000) > now ? now : t);
      for (const [i, s] of steps.entries()) {
        const at = i === 0 ? placed : step();
        const note = { pending: 'Order placed', confirmed: 'Order confirmed', processing: 'Packed at warehouse', shipped: `Shipped via ${carrier} (${tracking})`, delivered: 'Delivered', cancelled: 'Cancelled at customer request' }[s];
        await tx.q("INSERT INTO order_status_history (order_id, kind, from_status, to_status, note, created_at) VALUES (?, 'fulfillment', ?, ?, ?, ?)", [oid, i ? steps[i - 1] : null, s, note, at]);
        if (s === 'delivered' && buyer.id) reviewsTodo.push({ userId: buyer.id, orderId: oid, at, lines });
      }
      if (method === 'dev_simulated') {
        await tx.q("INSERT INTO payments (order_id, provider, type, amount_paise, status, provider_reference, note, created_at) VALUES (?, 'dev_simulated', 'charge', ?, 'succeeded', ?, 'Demo payment — no money was charged', ?)", [oid, totals.total, `SIM-${crypto.randomBytes(6).toString('hex')}`, placed]);
        await tx.q("INSERT INTO order_status_history (order_id, kind, from_status, to_status, note, created_at) VALUES (?, 'payment', 'pending', 'paid', 'Online payment received', ?)", [oid, placed]);
        if (payment === 'refunded') {
          await tx.q("INSERT INTO payments (order_id, provider, type, amount_paise, status, provider_reference, note, created_at) VALUES (?, 'dev_simulated', 'refund', ?, 'succeeded', ?, 'Demo refund', ?)", [oid, totals.total, `RF-${crypto.randomBytes(5).toString('hex')}`, new Date(t)]);
        }
      } else {
        await tx.q("INSERT INTO payments (order_id, provider, type, amount_paise, status, note, created_at) VALUES (?, 'cod', 'charge', ?, ?, ?, ?)", [oid, totals.total, payment === 'paid' ? 'succeeded' : payment === 'void' ? 'failed' : 'pending', payment === 'paid' ? 'Cash collected on delivery' : 'To be collected on delivery', placed]);
        if (payment === 'paid') await tx.q("INSERT INTO order_status_history (order_id, kind, from_status, to_status, note, created_at) VALUES (?, 'payment', 'pending', 'paid', 'Cash collected on delivery', ?)", [oid, new Date(t)]);
      }
    });
  }

  console.log('Creating demo reviews…');
  const reviewed = new Set();
  let pendingLeft = 6;
  for (const o of reviewsTodo) {
    for (const l of o.lines) {
      const key = `${o.userId}-${l.p.id}`;
      if (reviewed.has(key) || !chance(0.6)) continue;
      reviewed.add(key);
      const rating = chance(0.62) ? 5 : chance(0.78) ? 4 : 3;
      const [title, body] = pick(REVIEW_POOL[rating]);
      const at = new Date(Math.min(now, o.at.getTime() + between(1, 9) * 86_400_000));
      const status = pendingLeft > 0 && at.getTime() > now - 6 * 86_400_000 ? (pendingLeft--, 'pending') : 'approved';
      await query('INSERT IGNORE INTO reviews (product_id, user_id, order_id, rating, title, body, is_verified_purchase, status, is_featured, created_at) VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?, ?)',
        [l.p.id, o.userId, o.orderId, rating, title, body, status, rating === 5 && chance(0.25) ? 1 : 0, at]);
    }
  }

  console.log('Creating demo enquiries and subscribers…');
  const enquiries = [
    ['contact', 'Order not received yet', 'My order was shipped 5 days ago but the tracking has not updated. Can you check?'],
    ['contact', 'Product suggestion', 'Which serum would you recommend for oily skin with dark spots?'],
    ['distributor', 'Distributorship for Kerala', 'I run a cosmetics retail chain with 6 stores in Kochi and would like to stock your products.'],
    ['distributor', 'Pharmacy partnership', 'We operate 12 pharmacies in Coimbatore and are interested in a distributor tie-up.'],
    ['contact', 'Bulk order for gifting', 'We need 50 Face Glow Combos for a corporate event. Is a bulk discount available?'],
    ['contact', 'COD not available for my PIN code', 'Checkout says COD is not available for my order. Please help.'],
  ];
  for (const [i, [type, subject, message]] of enquiries.entries()) {
    const c = customers[i * 3];
    await query("INSERT INTO enquiries (type, name, email, phone, city, subject, message, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
      [type, c.name, c.email, c.phone, c.city, subject, message, i < 4 ? 'new' : 'resolved', new Date(now - i * 2 * 86_400_000)]);
  }
  for (const c of customers.slice(0, 24)) await query("INSERT IGNORE INTO newsletter_subscribers (email, source, created_at) VALUES (?, 'footer', ?)", [c.email, c.created]);
}

async function recomputeStats() {
  await query(`UPDATE products p SET
      rating_avg = (SELECT ROUND(AVG(rating), 2) FROM reviews WHERE product_id = p.id AND status = 'approved'),
      rating_count = (SELECT COUNT(*) FROM reviews WHERE product_id = p.id AND status = 'approved')`);
}

async function clearDemo() {
  console.log('Removing demo customers, orders, reviews, enquiries and subscribers…');
  const like = `%@${DEMO_DOMAIN}`;
  await query('DELETE r FROM reviews r JOIN users u ON u.id = r.user_id WHERE u.email LIKE ?', [like]);
  await query('DELETE FROM orders WHERE email LIKE ?', [like]);
  await query('DELETE FROM users WHERE email LIKE ? AND is_staff = 0', [like]);
  await query('DELETE FROM enquiries WHERE email LIKE ?', [like]);
  await query('DELETE FROM newsletter_subscribers WHERE email LIKE ?', [like]);
  await query("UPDATE products p SET units_sold = (SELECT COALESCE(SUM(oi.quantity), 0) FROM order_items oi JOIN orders o ON o.id = oi.order_id WHERE oi.product_id = p.id AND o.fulfillment_status <> 'cancelled')");
  await query('UPDATE coupons c SET used_count = (SELECT COUNT(*) FROM coupon_usages cu WHERE cu.coupon_id = c.id)');
  await recomputeStats();
}

async function main() {
  if (process.argv.includes('--clear')) { await clearDemo(); console.log('Demo people data removed.'); return; }
  const admin = await one('SELECT u.id FROM users u WHERE u.is_staff = 1 ORDER BY u.id LIMIT 1');
  if (!admin || !(await one('SELECT id FROM products LIMIT 1'))) throw new Error('Run `npm run db:setup` (migrations + base seed) before the demo seed.');
  await fs.mkdir(SEED_DIR, { recursive: true });
  await enrichProducts();
  await setupCombos(admin.id);
  await setupIngredients();
  await setupBanners();
  await setupBlog();
  await setupContent(admin.id);
  await setupPeopleAndOrders();
  await recomputeStats();
  const counts = await one(`SELECT (SELECT COUNT(*) FROM orders WHERE email LIKE '%@${DEMO_DOMAIN}') AS orders, (SELECT COUNT(*) FROM products WHERE is_combo = 1) AS combos,
                                   (SELECT COUNT(*) FROM reviews) AS reviews, (SELECT COUNT(*) FROM banners) AS banners`);
  console.log(`\nDemo data ready: ${counts.orders} demo orders, ${counts.combos} combos, ${counts.reviews} reviews, ${counts.banners} banners.\nRemove demo customers/orders before launch with: npm run db:seed:demo -- --clear`);
}

main().catch((e) => { console.error(e); process.exitCode = 1; }).finally(closePool);
