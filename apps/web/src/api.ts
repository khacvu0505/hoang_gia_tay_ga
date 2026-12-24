// Small fetch wrapper. Locally all calls go to /api (Vite proxies it to the NestJS API). On a hosted build,
// /api must also reach the API on the web's own address (see docs/deploy.md): the login cookie does not travel to another site.
// VITE_API_URL changes the prefix.
const BASE = ((import.meta as ImportMeta & { env: Record<string, string | undefined> }).env.VITE_API_URL ?? '/api').replace(/\/+$/, '');

/** Full address of an API path, for people who call it from another machine. */
export const apiUrl = (path: string) => new URL(`${BASE}${path}`, window.location.href).href;

/** "sales" from "#/sales?branch=3". */
export const openPage = () => /^#\/?([a-z-]+)/.exec(window.location.hash)?.[1] ?? 'overview';

export class ApiError extends Error {
  constructor(
    public status: number,
    public body: { message?: string | string[]; reason?: string; fileId?: number } & Record<string, unknown>,
  ) {
    super(Array.isArray(body.message) ? body.message.join(', ') : (body.message ?? `Hệ thống đang gặp lỗi (mã ${status}). Hãy thử lại sau vài phút.`));
  }
}

/** Nothing came back: no internet, or the server is off. */
export const NO_NETWORK = 'Không kết nối được với hệ thống. Hãy kiểm tra mạng rồi thử lại.';

/** The login ended or is missing: the login page takes over. */
export const LOGGED_OUT = 'hg:logged-out';
export const loggedOut = () => window.dispatchEvent(new Event(LOGGED_OUT));

export async function api<T>(path: string, init: RequestInit & { json?: unknown } = {}): Promise<T> {
  const { json, ...rest } = init;
  const headers = new Headers(rest.headers);
  if (json !== undefined && !headers.has('content-type')) headers.set('content-type', 'application/json');
  headers.set('x-page', openPage()); // so that an error in Nhật ký hệ thống says where the person was
  const res = await fetch(`${BASE}${path}`, {
    ...rest,
    headers,
    body: json === undefined ? rest.body : JSON.stringify(json),
  }).catch(() => {
    throw new Error(NO_NETWORK); // the browser says "Failed to fetch"
  });
  const text = await res.text();
  let body: unknown = null;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    body = res.ok ? { message: text } : null; // a page of the hosting company, in English
  }
  if (res.status === 401 && path !== '/auth/login') loggedOut();
  if (!res.ok) throw new ApiError(res.status, (body ?? {}) as ApiError['body']);
  return body as T;
}

export const REASON_LABEL: Record<string, string> = {
  missing_field: 'Thiếu dữ liệu',
  unknown_staff: 'Mã NV lạ',
  unknown_branch: 'Mã chi nhánh lạ',
  bad_time: 'Giờ sai',
  bad_type: 'Không rõ Vào hay Ra',
  duplicate: 'Trùng',
  other_branch: 'Cửa hàng khác',
};

export type Field = 'staff_code' | 'branch_code' | 'punch_time' | 'type';
export const FIELD_LABEL: Record<Field, string> = {
  staff_code: 'Mã nhân viên',
  branch_code: 'Mã chi nhánh',
  punch_time: 'Giờ chấm',
  type: 'Vào hay Ra',
};
