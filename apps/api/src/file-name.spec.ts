import { describe, expect, it } from 'vitest';
import { fileName } from './file-name.js';

const sent = (name: string) => ({ originalname: Buffer.from(name).toString('latin1') });

describe('fileName', () => {
  it('Vietnamese names, also from a Mac', () => {
    expect(fileName(sent('Chấm công T10.xlsx'))).toBe('Chấm công T10.xlsx');
    expect(fileName(sent('Chấm công T10.xlsx'.normalize('NFD')))).toBe('Chấm công T10.xlsx');
    expect(fileName(sent('attendance_2026-12-21.csv'))).toBe('attendance_2026-12-21.csv');
  });
});
