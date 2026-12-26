import { expect, it } from 'vitest';
import { toFile } from './PasteLink';

it('the file from a link has the same bytes and name', async () => {
  const f = toFile({ name: 'Bảng công.xlsx', data: btoa(String.fromCharCode(0x50, 0x4b, 0, 255)) });
  expect(f.name).toBe('Bảng công.xlsx');
  expect([...new Uint8Array(await f.arrayBuffer())]).toEqual([0x50, 0x4b, 0, 255]);
});
