import { expect, it } from 'vitest';
import { troubleText } from './health';

it('says what does not come in, and what to do when it is urgent', () => {
  const title = (codes: string[]) => troubleText({ telegram: { codes, why: 'Mất mạng.' }, reading: 'x' })!.title;
  expect(troubleText({ telegram: null, reading: null })).toBeNull();
  expect(title([])).toBe('Ảnh sổ thu chưa tự về');
  expect(title(['CN01', 'CN02'])).toBe('Ảnh sổ thu của CN01, CN02 chưa tự về');
  expect(title(['CN01', 'CN02', 'CN03', 'CN04'])).toBe('Ảnh sổ thu của 4 chi nhánh chưa tự về');
  expect(troubleText({ telegram: { codes: ['CN01'], why: 'Mất mạng.' }, reading: null })!.hint).toBe('Mất mạng. Cần số gấp thì tải ảnh lên bằng tay.');
  expect(troubleText({ telegram: null, reading: 'Hết tiền.' })).toEqual({ title: 'Phần mềm chưa đọc được ảnh sổ thu mới', hint: 'Hết tiền. Cần số gấp thì gõ tay theo ảnh.' });
});
