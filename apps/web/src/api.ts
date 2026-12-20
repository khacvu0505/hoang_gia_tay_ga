// Small fetch wrapper. Locally all calls go to /api (Vite proxies it to the NestJS API). On a hosted build,
// VITE_API_URL (e.g. https://hoanggia-api.up.railway.app) points straight at the API; it needs CORS for the web origin.
const BASE = ((import.meta as ImportMeta & { env: Record<string, string | undefined> }).env.VITE_API_URL ?? '/api').replace(/\/+$/, '');
export class ApiError extends Error {
  constructor(
    public status: number,
    public body: { message?: string | string[]; reason?: string; fileId?: number } & Record<string, unknown>,
  ) {
    super(Array.isArray(body.message) ? body.message.join(', ') : (body.message ?? `HTTP ${status}`));
  }
}

export async function api<T>(path: string, init: RequestInit & { json?: unknown } = {}): Promise<T> {
  const { json, ...rest } = init;
  const res = await fetch(`${BASE}${path}`, {
    ...rest,
    headers: json === undefined ? rest.headers : { 'content-type': 'application/json', ...rest.headers },
    body: json === undefined ? rest.body : JSON.stringify(json),
  });
  const text = await res.text();
  let body: unknown = null;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    body = { message: text };
  }
  if (!res.ok) throw new ApiError(res.status, (body ?? {}) as ApiError['body']);
  return body as T;
}

export const REASON_LABEL: Record<string, string> = {
  missing_field: 'Thiếu dữ liệu',
  unknown_staff: 'Mã NV lạ',
  unknown_branch: 'Mã chi nhánh lạ',
  bad_time: 'Giờ sai',
  bad_type: 'Loại sai',
  duplicate: 'Trùng',
};

export type Field = 'staff_code' | 'branch_code' | 'punch_time' | 'type';
export const FIELD_LABEL: Record<Field, string> = {
  staff_code: 'Mã nhân viên',
  branch_code: 'Mã chi nhánh',
  punch_time: 'Giờ chấm (YYYY-MM-DD HH:mm:ss)',
  type: 'Loại (in / out)',
};
