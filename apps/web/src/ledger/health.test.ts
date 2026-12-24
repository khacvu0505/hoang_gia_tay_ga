import { expect, it } from 'vitest';
import { troubleText } from './health';

it('says what does not come in, and what to do when it is urgent', () => {
  const since = '2026-12-24T00:30:00';
  const title = (codes: string[], all = false) => troubleText({ drive: { since, codes, all, why: 'Mất mạng.' }, reading: 'x' })!.title;
  expect(troubleText({ drive: null, reading: null })).toBeNull();
  expect(title(['CN01', 'CN02'], true)).toBe('Ảnh sổ thu chưa tự về từ 00:30 24/12');
  expect(title(['CN01', 'CN02'])).toBe('Ảnh sổ thu của CN01, CN02 chưa tự về từ 00:30 24/12');
  expect(title(['CN01', 'CN02', 'CN03', 'CN04'])).toBe('Ảnh sổ thu của 4 chi nhánh chưa tự về từ 00:30 24/12');
  expect(troubleText({ drive: { since, codes: ['CN01'], all: false, why: 'Mất mạng.' }, reading: null })!.hint).toBe('Mất mạng. Cần số gấp thì tải ảnh lên bằng tay.');
  expect(troubleText({ drive: null, reading: 'Hết tiền.' })).toEqual({ title: 'Phần mềm chưa đọc được ảnh sổ thu mới', hint: 'Hết tiền. Cần số gấp thì gõ tay theo ảnh.' });
});
