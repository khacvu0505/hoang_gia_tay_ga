// Photos uploaded by hand on Duyệt sổ thu, for when Google Drive does not work: the calls and the words for each state.
import dayjs from 'dayjs';
import { api } from '../api';

export type Uploaded = {
  id: number;
  branch: { code: string; name: string };
  filename: string;
  uploadedAt: string;
  state: 'waiting' | 'page' | 'bill' | 'unsure' | 'failed';
  pageId: number | null;
  date: string | null;
  same: boolean;
  serial: string | null;
  why: string | null;
};
export type Uploads = { reading: { on: boolean; running: boolean; problem: string | null }; photos: Uploaded[] };

export const loadUploads = () => api<Uploads>('/ledger/uploads');
export const readAgain = () => api('/ledger/uploads/read', { method: 'POST' });
export function uploadPhoto(file: File, branchId: number | null) {
  const body = new FormData();
  if (branchId !== null) body.append('branchId', String(branchId)); // a trưởng cửa hàng: the server knows the store
  body.append('file', file);
  return api<{ id: number; added: boolean }>('/ledger/uploads', { method: 'POST', body });
}

/** An iPhone hands over a JPG by itself when these are the only kinds asked for. */
export const PHOTO_TYPES = 'image/jpeg,image/png,image/webp';
const MAX_BYTES = 20 * 1024 * 1024;
/** Said at once, before anything is sent. null = fine. The type is empty for files the browser does not know. */
export function refused(f: Pick<File, 'type' | 'size'>): string | null {
  if (!PHOTO_TYPES.split(',').includes(f.type)) return 'Chỉ nhận ảnh JPG, PNG hoặc WEBP.';
  if (f.size > MAX_BYTES) return 'Ảnh lớn hơn 20 MB.';
  return null;
}

export function stateText(p: Uploaded, on: boolean): string {
  switch (p.state) {
    case 'page':
      return `Sổ thu ${p.date ? `ngày ${dayjs(p.date).format('DD/MM')}` : 'chưa rõ ngày'}${p.same ? ' (trùng, đã bỏ qua)' : ''}`;
    case 'bill':
      return p.serial ? `Hóa đơn số ${p.serial}` : 'Hóa đơn';
    case 'unsure':
      return 'Chưa rõ là sổ thu hay hóa đơn';
    case 'failed':
      return `Không đọc được. ${p.why ?? 'Hãy chụp lại rõ hơn.'}`;
    default:
      return on ? 'Đang chờ đọc' : 'Đã giữ ảnh, chưa đọc';
  }
}
/** Offered where the software does not get there by itself: not while it is busy reading this very photo. */
export const mayType = (p: Uploaded, r: Uploads['reading']) => p.state === 'unsure' || p.state === 'failed' || (p.state === 'waiting' && (!r.on || !r.running || r.problem !== null));
export const isWaiting = (u: Uploads) => u.reading.on && u.photos.some((p) => p.state === 'waiting');
