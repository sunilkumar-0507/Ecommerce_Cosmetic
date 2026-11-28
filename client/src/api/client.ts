export class ApiError extends Error {
  status: number;
  fields: Record<string, string>;
  details?: unknown;
  constructor(status: number, message: string, fields: Record<string, string> = {}, details?: unknown) {
    super(message);
    this.status = status;
    this.fields = fields;
    this.details = details;
  }
}

type Query = Record<string, string | number | boolean | null | undefined | (string | number)[]>;

export function toQuery(q?: Query): string {
  if (!q) return '';
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(q)) {
    if (v == null || v === '' || v === false) continue;
    if (Array.isArray(v)) { if (v.length) sp.set(k, v.join(',')); }
    else sp.set(k, String(v));
  }
  const s = sp.toString();
  return s ? `?${s}` : '';
}

async function request<T>(method: string, path: string, body?: unknown, query?: Query): Promise<T> {
  const isForm = typeof FormData !== 'undefined' && body instanceof FormData;
  const res = await fetch(`/api${path}${toQuery(query)}`, {
    method,
    credentials: 'include',
    headers: {
      Accept: 'application/json',
      // Required by the server's CSRF guard on state-changing requests.
      'X-Qirevane-Client': 'web',
      ...(body && !isForm ? { 'Content-Type': 'application/json' } : {}),
    },
    body: body == null ? undefined : isForm ? (body as FormData) : JSON.stringify(body),
  });
  const text = await res.text();
  let data: any = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = null; }
  if (!res.ok) {
    throw new ApiError(res.status, data?.error || (res.status >= 500 ? 'Something went wrong. Please try again.' : 'Request failed.'), data?.fields || {}, data?.details);
  }
  return data as T;
}

export const api = {
  get: <T>(path: string, query?: Query) => request<T>('GET', path, undefined, query),
  post: <T>(path: string, body?: unknown) => request<T>('POST', path, body ?? {}),
  put: <T>(path: string, body?: unknown) => request<T>('PUT', path, body ?? {}),
  patch: <T>(path: string, body?: unknown) => request<T>('PATCH', path, body ?? {}),
  del: <T>(path: string, query?: Query) => request<T>('DELETE', path, undefined, query),
  upload: <T>(path: string, form: FormData) => request<T>('POST', path, form),
};
