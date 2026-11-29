import { api } from '../api/client';
import type { Order, Paged, Fulfillment, PaymentStatus } from '../api/types';

export interface AdminProductRow {
  id: number; name: string; slug: string; sku: string; status: 'draft' | 'published' | 'archived'; regular_price_paise: number; sale_price_paise: number | null;
  effective_price: number; stock_quantity: number; low_stock_threshold_effective: number; has_variants: number; is_featured: number; is_bestseller: number; is_new_arrival: number;
  updated_at: string; created_at: string; category_name: string; image_url: string | null;
  is_combo: number; badge: string | null; combo_item_count: number; units_sold: number;
}
export interface AdminVariant { id?: number; name: string; sku: string; regular_price_paise?: number; sale_price_paise?: number | null; stock_quantity: number; is_active: number | boolean }
export interface AdminProduct {
  id: number; name: string; slug: string; sku: string; short_description: string; description_html: string | null; category_id: number; care_category: string;
  regular_price_paise: number; sale_price_paise: number | null; sale_starts_at: string | null; sale_ends_at: string | null; stock_quantity: number; low_stock_threshold: number | null;
  has_variants: number; size_label: string | null; status: string; is_featured: number; is_bestseller: number; is_new_arrival: number; ingredients: string | null; usage_instructions: string | null;
  routine_step: string | null; routine_time: string | null; seo_title: string | null; seo_description: string | null; canonical_url: string | null; og_image_url: string | null;
  created_at: string; updated_at: string; published_at: string | null; created_by_name?: string; updated_by_name?: string; category_slug: string;
  tagline: string | null; badge: string | null; is_combo: number; key_benefits: string | null; suitable_for: string | null; faqs: { q: string; a: string }[];
  combo_items: { product_id: number; quantity: number; name: string; regular_price_paise: number; sale_price_paise: number | null }[]; ingredient_ids: number[];
  images: { id: number; url: string; alt: string }[]; variants: (AdminVariant & { id: number; regular_price_paise: number })[]; attribute_option_ids: number[]; related: { id: number; name: string; slug: string }[];
}
export interface AttributeOption { id: number; type: 'skin_type' | 'hair_type' | 'benefit' | 'preference'; value: string; label: string; product_count: number }
export interface AdminCategory {
  id: number; parent_id: number | null; parent_name: string | null; name: string; slug: string; description: string | null; image_url: string | null; sort_order: number; is_visible: number;
  status: 'active' | 'archived'; seo_title: string | null; seo_description: string | null; product_count: number; published_count: number; child_count: number;
}
export interface InventoryRow { product_id: number; variant_id: number | null; name: string; variant_name: string | null; sku: string; stock: number; threshold: number; status: string }
export interface Movement { id: number; product_name: string; variant_name: string | null; change_qty: number; quantity_after: number; reason: string; note: string | null; order_number: string | null; user_name: string | null; created_at: string }
export interface AdminOrderRow { id: number; order_number: string; customer_name: string; email: string; user_id: number | null; placed_at: string; total_paise: number; payment_method: string; payment_status: PaymentStatus; fulfillment_status: Fulfillment; item_count: number }
export interface Customer { id: number; email: string; first_name: string; last_name: string; phone: string | null; is_active: boolean; created_at: string; last_login_at: string | null; order_count: number; paid_total: number }
export interface Coupon {
  id: number; code: string; description: string; discount_type: 'percent' | 'fixed'; discount_value: number; max_discount_paise: number | null; min_order_paise: number;
  starts_at: string | null; expires_at: string | null; usage_limit: number | null; per_customer_limit: number | null; used_count: number; applies_to: 'all' | 'products' | 'categories';
  is_active: boolean; product_ids: number[]; category_ids: number[];
}
export interface AdminReview { id: number; product_name: string; product_slug: string; author: string; author_email: string; rating: number; title: string; body: string; status: 'pending' | 'approved' | 'rejected'; is_verified_purchase: boolean; is_featured: boolean; moderation_note: string | null; created_at: string }
export interface Staff { id: number; email: string; first_name: string; last_name: string; is_active: boolean; created_at: string; last_login_at: string | null; roles: string[] }
export interface Role { id: number; code: string; name: string; description: string; permissions: string[] }
export interface AuditRow { id: number; action: string; entity_type: string; entity_id: string | null; details: unknown; ip: string | null; created_at: string; user_name: string | null; user_email: string | null }
export interface Dashboard {
  metrics: { total_orders: number; awaiting_processing: number; revenue_paid_paise: number; paid_orders: number; revenue_30d_paise: number; published_products: number; draft_products: number; low_stock: number; out_of_stock: number; customers: number; new_customers_30d: number; low_stock_default: number };
  recent_orders: { id: number; order_number: string; customer_name: string; placed_at: string; total_paise: number; payment_status: string; fulfillment_status: string }[];
  bestsellers: { product_id: number | null; product_name: string; units: number; revenue: number }[];
  activity: { id: number; action: string; entity_type: string; entity_id: string | null; created_at: string; user_name: string | null }[];
  daily: { day: string; orders: number; revenue: number }[];
}

export interface AdminBanner {
  id: number; placement: 'home_hero' | 'home_mid' | 'offers'; eyebrow: string; title: string; subtitle: string; cta_label: string; href: string;
  image_url: string; mobile_image_url: string; theme: 'light' | 'dark'; sort_order: number; is_active: boolean; starts_at: string | null; ends_at: string | null; updated_at: string;
}
export interface AdminIngredient { id: number; name: string; slug: string; description: string | null; image_url: string | null; sort_order: number; is_visible: boolean; product_count: number }
export interface AdminPost { id: number; title: string; slug: string; excerpt: string; body_html?: string; cover_image_url: string; author_name: string; status: 'draft' | 'published'; published_at: string | null; updated_at: string }
export interface Enquiry { id: number; type: 'contact' | 'distributor'; name: string; email: string; phone: string; city: string; subject: string; message: string; status: 'new' | 'in_progress' | 'resolved'; created_at: string }
export interface Breakdown { name: string; units?: number; orders?: number; revenue?: number }
export interface SalesReport {
  range: { from: string; to: string };
  summary: { orders: number; gross: number; discounts: number; shipping: number; tax: number; net: number; collected: number; paid_orders: number; units: number; customers: number; aov: number; cancelled_orders: number; cancelled_value: number };
  daily: { day: string; orders: number; net: number }[];
  top_products: { product_id: number | null; product_name: string; is_combo: boolean; units: number; revenue: number; orders: number }[];
  by_category: Breakdown[]; by_kind: Breakdown[]; by_payment: Breakdown[]; by_state: Breakdown[]; by_status: Breakdown[];
  coupons: { code: string; orders: number; discount: number }[];
}

type Q = Record<string, string | number | boolean | undefined | null>;
export const adminApi = {
  dashboard: () => api.get<Dashboard>('/admin/dashboard'),
  products: (q: Q) => api.get<Paged<AdminProductRow>>('/admin/products', q),
  product: (id: number) => api.get<AdminProduct>(`/admin/products/${id}`),
  createProduct: (b: unknown) => api.post<{ id: number; slug: string }>('/admin/products', b),
  updateProduct: (id: number, b: unknown) => api.put<{ id: number; slug: string }>(`/admin/products/${id}`, b),
  duplicateProduct: (id: number) => api.post<{ id: number }>(`/admin/products/${id}/duplicate`),
  deleteProduct: (id: number) => api.del<{ ok: boolean }>(`/admin/products/${id}`),
  bulkProducts: (ids: number[], action: string) => api.post<{ updated: number; skipped: { id: number; reason: string }[] }>('/admin/products/bulk', { ids, action }),
  slugCheck: (slug: string, exclude_id?: number) => api.get<{ slug: string; available: boolean; suggestion: string }>('/admin/products/slug-check', { slug, exclude_id }),
  attributes: () => api.get<{ items: AttributeOption[] }>('/admin/attributes'),
  createAttribute: (type: string, label: string) => api.post<AttributeOption>('/admin/attributes', { type, label }),
  deleteAttribute: (id: number) => api.del('/admin/attributes/' + id),
  categories: () => api.get<{ items: AdminCategory[] }>('/admin/categories'),
  createCategory: (b: unknown) => api.post<{ id: number }>('/admin/categories', b),
  updateCategory: (id: number, b: unknown) => api.put<{ id: number }>(`/admin/categories/${id}`, b),
  deleteCategory: (id: number, reassign_to?: number) => api.del<{ ok: boolean }>(`/admin/categories/${id}`, { reassign_to }),
  inventory: (q: Q) => api.get<Paged<InventoryRow>>('/admin/inventory', q),
  adjust: (b: unknown) => api.post<{ from: number; to: number }>('/admin/inventory/adjust', b),
  movements: (q: Q) => api.get<Paged<Movement>>('/admin/inventory/movements', q),
  orders: (q: Q) => api.get<Paged<AdminOrderRow>>('/admin/orders', q),
  order: (id: number) => api.get<Order>(`/admin/orders/${id}`),
  setOrderStatus: (id: number, b: { status: string; note?: string; carrier?: string; tracking_number?: string }) => api.patch(`/admin/orders/${id}/status`, b),
  setTracking: (id: number, b: { carrier: string; tracking_number: string }) => api.patch(`/admin/orders/${id}/tracking`, b),
  recordRefund: (id: number, b: { reference: string; note?: string }) => api.post(`/admin/orders/${id}/refund`, b),
  codCollected: (id: number, note?: string) => api.post(`/admin/orders/${id}/cod-collected`, { note }),
  customers: (q: Q) => api.get<Paged<Customer>>('/admin/customers', q),
  customer: (id: number) => api.get<Customer & { orders: AdminOrderRow[]; addresses: { label: string; full_name: string; city: string; state: string; postal_code: string; is_default: number }[]; reviews: { id: number; rating: number; title: string; status: string; product_name: string }[] }>(`/admin/customers/${id}`),
  setCustomerActive: (id: number, is_active: boolean) => api.patch(`/admin/customers/${id}`, { is_active }),
  coupons: () => api.get<{ items: Coupon[] }>('/admin/coupons'),
  createCoupon: (b: unknown) => api.post<{ id: number }>('/admin/coupons', b),
  updateCoupon: (id: number, b: unknown) => api.put<{ id: number }>(`/admin/coupons/${id}`, b),
  deleteCoupon: (id: number) => api.del(`/admin/coupons/${id}`),
  reviews: (q: Q) => api.get<Paged<AdminReview>>('/admin/reviews', q),
  moderate: (id: number, b: { status: string; moderation_note?: string; is_featured?: boolean }) => api.patch(`/admin/reviews/${id}`, b),
  content: () => api.get<{ keys: string[]; blocks: Record<string, unknown> }>('/admin/content'),
  saveContent: (key: string, data: unknown) => api.put<{ key: string; data: unknown }>(`/admin/content/${key}`, data),
  pages: () => api.get<{ items: { slug: string; title: string; seo_description: string | null; updated_at: string }[] }>('/admin/pages'),
  page: (slug: string) => api.get<{ slug: string; title: string; body_html: string; seo_description: string | null }>(`/admin/pages/${slug}`),
  savePage: (slug: string, b: unknown) => api.put(`/admin/pages/${slug}`, b),
  settings: () => api.get<{ settings: any; dev_payments_allowed: boolean }>('/admin/settings'),
  saveSettings: (s: unknown) => api.put('/admin/settings', s),
  staff: () => api.get<{ items: Staff[] }>('/admin/staff'),
  roles: () => api.get<{ items: Role[] }>('/admin/roles'),
  createStaff: (b: unknown) => api.post<{ id: number }>('/admin/staff', b),
  updateStaff: (id: number, b: { roles?: string[]; is_active?: boolean }) => api.patch(`/admin/staff/${id}`, b),
  audit: (q: Q) => api.get<Paged<AuditRow>>('/admin/audit', q),
  banners: () => api.get<{ items: AdminBanner[] }>('/admin/banners'),
  createBanner: (b: unknown) => api.post<{ id: number }>('/admin/banners', b),
  updateBanner: (id: number, b: unknown) => api.put<{ id: number }>(`/admin/banners/${id}`, b),
  deleteBanner: (id: number) => api.del<{ ok: boolean }>(`/admin/banners/${id}`),
  ingredients: () => api.get<{ items: AdminIngredient[] }>('/admin/ingredients'),
  createIngredient: (b: unknown) => api.post<{ id: number }>('/admin/ingredients', b),
  updateIngredient: (id: number, b: unknown) => api.put<{ id: number }>(`/admin/ingredients/${id}`, b),
  deleteIngredient: (id: number) => api.del<{ ok: boolean }>(`/admin/ingredients/${id}`),
  posts: () => api.get<{ items: AdminPost[] }>('/admin/blog'),
  post: (id: number) => api.get<AdminPost>(`/admin/blog/${id}`),
  createPost: (b: unknown) => api.post<{ id: number }>('/admin/blog', b),
  updatePost: (id: number, b: unknown) => api.put<{ id: number }>(`/admin/blog/${id}`, b),
  deletePost: (id: number) => api.del<{ ok: boolean }>(`/admin/blog/${id}`),
  enquiries: (q: Q) => api.get<Paged<Enquiry> & { counts: Record<string, number> }>('/admin/enquiries', q),
  setEnquiryStatus: (id: number, status: Enquiry['status']) => api.patch(`/admin/enquiries/${id}`, { status }),
  salesReport: (q: { from?: string; to?: string }) => api.get<SalesReport>('/admin/reports/sales', q),
  upload: (file: File) => { const f = new FormData(); f.append('file', file); return api.upload<{ url: string }>('/admin/uploads', f); },
};
