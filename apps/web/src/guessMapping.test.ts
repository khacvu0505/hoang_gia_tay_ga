import { expect, it } from 'vitest';
import { guessMapping } from './guessMapping';

it('finds the four columns from Vietnamese headers, in any case and either accent form', () => {
  expect(guessMapping(['Họ tên', 'MÃ NV'.normalize('NFD'), 'Chi nhánh', 'Thời gian', 'Loại'])).toEqual({
    staff_code: 'MÃ NV'.normalize('NFD'),
    branch_code: 'Chi nhánh',
    punch_time: 'Thời gian',
    type: 'Loại',
  });
});

it('leaves a field empty when no header fits', () => {
  expect(guessMapping(['staff_code', 'x']).punch_time).toBeUndefined();
});
