/**
 * Idempotent seed: roles/permissions, staff accounts, catalogue, content and settings.
 * Safe to re-run — existing rows (matched by unique keys) are left unchanged.
 *
 * Deliberately NOT seeded: orders, customers' reviews and sales figures. Those must
 * come from real activity so dashboards and testimonials are never fabricated.
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import bcrypt from 'bcryptjs';
import { getPool, query, one, transaction, closePool } from './pool.js';
import { PERMISSIONS, ROLES } from '../lib/permissions.js';
import { DEFAULT_SETTINGS } from '../services/settings.js';
import { CONTENT_SCHEMAS } from '../services/content.js';
import { UPLOAD_DIR } from '../lib/storage.js';
import { productArtwork, textureArtwork, sceneArtwork } from './artwork.js';
import { config } from '../config.js';
import { pathToFileURL } from 'node:url';

const SEED_DIR = path.join(UPLOAD_DIR, 'seed');
const img = (name) => `${config.storage.publicPath}/seed/${name}`;
async function writeSvg(name, svg) { await fs.writeFile(path.join(SEED_DIR, name), svg, 'utf8'); return img(name); }

// ---------------- Catalogue definition ----------------
export const CATEGORIES = [
  { slug: 'skincare', name: 'Skincare', care: 'skincare', sort: 1, description: 'Gentle cleansers, serums and moisturisers for everyday skin comfort.' },
  { slug: 'cleansers', name: 'Cleansers', parent: 'skincare', care: 'skincare', sort: 1, description: 'Low-foam, comfortable cleansers.' },
  { slug: 'serums', name: 'Serums & Treatments', parent: 'skincare', care: 'skincare', sort: 2, description: 'Targeted serums and treatments.' },
  { slug: 'moisturisers', name: 'Moisturisers & SPF', parent: 'skincare', care: 'skincare', sort: 3, description: 'Daily hydration and sun protection.' },
  { slug: 'haircare', name: 'Haircare', care: 'haircare', sort: 2, description: 'Scalp-first care for cleaner roots and softer lengths.' },
  { slug: 'shampoo-conditioner', name: 'Shampoo & Conditioner', parent: 'haircare', care: 'haircare', sort: 1, description: 'Everyday wash-day essentials.' },
  { slug: 'scalp-treatments', name: 'Scalp & Treatments', parent: 'haircare', care: 'haircare', sort: 2, description: 'Tonics, masks and leave-ins.' },
  { slug: 'bodycare', name: 'Bodycare', care: 'bodycare', sort: 3, description: 'Washes, lotions and oils with a quiet botanical character.' },
  { slug: 'bundles', name: 'Sets & Bundles', care: 'skincare', sort: 4, description: 'Thoughtfully paired sets at a better price.' },
];

export const ATTRIBUTES = {
  skin_type: [['all', 'All skin types'], ['normal', 'Normal'], ['dry', 'Dry'], ['oily', 'Oily'], ['combination', 'Combination'], ['sensitive', 'Sensitive']],
  hair_type: [['all', 'All hair types'], ['dry', 'Dry'], ['oily', 'Oily scalp'], ['curly', 'Curly / wavy'], ['fine', 'Fine'], ['colour-treated', 'Colour-treated']],
  benefit: [
    ['hydration', 'Hydration'], ['brightening', 'Brightening'], ['oil-control', 'Oil control'], ['soothing', 'Soothing'],
    ['barrier-support', 'Barrier support'], ['exfoliation', 'Gentle exfoliation'], ['sun-protection', 'Sun protection'],
    ['scalp-balance', 'Scalp balance'], ['frizz-control', 'Frizz control'], ['strengthening', 'Strengthening'],
    ['nourishing', 'Nourishing'], ['smoothing', 'Smoothing'], ['softening', 'Softening'],
  ],
  preference: [
    ['fragrance-free', 'Fragrance-free'], ['vegan', 'Vegan'], ['sulfate-free', 'Sulfate-free'], ['silicone-free', 'Silicone-free'],
    ['alcohol-free', 'Alcohol-free'], ['non-comedogenic', 'Non-comedogenic'], ['paraben-free', 'Paraben-free'],
  ],
};

// price values in rupees; sale optional; stock per SKU.
export const PRODUCTS = [
  // ---- Skincare ----
  { name: 'Moss Dew Gel Cleanser', cat: 'cleansers', care: 'skincare', shape: 'pump', sub: '150 ml gel cleanser', price: 549, stock: 64, size: '150 ml',
    step: 'cleanse', time: 'both', skin: ['oily', 'combination', 'normal'], benefit: ['oil-control', 'hydration'], pref: ['vegan', 'fragrance-free', 'sulfate-free', 'paraben-free'],
    flags: ['bestseller'], short: 'A clear, low-foam gel that lifts excess oil and sunscreen while leaving skin comfortable.',
    ingredients: 'Aqua, Glycerin, Coco-Glucoside, Aloe Barbadensis Leaf Juice, Panthenol, Zinc PCA, Centella Asiatica Extract, Xanthan Gum, Sodium Benzoate, Citric Acid',
    usage: 'Massage one pump onto damp skin for 30 seconds, morning and evening. Rinse with lukewarm water.' },
  { name: 'Oat Milk Cream Cleanser', cat: 'cleansers', care: 'skincare', shape: 'tube', sub: '120 ml cream cleanser', price: 599, sale: 499, stock: 38, size: '120 ml',
    step: 'cleanse', time: 'both', skin: ['dry', 'sensitive', 'normal'], benefit: ['soothing', 'barrier-support'], pref: ['fragrance-free', 'paraben-free'],
    flags: [], short: 'A cushiony cream cleanser with colloidal oat for skin that feels tight after washing.',
    ingredients: 'Aqua, Caprylic/Capric Triglyceride, Glycerin, Avena Sativa (Oat) Kernel Flour, Cetearyl Alcohol, Glyceryl Stearate, Ceramide NP, Allantoin, Phenoxyethanol',
    usage: 'Apply to dry or damp skin, massage gently, then rinse or remove with a soft cloth.' },
  { name: 'Rainleaf Hydration Serum', cat: 'serums', care: 'skincare', shape: 'dropper', sub: 'multi-weight hyaluronic serum', stock: 0, size: null,
    variants: [{ name: '15 ml', price: 749, stock: 40 }, { name: '30 ml', price: 1199, sale: 1049, stock: 25 }],
    step: 'treat', time: 'both', skin: ['all'], benefit: ['hydration', 'softening'], pref: ['vegan', 'fragrance-free', 'alcohol-free'],
    flags: ['bestseller', 'featured'], short: 'A watery serum with three weights of hyaluronic acid for plump, bouncy-feeling skin.',
    ingredients: 'Aqua, Glycerin, Sodium Hyaluronate, Hydrolyzed Sodium Hyaluronate, Sodium Acetylated Hyaluronate, Betaine, Tremella Fuciformis Extract, Panthenol, Phenoxyethanol, Ethylhexylglycerin',
    usage: 'Apply 3–4 drops to damp skin after cleansing, then follow with moisturiser.' },
  { name: 'Saffron Glow Vitamin C Serum', cat: 'serums', care: 'skincare', shape: 'dropper', sub: '30 ml brightening serum', price: 1299, stock: 7, size: '30 ml',
    step: 'treat', time: 'am', skin: ['normal', 'combination', 'oily', 'dry'], benefit: ['brightening'], pref: ['vegan', 'paraben-free'],
    flags: ['new_arrival', 'featured'], short: 'A stable vitamin C derivative with saffron extract for a more even-looking glow.',
    ingredients: 'Aqua, Propanediol, 3-O-Ethyl Ascorbic Acid, Niacinamide, Crocus Sativus Flower Extract, Glycerin, Ferulic Acid, Tocopherol, Hydroxyethylcellulose, Phenoxyethanol',
    usage: 'Use in the morning after cleansing. Apply 3 drops and always follow with sunscreen.' },
  { name: 'Nightbloom Barrier Serum', cat: 'serums', care: 'skincare', shape: 'dropper', sub: '30 ml ceramide serum', price: 1099, stock: 22, size: '30 ml',
    step: 'treat', time: 'pm', skin: ['dry', 'sensitive'], benefit: ['barrier-support', 'soothing'], pref: ['fragrance-free', 'alcohol-free'],
    flags: [], short: 'A milky evening serum with ceramides and squalane to support a comfortable skin barrier.',
    ingredients: 'Aqua, Squalane, Glycerin, Ceramide NP, Ceramide AP, Phytosphingosine, Cholesterol, Madecassoside, Sodium Lauroyl Lactylate, Carbomer, Phenoxyethanol',
    usage: 'In the evening, smooth 3–4 drops over clean skin before moisturiser.' },
  { name: 'Cloudsoft Daily Moisturiser', cat: 'moisturisers', care: 'skincare', shape: 'jar', sub: '50 g gel-cream', price: 699, stock: 55, size: '50 g',
    step: 'moisturize', time: 'both', skin: ['normal', 'combination', 'oily'], benefit: ['hydration'], pref: ['non-comedogenic', 'vegan', 'fragrance-free'],
    flags: ['bestseller'], short: 'A light gel-cream that sinks in fast and keeps skin hydrated without a heavy finish.',
    ingredients: 'Aqua, Glycerin, Squalane, Niacinamide, Sodium Hyaluronate, Cucumis Sativus Fruit Extract, Acrylates/C10-30 Alkyl Acrylate Crosspolymer, Phenoxyethanol',
    usage: 'Apply a pea-sized amount to face and neck morning and evening.' },
  { name: 'Shea Cocoon Night Cream', cat: 'moisturisers', care: 'skincare', shape: 'jar', sub: '50 g rich cream', price: 899, stock: 4, size: '50 g',
    step: 'moisturize', time: 'pm', skin: ['dry'], benefit: ['nourishing', 'barrier-support'], pref: ['paraben-free'],
    flags: [], short: 'A rich, balmy night cream with shea butter and oat lipids for very dry skin.',
    ingredients: 'Aqua, Butyrospermum Parkii (Shea) Butter, Caprylic/Capric Triglyceride, Glycerin, Cetearyl Alcohol, Avena Sativa Kernel Oil, Ceramide NP, Tocopherol, Parfum, Phenoxyethanol',
    usage: 'Warm a small amount between fingertips and press onto skin as the last step of your evening routine.' },
  { name: 'Sunveil SPF 50 Fluid', cat: 'moisturisers', care: 'skincare', shape: 'tube', sub: '50 ml SPF 50 PA++++', price: 799, stock: 80, size: '50 ml',
    step: 'protect', time: 'am', skin: ['all'], benefit: ['sun-protection'], pref: ['non-comedogenic', 'fragrance-free'],
    flags: ['bestseller', 'featured'], short: 'A sheer, non-greasy daily sunscreen fluid that layers well under makeup.',
    ingredients: 'Aqua, Homosalate, Ethylhexyl Salicylate, Bis-Ethylhexyloxyphenol Methoxyphenyl Triazine, Diethylamino Hydroxybenzoyl Hexyl Benzoate, Glycerin, Silica, Tocopherol, Phenoxyethanol',
    usage: 'Apply generously as the last step of your morning routine, 15 minutes before sun exposure. Reapply every 2 hours outdoors.' },
  { name: 'Riverstone PHA Exfoliant', cat: 'serums', care: 'skincare', shape: 'bottle', sub: '100 ml gentle exfoliating toner', price: 949, stock: 18, size: '100 ml',
    step: 'exfoliate', time: 'pm', skin: ['normal', 'oily', 'combination'], benefit: ['exfoliation', 'brightening'], pref: ['vegan', 'alcohol-free'],
    flags: [], short: 'A gentle polyhydroxy acid toner that smooths texture without stinging.',
    ingredients: 'Aqua, Gluconolactone, Lactobionic Acid, Glycerin, Panthenol, Allantoin, Sodium Hydroxide, Phenoxyethanol',
    usage: 'Two to three evenings a week, sweep over clean skin with a cotton pad. Do not use on the same evening as other exfoliants. Use sunscreen daily.' },
  { name: 'Juniper Clay Mask', cat: 'serums', care: 'skincare', shape: 'jar', sub: '75 g clay mask', price: 649, stock: 30, size: '75 g',
    skin: ['oily', 'combination'], benefit: ['oil-control'], pref: ['vegan'],
    flags: ['new_arrival'], short: 'A creamy kaolin and green clay mask that leaves skin feeling clean and matte.',
    ingredients: 'Aqua, Kaolin, Illite, Glycerin, Juniperus Communis Fruit Extract, Zinc PCA, Xanthan Gum, Phenoxyethanol',
    usage: 'Apply an even layer to clean skin, leave for 10 minutes, then rinse with lukewarm water. Use once or twice a week.' },

  // ---- Haircare ----
  { name: 'Hibiscus Calm Scalp Shampoo', cat: 'shampoo-conditioner', care: 'haircare', shape: 'pump', sub: '250 ml shampoo', price: 549, stock: 48, size: '250 ml',
    step: 'shampoo', hair: ['oily', 'fine', 'all'], benefit: ['scalp-balance'], pref: ['sulfate-free', 'paraben-free'],
    flags: ['bestseller'], short: 'A clarifying yet gentle shampoo with hibiscus and zinc for a fresher-feeling scalp.',
    ingredients: 'Aqua, Sodium Cocoyl Isethionate, Cocamidopropyl Betaine, Hibiscus Sabdariffa Flower Extract, Zinc PCA, Panthenol, Guar Hydroxypropyltrimonium Chloride, Parfum, Sodium Benzoate',
    usage: 'Massage into wet scalp, lather, and rinse thoroughly. Repeat if needed.' },
  { name: 'Amla Repair Shampoo', cat: 'shampoo-conditioner', care: 'haircare', shape: 'bottle', sub: '250 ml shampoo', price: 599, stock: 36, size: '250 ml',
    step: 'shampoo', hair: ['dry', 'colour-treated', 'curly'], benefit: ['strengthening', 'nourishing'], pref: ['sulfate-free', 'silicone-free'],
    flags: [], short: 'A creamy, sulfate-free shampoo with amla and rice protein for dry or colour-treated hair.',
    ingredients: 'Aqua, Sodium Lauroyl Methyl Isethionate, Coco-Betaine, Emblica Officinalis Fruit Extract, Hydrolyzed Rice Protein, Glycerin, Parfum, Sodium Benzoate',
    usage: 'Work into wet hair from roots to ends and rinse well.' },
  { name: 'Coconut Cloud Conditioner', cat: 'shampoo-conditioner', care: 'haircare', shape: 'tube', sub: '200 ml conditioner', price: 599, stock: 42, size: '200 ml',
    step: 'condition', hair: ['dry', 'curly'], benefit: ['frizz-control', 'nourishing', 'smoothing'], pref: ['silicone-free'],
    flags: ['featured'], short: 'A slip-rich conditioner with coconut and murumuru butter for softer, more defined lengths.',
    ingredients: 'Aqua, Cetearyl Alcohol, Behentrimonium Chloride, Cocos Nucifera Oil, Astrocaryum Murumuru Seed Butter, Glycerin, Panthenol, Parfum, Phenoxyethanol',
    usage: 'After shampooing, apply to mid-lengths and ends, leave for 2–3 minutes, then rinse.' },
  { name: 'Featherlight Rice Water Conditioner', cat: 'shampoo-conditioner', care: 'haircare', shape: 'bottle', sub: '200 ml conditioner', price: 549, stock: 9, size: '200 ml',
    step: 'condition', hair: ['fine', 'oily', 'all'], benefit: ['strengthening'], pref: ['vegan', 'silicone-free'],
    flags: ['new_arrival'], short: 'A weightless conditioner with fermented rice water that detangles without flattening roots.',
    ingredients: 'Aqua, Cetearyl Alcohol, Oryza Sativa (Rice) Ferment Filtrate, Behentrimonium Methosulfate, Hydrolyzed Rice Protein, Glycerin, Phenoxyethanol',
    usage: 'Apply to lengths and ends only, rinse after one minute.' },
  { name: 'Rosemary Root Scalp Tonic', cat: 'scalp-treatments', care: 'haircare', shape: 'dropper', sub: '60 ml leave-on tonic', price: 899, stock: 27, size: '60 ml',
    step: 'scalp', hair: ['all'], benefit: ['scalp-balance', 'strengthening'], pref: ['vegan', 'silicone-free'],
    flags: ['featured'], short: 'A lightweight leave-on scalp tonic with rosemary and caffeine for a refreshed scalp routine.',
    ingredients: 'Aqua, Propanediol, Rosmarinus Officinalis Leaf Extract, Caffeine, Niacinamide, Panthenol, Menthol, Phenoxyethanol',
    usage: 'Part hair and apply a few drops directly to the scalp. Massage gently. Do not rinse.' },
  { name: 'Argan Bond Hair Mask', cat: 'scalp-treatments', care: 'haircare', shape: 'jar', sub: '200 g weekly mask', price: 849, sale: 699, stock: 21, size: '200 g',
    step: 'hair-treat', hair: ['dry', 'colour-treated', 'curly'], benefit: ['nourishing', 'smoothing'], pref: ['paraben-free'],
    flags: [], short: 'A rich weekly mask with argan oil and amino acids for smoother, more manageable hair.',
    ingredients: 'Aqua, Cetearyl Alcohol, Argania Spinosa Kernel Oil, Behentrimonium Chloride, Hydrolyzed Keratin, Arginine, Glycerin, Parfum, Phenoxyethanol',
    usage: 'Once a week, apply to clean, damp lengths, leave for 10 minutes, then rinse.' },
  { name: 'Curl Ritual Leave-in Cream', cat: 'scalp-treatments', care: 'haircare', shape: 'tube', sub: '150 ml leave-in', price: 649, stock: 0, size: '150 ml',
    hair: ['curly'], benefit: ['frizz-control'], pref: ['silicone-free', 'vegan'],
    flags: [], short: 'A leave-in cream that helps define curls and tame frizz between wash days.',
    ingredients: 'Aqua, Glycerin, Cetearyl Alcohol, Linum Usitatissimum Seed Extract, Aloe Barbadensis Leaf Juice, Butyrospermum Parkii Butter, Phenoxyethanol',
    usage: 'Rake through damp hair, scrunch, and air-dry or diffuse.' },

  // ---- Bodycare ----
  { name: 'Vetiver Rain Body Wash', cat: 'bodycare', care: 'bodycare', shape: 'pump', sub: 'sulfate-free body wash', stock: 0, size: null,
    variants: [{ name: '250 ml', price: 449, stock: 50 }, { name: '500 ml', price: 749, stock: 6 }],
    step: 'body-cleanse', skin: ['all', 'normal', 'oily'], benefit: ['hydration'], pref: ['sulfate-free', 'vegan'],
    flags: ['bestseller', 'featured'], short: 'A fresh, earthy body wash with vetiver and glycerin that rinses clean and never squeaky.',
    ingredients: 'Aqua, Sodium Cocoyl Glycinate, Cocamidopropyl Betaine, Glycerin, Vetiveria Zizanoides Root Oil, Aloe Barbadensis Leaf Juice, Parfum, Sodium Benzoate',
    usage: 'Lather onto wet skin in the shower and rinse.' },
  { name: 'Oat & Honey Body Wash', cat: 'bodycare', care: 'bodycare', shape: 'bottle', sub: '300 ml cream wash', price: 499, stock: 33, size: '300 ml',
    step: 'body-cleanse', skin: ['dry', 'sensitive'], benefit: ['soothing', 'softening'], pref: ['fragrance-free', 'sulfate-free'],
    flags: [], short: 'A creamy, fragrance-free wash with oat and honey for dry or easily irritated skin.',
    ingredients: 'Aqua, Sodium Lauroyl Sarcosinate, Glycerin, Avena Sativa Kernel Flour, Mel (Honey), Coco-Glucoside, Panthenol, Sodium Benzoate',
    usage: 'Apply to wet skin, massage gently and rinse well.' },
  { name: 'Kokum Butter Body Lotion', cat: 'bodycare', care: 'bodycare', shape: 'pump', sub: '250 ml body lotion', price: 649, stock: 41, size: '250 ml',
    step: 'body-moisturize', skin: ['dry', 'normal'], benefit: ['nourishing', 'softening'], pref: ['paraben-free'],
    flags: ['bestseller'], short: 'A fast-absorbing lotion with kokum butter and niacinamide for soft, comfortable skin all day.',
    ingredients: 'Aqua, Garcinia Indica Seed Butter, Glycerin, Caprylic/Capric Triglyceride, Niacinamide, Cetearyl Alcohol, Dimethicone, Parfum, Phenoxyethanol',
    usage: 'Smooth over body after showering, while skin is still slightly damp.' },
  { name: 'Aloe Mist Gel Lotion', cat: 'bodycare', care: 'bodycare', shape: 'tube', sub: '200 ml gel lotion', price: 599, stock: 3, size: '200 ml',
    step: 'body-moisturize', skin: ['oily', 'normal', 'all'], benefit: ['hydration', 'soothing'], pref: ['vegan', 'non-comedogenic'],
    flags: ['new_arrival'], short: 'A cooling, non-sticky gel lotion with aloe for humid days.',
    ingredients: 'Aloe Barbadensis Leaf Juice, Aqua, Glycerin, Propanediol, Sodium Hyaluronate, Cucumis Sativus Fruit Extract, Carbomer, Phenoxyethanol',
    usage: 'Apply to clean skin whenever it needs a lightweight layer of hydration.' },
  { name: 'Coffee Seed Body Polish', cat: 'bodycare', care: 'bodycare', shape: 'jar', sub: '200 g body polish', price: 699, stock: 26, size: '200 g',
    step: 'body-exfoliate', skin: ['normal', 'oily', 'dry'], benefit: ['exfoliation', 'softening'], pref: ['vegan'],
    flags: [], short: 'A sugar and fine coffee polish that buffs away dryness and leaves a light oil veil.',
    ingredients: 'Sucrose, Helianthus Annuus Seed Oil, Coffea Arabica Seed Powder, Butyrospermum Parkii Butter, Tocopherol, Parfum',
    usage: 'Two or three times a week, massage onto wet skin in circular motions and rinse. Avoid broken or irritated skin.' },
  { name: 'Firming Ritual Body Oil', cat: 'bodycare', care: 'bodycare', shape: 'dropper', sub: '100 ml dry oil', price: 999, stock: 15, size: '100 ml',
    step: 'body-treat', skin: ['dry', 'normal'], benefit: ['nourishing', 'softening'], pref: ['vegan'],
    flags: [], short: 'A silky dry oil with sesame, jojoba and pink pepper for smooth, glowing-looking skin.',
    ingredients: 'Sesamum Indicum Seed Oil, Simmondsia Chinensis Seed Oil, Caprylic/Capric Triglyceride, Schinus Molle Fruit Oil, Tocopherol, Parfum',
    usage: 'Massage a few drops onto damp skin after showering.' },

  // ---- Bundles ----
  { name: 'The Daily Skin Edit', cat: 'bundles', care: 'skincare', shape: 'set', sub: 'cleanser + moisturiser + SPF', price: 2047, sale: 1799, stock: 12, size: '3-piece set',
    skin: ['normal', 'combination', 'oily'], benefit: ['hydration', 'sun-protection', 'oil-control'], pref: ['fragrance-free', 'vegan'],
    flags: ['featured'], short: 'Moss Dew Gel Cleanser, Cloudsoft Daily Moisturiser and Sunveil SPF 50 Fluid — a complete daily trio.',
    ingredients: 'See individual products for full ingredient lists.', usage: null },
  { name: 'Scalp Reset Duo', cat: 'bundles', care: 'haircare', shape: 'set', sub: 'shampoo + scalp tonic', price: 1448, sale: 1249, stock: 10, size: '2-piece set',
    hair: ['oily', 'all'], benefit: ['scalp-balance', 'strengthening'], pref: ['sulfate-free'],
    flags: [], short: 'Hibiscus Calm Scalp Shampoo with Rosemary Root Scalp Tonic, paired for a scalp-first wash day.',
    ingredients: 'See individual products for full ingredient lists.', usage: null },

  // ---- Draft (not visible on the storefront) ----
  { name: 'Midnight Lip Treatment', cat: 'moisturisers', care: 'skincare', shape: 'tube', sub: '10 g lip balm', price: 449, stock: 0, size: '10 g', status: 'draft',
    skin: ['all'], benefit: ['nourishing'], pref: [], flags: [], short: 'An overnight lip balm — coming soon.', ingredients: null, usage: null },
];

export const slugify = (s) => s.toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
export const skuFor = (name) => `QV-${name.split(/\s+/).filter((w) => /^[A-Za-z]/.test(w)).map((w) => w[0]).join('').toUpperCase()}-${name.length}`;

// ---------------- Content ----------------
export function content(categoryIds) {
  return {
    announcement: { enabled: true, messages: [
      { text: 'Free standard delivery on orders over ₹999', href: '/pages/shipping' },
      { text: 'New: build a routine matched to your skin in under a minute', href: '/build-your-routine' },
    ] },
    hero: {
      eyebrow: 'Everyday care, thoughtfully made',
      title: 'Quiet formulas for skin, hair and body',
      subtitle: 'Botanical-led essentials with clear ingredient lists, comfortable textures and nothing you don’t need.',
      image_url: img('hero.svg'), image_alt: 'Three Qirevane bottles on a soft green background',
      cta_label: 'Shop bestsellers', cta_href: '/shop?flag=bestseller',
      secondary_cta_label: 'Build your routine', secondary_cta_href: '/build-your-routine',
    },
    promo_banners: { items: [
      { eyebrow: 'Body edit', title: 'Wash-day rituals for every body', body: 'Sulfate-free washes, rich lotions and a silky dry oil.', image_url: img('promo-body.svg'), image_alt: 'Bodycare bottles', cta_label: 'Explore bodycare', cta_href: '/collections/bodycare', tone: 'clay', enabled: true },
      { eyebrow: 'Sets', title: 'Better together, better value', body: 'Curated pairs and trios for an easy start.', image_url: img('promo-sets.svg'), image_alt: 'A three-piece skincare set', cta_label: 'Shop sets', cta_href: '/collections/bundles', tone: 'sage', enabled: true },
    ] },
    featured_categories: { title: 'Shop by care', subtitle: 'Start with what you need today.', category_ids: categoryIds },
    home_collections: { items: [
      { title: 'Bestsellers', subtitle: 'The products our customers reorder most.', rule: { type: 'flag', value: 'bestseller' }, limit: 4, enabled: true },
      { title: 'New arrivals', subtitle: 'Fresh additions to the Qirevane shelf.', rule: { type: 'flag', value: 'new' }, limit: 4, enabled: true },
      { title: 'Haircare essentials', subtitle: 'Scalp-first care for every hair type.', rule: { type: 'category', value: 'haircare' }, limit: 4, enabled: true },
    ] },
    routine_promo: { eyebrow: 'Routine builder', title: 'Your routine, built around you', body: 'Answer six quick questions about your skin or hair, goals and budget. We’ll match real products from our shelf into a simple or complete routine — and explain every pick.', cta_label: 'Build my routine', image_url: img('routine.svg'), image_alt: 'Morning and evening skincare products' },
    finder_promo: { eyebrow: 'Product finder', title: 'Not sure where to start?', body: 'Tell us your type, goals and budget, and we’ll show the closest matches from our current range.', cta_label: 'Find my products' },
    benefits: { title: 'What goes into every bottle', items: [
      { title: 'Clear ingredient lists', body: 'Full INCI lists on every product page — no hidden blends.', icon: 'flask' },
      { title: 'Comfort-first textures', body: 'Formulas designed to feel good enough to use every day.', icon: 'drop' },
      { title: 'Botanical, with purpose', body: 'Plant extracts chosen for function, alongside proven actives.', icon: 'leaf' },
      { title: 'Lighter packaging', body: 'Recyclable bottles and refill-friendly sizes where possible.', icon: 'recycle' },
    ] },
    brand_story: {
      eyebrow: 'Our story', title: 'Made for the everyday, not the occasional',
      body: 'Qirevane began with a simple idea: the products you reach for every morning and night deserve the most care. We keep our range small, our formulas focused and our labels honest — so choosing what works for you feels calm, not complicated.',
      image_url: img('story.svg'), image_alt: 'Qirevane products with botanical leaves', cta_label: 'Read more', cta_href: '/pages/about',
    },
    trust: { items: [
      { title: 'Free delivery over ₹999', body: 'Standard delivery across India.', icon: 'truck' },
      { title: '14-day returns', body: 'On unopened products.', icon: 'return' },
      { title: 'Secure checkout', body: 'We never store card details.', icon: 'lock' },
      { title: 'Real people, real help', body: 'Mon–Sat, 10am–6pm IST.', icon: 'chat' },
    ] },
    testimonials: { title: 'From our customers', subtitle: 'Approved reviews from verified purchases.', max: 6 },
    faqs: { title: 'Questions, answered', items: [
      { q: 'How do the Product Finder and Routine Builder choose products?', a: 'They compare your answers with the attributes recorded for each product in our catalogue — skin or hair type, benefits, preferences and price — and rank matches with a transparent score. They are shopping aids, not medical or dermatological advice.' },
      { q: 'Are your products suitable for sensitive skin?', a: 'Products tagged for sensitive skin are formulated without added fragrance where noted. Everyone’s skin is different, so we recommend a patch test before first use and consulting a doctor for any skin condition.' },
      { q: 'How long does delivery take?', a: 'Standard delivery usually takes 3–6 business days; express delivery takes 1–2 business days in metro cities.' },
      { q: 'Can I return a product?', a: 'Unopened products can be returned within 14 days of delivery. See our returns policy for details.' },
      { q: 'Do you offer cash on delivery?', a: 'Yes, cash on delivery is available on eligible orders.' },
    ] },
    newsletter: { title: 'Notes from Qirevane', body: 'New launches, routine tips and the occasional offer. No spam — unsubscribe any time.' },
    footer: {
      blurb: 'Qirevane is a fictional personal-care brand created for a website assessment. Products and content are illustrative.',
      columns: [
        { title: 'Shop', links: [{ label: 'Skincare', href: '/collections/skincare' }, { label: 'Haircare', href: '/collections/haircare' }, { label: 'Bodycare', href: '/collections/bodycare' }, { label: 'Sets & Bundles', href: '/collections/bundles' }] },
        { title: 'Discover', links: [{ label: 'Build your routine', href: '/build-your-routine' }, { label: 'Find your products', href: '/find-your-products' }, { label: 'About us', href: '/pages/about' }] },
        { title: 'Help', links: [{ label: 'Shipping', href: '/pages/shipping' }, { label: 'Returns', href: '/pages/returns' }, { label: 'Privacy', href: '/pages/privacy' }, { label: 'Terms', href: '/pages/terms' }] },
      ],
      socials: [{ network: 'instagram', href: 'https://instagram.com/' }, { network: 'youtube', href: 'https://youtube.com/' }, { network: 'pinterest', href: 'https://pinterest.com/' }],
      legal: '© Qirevane. All rights reserved.',
    },
  };
}

export const PAGES = [
  { slug: 'about', title: 'About Qirevane', body: '<p>Qirevane is a fictional personal-care brand built as a full-stack e-commerce demonstration. We imagine a small, focused range of everyday skin, hair and body care with clear ingredient lists and comfortable textures.</p><h2>How we choose ingredients</h2><p>Every product page lists its full ingredients. Our recommendation tools only use the information recorded in our catalogue.</p>' },
  { slug: 'shipping', title: 'Shipping policy', body: '<p>We deliver across India.</p><ul><li><strong>Standard delivery</strong> — 3–6 business days, free on orders over ₹999 (otherwise ₹79).</li><li><strong>Express delivery</strong> — 1–2 business days in metro cities, ₹149.</li></ul><p>Orders placed before 2pm IST on business days are dispatched the same day. You will receive a tracking number once your order ships.</p>' },
  { slug: 'returns', title: 'Returns & refunds', body: '<p>Unopened products in their original packaging can be returned within 14 days of delivery.</p><p>Refunds are issued to the original payment method once the return is received and inspected. For cash-on-delivery orders, refunds are made by bank transfer.</p><p>If an item arrives damaged, contact us within 48 hours with a photo and we will arrange a replacement.</p>' },
  { slug: 'privacy', title: 'Privacy policy', body: '<p>We collect only the information needed to process your orders and run your account: your name, contact details, delivery addresses and order history.</p><p>We never store payment card details. Passwords are stored as one-way hashes.</p><p>You can update your details from your account at any time, or contact us to request deletion.</p>' },
  { slug: 'terms', title: 'Terms of service', body: '<p>By using this website you agree to these terms. Product information and recommendations are provided for general guidance only and are not medical advice. Always read the label and patch test new products.</p><p>Prices are in Indian Rupees and include GST unless stated otherwise.</p>' },
];

// ---------------- Seed runner ----------------
async function main() {
  await fs.mkdir(SEED_DIR, { recursive: true });
  console.log('Seeding roles and permissions…');
  for (const [code, description] of Object.entries(PERMISSIONS)) await query('INSERT INTO permissions (code, description) VALUES (?, ?) ON DUPLICATE KEY UPDATE description = VALUES(description)', [code, description]);
  for (const [code, r] of Object.entries(ROLES)) {
    await query('INSERT INTO roles (code, name, description) VALUES (?, ?, ?) ON DUPLICATE KEY UPDATE name = VALUES(name), description = VALUES(description)', [code, r.name, r.description]);
    const role = await one('SELECT id FROM roles WHERE code = ?', [code]);
    await query('DELETE FROM role_permissions WHERE role_id = ?', [role.id]);
    for (const p of r.permissions) await query('INSERT INTO role_permissions (role_id, permission_id) SELECT ?, id FROM permissions WHERE code = ?', [role.id, p]);
  }

  console.log('Seeding staff accounts…');
  const pw = process.env.SEED_ADMIN_PASSWORD;
  if (!pw || pw.length < 12) throw new Error('Set SEED_ADMIN_PASSWORD (at least 12 characters) in server/.env before seeding.');
  const hash = await bcrypt.hash(pw, 12);
  const adminEmail = (process.env.SEED_ADMIN_EMAIL || 'admin@qirevane.test').toLowerCase();
  const domain = adminEmail.split('@')[1];
  const staff = [
    { email: adminEmail, first: 'Asha', last: 'Admin', role: 'super_admin' },
    { email: `products@${domain}`, first: 'Priya', last: 'Products', role: 'product_manager' },
    { email: `orders@${domain}`, first: 'Omar', last: 'Orders', role: 'order_manager' },
    { email: `content@${domain}`, first: 'Chitra', last: 'Content', role: 'content_manager' },
  ];
  for (const s of staff) {
    await query('INSERT IGNORE INTO users (email, password_hash, first_name, last_name, is_staff) VALUES (?, ?, ?, ?, 1)', [s.email, hash, s.first, s.last]);
    const u = await one('SELECT id FROM users WHERE email = ?', [s.email]);
    await query('INSERT IGNORE INTO user_roles (user_id, role_id) SELECT ?, id FROM roles WHERE code = ?', [u.id, s.role]);
  }

  console.log('Seeding attributes…');
  for (const [type, list] of Object.entries(ATTRIBUTES)) {
    for (const [i, [value, label]] of list.entries()) await query('INSERT INTO attribute_options (type, value, label, sort_order) VALUES (?, ?, ?, ?) ON DUPLICATE KEY UPDATE label = VALUES(label)', [type, value, label, i]);
  }
  const options = await query('SELECT id, type, value FROM attribute_options');
  const optId = (type, value) => options.find((o) => o.type === type && o.value === value)?.id;

  console.log('Generating artwork & categories…');
  await writeSvg('hero.svg', sceneArtwork({ care: 'skincare', width: 1600, height: 1100 }));
  await writeSvg('routine.svg', sceneArtwork({ care: 'bundle', width: 1200, height: 1000 }));
  await writeSvg('story.svg', sceneArtwork({ care: 'bodycare', width: 1200, height: 1000 }));
  await writeSvg('promo-body.svg', sceneArtwork({ care: 'bodycare', width: 1200, height: 800 }));
  await writeSvg('promo-sets.svg', sceneArtwork({ care: 'haircare', width: 1200, height: 800 }));
  const catIds = {};
  for (const c of CATEGORIES.filter((x) => !x.parent).concat(CATEGORIES.filter((x) => x.parent))) {
    const imageUrl = await writeSvg(`cat-${c.slug}.svg`, sceneArtwork({ care: c.slug === 'bundles' ? 'bundle' : c.care, width: 900, height: 1100 }));
    await query(
      'INSERT INTO categories (name, slug, parent_id, description, image_url, sort_order) VALUES (?, ?, ?, ?, ?, ?) ON DUPLICATE KEY UPDATE id = LAST_INSERT_ID(id)',
      [c.name, c.slug, c.parent ? catIds[c.parent] : null, c.description, imageUrl, c.sort],
    );
    catIds[c.slug] = (await one('SELECT id FROM categories WHERE slug = ?', [c.slug])).id;
  }

  console.log('Seeding products…');
  const admin = await one('SELECT id FROM users WHERE email = ?', [adminEmail]);
  for (const p of PRODUCTS) {
    const slug = slugify(p.name);
    if (await one('SELECT id FROM products WHERE slug = ?', [slug])) continue;
    const care = p.cat === 'bundles' ? 'bundle' : p.care;
    const front = await writeSvg(`${slug}.svg`, productArtwork({ name: p.name, care, shape: p.shape, sub: p.sub }));
    const texture = await writeSvg(`${slug}-texture.svg`, textureArtwork({ care, sub: p.sub }));
    const hasVariants = !!p.variants?.length;
    const cheapest = hasVariants ? [...p.variants].sort((a, b) => (a.sale ?? a.price) - (b.sale ?? b.price))[0] : null;
    const regular = Math.round((hasVariants ? cheapest.price : p.price) * 100);
    const sale = hasVariants ? (cheapest.sale ? cheapest.sale * 100 : null) : p.sale ? p.sale * 100 : null;
    const stock = hasVariants ? p.variants.reduce((s, v) => s + v.stock, 0) : p.stock;
    const status = p.status || 'published';
    const sku = skuFor(p.name);
    await transaction(async (tx) => {
      const r = await tx.q(
        `INSERT INTO products (category_id, name, slug, sku, short_description, description_html, care_category, regular_price_paise, sale_price_paise,
           stock_quantity, has_variants, size_label, status, is_featured, is_bestseller, is_new_arrival, ingredients, usage_instructions,
           routine_step, routine_time, seo_description, published_at, created_by, updated_by)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [catIds[p.cat], p.name, slug, sku, p.short,
          `<p>${p.short}</p><p>Part of the Qirevane everyday range. Patch test before first use and discontinue if irritation occurs.</p>`,
          p.care, regular, sale, stock, hasVariants ? 1 : 0, p.size, status,
          p.flags.includes('featured') ? 1 : 0, p.flags.includes('bestseller') ? 1 : 0, p.flags.includes('new_arrival') ? 1 : 0,
          p.ingredients, p.usage, p.step || null, p.step ? p.time || null : null, p.short.slice(0, 160),
          status === 'published' ? new Date() : null, admin.id, admin.id],
      );
      const pid = r.insertId;
      await tx.q('INSERT INTO product_images (product_id, url, alt_text, sort_order) VALUES (?, ?, ?, 0), (?, ?, ?, 1)', [pid, front, `${p.name} packaging`, pid, texture, `${p.name} texture`]);
      const typeAttr = p.care === 'haircare' ? 'hair_type' : 'skin_type';
      const tags = [...(p.skin || []).map((v) => ['skin_type', v]), ...(p.hair || []).map((v) => ['hair_type', v]), ...p.benefit.map((v) => ['benefit', v]), ...p.pref.map((v) => ['preference', v])];
      void typeAttr;
      for (const [t, v] of tags) { const id = optId(t, v); if (id) await tx.q('INSERT IGNORE INTO product_attributes (product_id, option_id) VALUES (?, ?)', [pid, id]); }
      if (hasVariants) {
        for (const [i, v] of p.variants.entries()) {
          const vr = await tx.q('INSERT INTO product_variants (product_id, name, sku, regular_price_paise, sale_price_paise, stock_quantity, sort_order) VALUES (?, ?, ?, ?, ?, ?, ?)',
            [pid, v.name, `${sku}-${v.name.replace(/\D/g, '')}`, v.price * 100, v.sale ? v.sale * 100 : null, v.stock, i]);
          if (v.stock) await tx.q("INSERT INTO inventory_movements (product_id, variant_id, change_qty, quantity_after, reason, user_id, note) VALUES (?, ?, ?, ?, 'initial', ?, 'Seed stock')", [pid, vr.insertId, v.stock, v.stock, admin.id]);
        }
      } else if (stock) {
        await tx.q("INSERT INTO inventory_movements (product_id, change_qty, quantity_after, reason, user_id, note) VALUES (?, ?, ?, 'initial', ?, 'Seed stock')", [pid, stock, stock, admin.id]);
      }
    });
  }

  // Curated related products for the bundles.
  const pid = async (name) => (await one('SELECT id FROM products WHERE slug = ?', [slugify(name)]))?.id;
  const relations = {
    'The Daily Skin Edit': ['Moss Dew Gel Cleanser', 'Cloudsoft Daily Moisturiser', 'Sunveil SPF 50 Fluid'],
    'Scalp Reset Duo': ['Hibiscus Calm Scalp Shampoo', 'Rosemary Root Scalp Tonic'],
    'Rainleaf Hydration Serum': ['Cloudsoft Daily Moisturiser', 'Moss Dew Gel Cleanser'],
  };
  for (const [from, list] of Object.entries(relations)) {
    const a = await pid(from);
    for (const [i, name] of list.entries()) { const b = await pid(name); if (a && b) await query('INSERT IGNORE INTO related_products (product_id, related_product_id, sort_order) VALUES (?, ?, ?)', [a, b, i]); }
  }

  console.log('Seeding coupons, content, pages and settings…');
  await query("INSERT IGNORE INTO coupons (code, description, discount_type, discount_value, max_discount_paise, min_order_paise, per_customer_limit, applies_to) VALUES ('WELCOME10', '10% off your first order over ₹999 (max ₹300)', 'percent', 10, 30000, 99900, 1, 'all')");
  await query("INSERT IGNORE INTO coupons (code, description, discount_type, discount_value, min_order_paise, applies_to) VALUES ('BODY150', '₹150 off bodycare when you spend ₹799', 'fixed', 15000, 79900, 'categories')");
  const body = await one("SELECT id FROM coupons WHERE code = 'BODY150'");
  await query('INSERT IGNORE INTO coupon_categories (coupon_id, category_id) VALUES (?, ?)', [body.id, catIds.bodycare]);

  const blocks = content([catIds.skincare, catIds.haircare, catIds.bodycare, catIds.bundles]);
  for (const [key, data] of Object.entries(blocks)) {
    const parsed = CONTENT_SCHEMAS[key].parse(data); // validate seed content against the same schema as the admin
    await query('INSERT IGNORE INTO content_blocks (block_key, data, updated_by) VALUES (?, ?, ?)', [key, JSON.stringify(parsed), admin.id]);
  }
  for (const p of PAGES) await query('INSERT IGNORE INTO pages (slug, title, body_html, updated_by) VALUES (?, ?, ?, ?)', [p.slug, p.title, p.body, admin.id]);
  for (const [k, v] of Object.entries(DEFAULT_SETTINGS)) await query('INSERT IGNORE INTO store_settings (setting_key, value) VALUES (?, ?)', [k, JSON.stringify(v)]);

  console.log(`\nSeed complete.\n  Super admin: ${adminEmail}\n  Role demo accounts: products@${domain}, orders@${domain}, content@${domain}\n  Password for all staff accounts: the SEED_ADMIN_PASSWORD from .env (change it after first login in production).`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main()
  .catch((e) => { console.error(e); process.exitCode = 1; })
  .finally(async () => { await closePool(); void getPool; });
