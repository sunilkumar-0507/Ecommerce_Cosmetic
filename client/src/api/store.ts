import { api } from './client';
import type {
  StoreData, HomeData, Banner, Ingredient, BlogCard, BlogPost, ProductList, ProductDetail, Category, Review, CartView, Totals, User, Address, Order, Paged,
  RecResponse, RoutineResponse, RecOptions, Care,
} from './types';

export interface ListParams {
  q?: string; category?: string; care?: Care; min?: number | string; max?: number | string;
  benefit?: string[]; skin_type?: string[]; hair_type?: string[]; preference?: string[];
  flag?: string; kind?: 'combo' | 'single'; ingredient?: string; in_stock?: boolean; sort?: string; page?: number; limit?: number;
}

export const storeApi = {
  store: () => api.get<StoreData>('/store'),
  home: () => api.get<HomeData>('/home'),
  categories: () => api.get<{ items: Category[] }>('/categories'),
  category: (slug: string) => api.get<Category & { seo_title: string | null; seo_description: string | null; parent: { name: string; slug: string } | null; children: { name: string; slug: string }[] }>(`/categories/${encodeURIComponent(slug)}`),
  products: (p: ListParams) => api.get<ProductList>('/products', p as Record<string, never>),
  product: (slug: string) => api.get<ProductDetail>(`/products/${encodeURIComponent(slug)}`),
  reviews: (slug: string, page = 1) => api.get<{ items: Review[]; total: number; distribution: Record<string, number> }>(`/products/${encodeURIComponent(slug)}/reviews`, { page }),
  suggest: (q: string) => api.get<{ items: { name: string; slug: string; price: number; image: { url: string; alt: string } | null; category: string }[]; total: number }>('/search/suggest', { q }),
  page: (slug: string) => api.get<{ slug: string; title: string; body_html: string; seo_description: string | null; updated_at: string }>(`/pages/${encodeURIComponent(slug)}`),
  newsletter: (email: string, source = 'footer') => api.post<{ ok: boolean; message: string }>('/newsletter', { email, source }),
  productsByIds: (ids: number[]) => api.get<{ items: ProductList['items'] }>('/products-by-ids', { ids }),
  banners: (placement?: Banner['placement']) => api.get<{ items: Banner[] }>('/banners', { placement }),
  ingredients: () => api.get<{ items: Ingredient[] }>('/ingredients'),
  ingredient: (slug: string) => api.get<Ingredient>(`/ingredients/${encodeURIComponent(slug)}`),
  blog: (page = 1) => api.get<Paged<BlogCard>>('/blog', { page }),
  blogPost: (slug: string) => api.get<BlogPost>(`/blog/${encodeURIComponent(slug)}`),
  enquiry: (body: { type: 'contact' | 'distributor'; name: string; email: string; phone?: string; city?: string; subject?: string; message: string }) =>
    api.post<{ ok: boolean; message: string }>('/enquiries', body),
};

export const recApi = {
  options: () => api.get<RecOptions>('/recommendations/options'),
  recommend: (body: unknown) => api.post<RecResponse>('/recommendations', body),
  routine: (body: unknown) => api.post<RoutineResponse>('/routines', body),
};

export const cartApi = {
  get: () => api.get<CartView>('/cart'),
  add: (product_id: number, quantity = 1, variant_id: number | null = null) => api.post<CartView>('/cart/items', { product_id, quantity, variant_id }),
  addMany: (items: { product_id: number; variant_id?: number | null; quantity: number }[]) =>
    api.post<{ results: { product_id: number; ok: boolean; error?: string }[]; cart: CartView }>('/cart/items/bulk', { items }),
  update: (id: number, quantity: number) => api.patch<CartView>(`/cart/items/${id}`, { quantity }),
  remove: (id: number) => api.del<CartView>(`/cart/items/${id}`),
  quote: (body: { coupon_code?: string | null; shipping_method?: string; email?: string }) => api.post<{ cart: CartView; totals: Totals }>('/checkout/quote', body),
  checkout: (body: unknown) => api.post<{ order_number: string; access_token: string }>('/checkout', body),
  order: (number: string, token?: string) => api.get<Order>(`/orders/${encodeURIComponent(number)}`, { token }),
};

export const authApi = {
  me: () => api.get<{ user: User | null }>('/auth/me'),
  login: (email: string, password: string) => api.post<{ user: User }>('/auth/login', { email, password }),
  register: (body: { first_name: string; last_name: string; email: string; phone?: string; password: string }) => api.post<{ user: User }>('/auth/register', body),
  logout: () => api.post<{ ok: boolean }>('/auth/logout'),
};

export const accountApi = {
  updateProfile: (body: { first_name: string; last_name: string; phone: string }) => api.patch<{ user: User }>('/account/profile', body),
  changePassword: (current_password: string, new_password: string) => api.put<{ ok: boolean }>('/account/password', { current_password, new_password }),
  addresses: () => api.get<{ items: Address[] }>('/account/addresses'),
  createAddress: (a: unknown) => api.post<Address>('/account/addresses', a),
  updateAddress: (id: number, a: unknown) => api.put<Address>(`/account/addresses/${id}`, a),
  deleteAddress: (id: number) => api.del<{ ok: boolean }>(`/account/addresses/${id}`),
  orders: (page = 1) => api.get<Paged<{ order_number: string; placed_at: string; total_paise: number; payment_method: string; payment_status: string; fulfillment_status: string; item_count: number; image_url: string | null }>>('/account/orders', { page }),
  order: (number: string) => api.get<Order>(`/account/orders/${encodeURIComponent(number)}`),
  reviewable: () => api.get<{ items: { product_id: number; name: string; slug: string; image_url: string | null }[] }>('/account/reviewable'),
  reviews: () => api.get<{ items: { id: number; rating: number; title: string; body: string; status: string; created_at: string; product_name: string; product_slug: string }[] }>('/account/reviews'),
  submitReview: (body: { product_id: number; rating: number; title: string; body: string }) => api.post<{ ok: boolean; message: string }>('/account/reviews', body),
};
