export type Care = 'skincare' | 'haircare' | 'bodycare';
export type AttrType = 'skin_type' | 'hair_type' | 'benefit' | 'preference';
export interface AttrValue { value: string; label: string; count?: number }
export interface Img { url: string; alt: string }

export interface Variant {
  id: number; name: string; sku: string; price: number; compare_at: number | null; discount_percent: number | null;
  in_stock: boolean; stock_status: StockStatus; max_qty: number;
}
export type StockStatus = 'in_stock' | 'low_stock' | 'out_of_stock';

export interface Product {
  id: number; name: string; slug: string; sku: string; short_description: string; care_category: Care;
  tagline: string | null; badge: string | null; is_combo: boolean;
  category: { id: number; name: string; slug: string };
  price: number; compare_at: number | null; discount_percent: number | null; price_from: boolean;
  in_stock: boolean; stock_status: StockStatus; max_qty: number; size_label: string | null;
  image: Img | null; images: Img[]; has_variants: boolean; variants: Variant[];
  attributes: Record<AttrType, AttrValue[]>;
  flags: { featured: boolean; bestseller: boolean; new_arrival: boolean; combo?: boolean };
  rating_avg: number | null; rating_count: number; routine_step: string | null; routine_time: 'am' | 'pm' | 'both' | null;
}

export interface ProductDetail extends Product {
  description_html: string; ingredients: string | null; usage_instructions: string | null;
  key_benefits: string[]; suitable_for: string | null; faqs: { q: string; a: string }[];
  combo_items: { id: number; name: string; slug: string; short_description: string; quantity: number; image_url: string | null }[];
  key_ingredients: { name: string; slug: string; description: string | null; image_url: string | null }[];
  in_combos: Product[];
  seo: { title: string | null; description: string | null; canonical_url: string | null; og_image_url: string | null };
  related: Product[]; updated_at: string;
}

export interface Facets extends Record<AttrType, AttrValue[]> { price: { min: number; max: number } }
export interface Paged<T> { items: T[]; total: number; page: number; pages: number }
export interface ProductList extends Paged<Product> { limit: number; facets: Facets }

export interface Category {
  id: number; parent_id: number | null; name: string; slug: string; description: string | null; image_url: string | null;
  product_count: number; children: Category[];
}

export interface Review {
  id: number; rating: number; title: string; body: string; is_verified_purchase: boolean; created_at: string; author: string;
  product_name?: string; product_slug?: string;
}

export interface ShippingMethod { code: string; label: string; description: string; fee_paise: number; free_over_paise: number | null }
export interface PublicSettings {
  store: { name: string; tagline: string; email: string; phone: string; address: string; currency: 'INR'; support_hours: string; whatsapp?: string };
  shipping: { methods: ShippingMethod[]; delivery_note: string };
  payments: { methods: { code: 'cod' | 'dev_simulated'; label: string; max_order_paise?: number | null }[] };
  tax: { enabled: boolean; label: string; rate_percent: number; inclusive: boolean };
  returns: { window_days: number; summary: string };
  maintenance: { enabled: boolean; message: string };
}

export interface Link { label: string; href: string }
export interface StoreData {
  settings: PublicSettings;
  categories: Category[];
  announcement: { enabled: boolean; messages: { text: string; href: string }[] };
  footer: { blurb: string; columns: { title: string; links: Link[] }[]; socials: { network: string; href: string }[]; legal: string } | null;
  newsletter: { title: string; body: string } | null;
  trust: { items: { title: string; body: string; icon: string }[] } | null;
  disclaimer: { title: string; items: string[] } | null;
  nav: { ingredients: { name: string; slug: string }[]; combos: { name: string; slug: string }[] };
}

export interface Banner {
  id: number; placement: 'home_hero' | 'home_mid' | 'offers'; eyebrow: string; title: string; subtitle: string; cta_label: string; href: string;
  image_url: string; mobile_image_url: string; theme: 'light' | 'dark';
}
export interface Ingredient { id: number; name: string; slug: string; description: string | null; image_url: string | null; product_count?: number }
export interface BlogCard { id?: number; title: string; slug: string; excerpt: string; cover_image_url: string; author_name?: string; published_at: string }
export interface BlogPost extends BlogCard { body_html: string; updated_at: string; more: BlogCard[] }

export interface HomeData {
  banners: { hero: Banner[]; mid: Banner[] };
  pledges: { eyebrow: string; title: string; items: { title: string; body: string; icon: string }[]; badges: { title: string; body: string }[] } | null;
  hero: { eyebrow: string; title: string; subtitle: string; image_url: string; image_alt: string; cta_label: string; cta_href: string; secondary_cta_label: string; secondary_cta_href: string } | null;
  promo_banners: { eyebrow: string; title: string; body: string; image_url: string; image_alt: string; cta_label: string; cta_href: string; tone: 'sage' | 'clay' | 'ivory' | 'forest' }[];
  featured_categories: { title?: string; subtitle?: string; items: { id: number; name: string; slug: string; description: string | null; image_url: string | null }[] };
  collections: { title: string; subtitle: string; href: string; products: Product[]; style?: 'rail' | 'grid' }[];
  routine_promo: { eyebrow: string; title: string; body: string; cta_label: string; image_url: string; image_alt: string } | null;
  finder_promo: { eyebrow: string; title: string; body: string; cta_label: string } | null;
  benefits: { title: string; items: { title: string; body: string; icon: string }[] } | null;
  brand_story: { eyebrow: string; title: string; body: string; image_url: string; image_alt: string; cta_label: string; cta_href: string } | null;
  trust: { items: { title: string; body: string; icon: string }[] } | null;
  testimonials: { title?: string; subtitle?: string; items: Review[] };
  faqs: { title: string; items: { q: string; a: string }[] } | null;
}

export interface CartItem {
  id: number; product_id: number; variant_id: number | null; name: string; slug: string; variant_name: string | null; sku: string;
  image_url: string | null; quantity: number; unit_price: number; compare_at: number | null; line_total: number; available_qty: number; issue: string | null;
}
export interface CartView { id: number | null; items: CartItem[]; subtotal: number; item_count: number; has_issues: boolean }
export interface Totals {
  subtotal: number; discount: number; shipping: number; tax: number; taxInclusive: boolean; taxLabel: string; total: number;
  shippingMethod: { code: string; label: string };
  coupon: { code: string; ok: boolean; error: string | null; description: string | null } | null;
}

export interface User { id: number; email: string; first_name: string; last_name: string; phone: string | null; is_staff: boolean; roles: string[]; permissions: string[] }

export interface Address { id: number; label: string; full_name: string; phone: string; line1: string; line2: string | null; city: string; state: string; postal_code: string; is_default: number | boolean }

export type Fulfillment = 'pending' | 'confirmed' | 'processing' | 'shipped' | 'delivered' | 'cancelled';
export type PaymentStatus = 'pending' | 'paid' | 'failed' | 'void' | 'refund_pending' | 'refunded';
export interface OrderItem { id: number; product_id: number | null; product_name: string; product_slug: string; variant_name: string | null; sku: string; image_url: string | null; unit_price_paise: number; quantity: number; line_total_paise: number }
export interface Order {
  id: number; order_number: string; email: string; phone: string; customer_name: string; user_id: number | null;
  ship_line1: string; ship_line2: string | null; ship_city: string; ship_state: string; ship_postal_code: string; ship_country: string;
  shipping_method: string; subtotal_paise: number; discount_paise: number; shipping_paise: number; tax_paise: number; total_paise: number;
  coupon_code: string | null; payment_method: 'cod' | 'dev_simulated'; payment_status: PaymentStatus; fulfillment_status: Fulfillment;
  carrier: string | null; tracking_number: string | null; customer_note: string | null; placed_at: string;
  items: OrderItem[]; history: { kind: 'fulfillment' | 'payment'; from_status: string | null; to_status: string; note: string | null; created_at: string; changed_by_name?: string }[];
  payments?: { id: number; provider: string; type: string; amount_paise: number; status: string; provider_reference: string | null; note: string | null; created_at: string }[];
  allowed_transitions?: Fulfillment[];
  reviews?: Record<number, string>;
}

export interface RecItem { product: Product; score: number; reasons: string[]; unmet: string[]; withinBudget: boolean; note?: string }
export interface RecResponse { matches: RecItem[]; alternatives: RecItem[]; over_budget: RecItem[]; message: string | null }
export interface RoutineStep { step: string; label: string; essential: boolean; selected: RecItem | null; alternatives: RecItem[] }
export interface RoutineResponse { routine: RoutineStep[]; totalPaise: number; budgetPaise: number | null; withinBudget: boolean; schedule: { am: string[]; pm: string[] } | null; notes: string[] }
export type RecOptions = Partial<Record<Care, { product_count: number; price: { min: number; max: number } } & Record<AttrType, AttrValue[]>>>;
