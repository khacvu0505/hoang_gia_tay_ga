import { describe, expect, it, vi } from 'vitest';
import { DriveError, NotSharedError } from '../photos/drive.js';
import { readLink, sheetIdOf } from './link.js';

const ID = '1AbC_def-GHIjklMNOpqrSTUvwxYZ0123456789abcd';
const id = (link: unknown) => sheetIdOf({ link });

describe('a pasted link', () => {
  it('Google Sheets and Drive links, as people copy them', () => {
    for (const link of [
      `https://docs.google.com/spreadsheets/d/${ID}/edit?gid=0#gid=0`,
      `https://docs.google.com/spreadsheets/u/1/d/${ID}/edit?usp=sharing`,
      `  docs.google.com/spreadsheets/d/${ID} `,
      `https://drive.google.com/file/d/${ID}/view?usp=drive_link`,
      `https://drive.google.com/open?id=${ID}`,
    ]) expect(id(link)).toBe(ID);
  });

  it('refuses everything else, and says what to do', () => {
    expect(() => id(`https://drive.google.com/drive/folders/${ID}`)).toThrow('link thư mục');
    expect(() => id(`https://docs.google.com/spreadsheets/d/e/2PACX-${ID}/pubhtml`)).toThrow('xuất bản');
    expect(() => id(`https://docs.google.com/document/d/${ID}/edit`)).toThrow('không phải bảng tính');
    for (const link of [`https://docs.google.com.evil.com/spreadsheets/d/${ID}`, `https://evil.com/?x=docs.google.com/spreadsheets/d/${ID}`, `https://docs.google.com@evil.com/spreadsheets/d/${ID}`, 'http://localhost:3100/users', 'https://1drv.ms/x/abc'])
      expect(() => id(link)).toThrow('Chỉ nhận link Google');
    for (const link of ['', null, 5, 'bảng công tháng 10']) expect(() => id(link)).toThrow();
    expect(() => sheetIdOf(null)).toThrow();
  });

  it('gives the file back; a sheet that is not shared can be told apart', async () => {
    const sheet = vi.fn(async () => ({ name: 'T10.xlsx', bytes: Buffer.from('abc') }));
    expect(await readLink({ sheet }, { link: `https://docs.google.com/spreadsheets/d/${ID}/edit` }, 99)).toEqual({ name: 'T10.xlsx', data: 'YWJj' });
    expect(sheet).toHaveBeenCalledWith(ID, 99);
    const fails = (e: Error) => readLink({ sheet: async () => { throw e; } }, { link: `https://docs.google.com/spreadsheets/d/${ID}/edit` }, 99);
    await expect(fails(new NotSharedError('x'))).rejects.toMatchObject({ status: 400, response: { reason: 'not_shared' } });
    await expect(fails(new DriveError('Google Drive báo lỗi 500.'))).rejects.toMatchObject({ status: 400, message: 'Google Drive báo lỗi 500.' });
  });
});
