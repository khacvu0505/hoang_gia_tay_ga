import { expect, it } from 'vitest';
import { before, cutNumbers, linesOf, nextQuestions, QUESTIONS, type Said } from './assistant';

const no = { pages: [], people: {} };

it('names stand in the place of codes; a code nobody has stays', () => {
  const people = { NV019: { id: 9, name: 'Võ Hữu Châu' }, '12': { id: 3, name: 'Lê Yến' } };
  expect(linesOf('Trễ nhiều nhất:\n\n- #NV019 (CN03): 4 lần.\n- #12, #NV777.', people)).toEqual([
    { item: false, parts: ['Trễ nhiều nhất:'] },
    { item: true, parts: [{ id: 9, name: 'Võ Hữu Châu' }, ' (CN03): 4 lần.'] },
    { item: true, parts: [{ id: 3, name: 'Lê Yến' }, ', ', 'NV777', '.'] },
  ]);
});

it('amounts and counts are cut out to be bold; dates and branch codes are not', () => {
  const bold = (t: string) => cutNumbers(t).filter((_, i) => i % 2);
  expect(bold('Doanh thu mới nhất ngày 23/12/2026: 17,8 tr từ 9 lượt, tăng 0,7%.')).toEqual(['17,8 tr', '9 lượt', '0,7%']);
  expect(bold('Chấm công ngày 20/12/2026: 146/152 nhân viên có mặt, 10 đi trễ và 6 vắng.')).toEqual(['146/152 nhân viên', '10 đi trễ', '6 vắng']);
  expect(bold('CN10 đạt 1.250.000 đ, CN02 (187 Nguyễn Chí Thanh) chưa có sổ thu ngày 22/12.')).toEqual(['1.250.000 đ']);
  expect(bold('Có mặt 146/152, trễ 10, vắng 6.')).toEqual([]);
  expect(cutNumbers('CN10 tăng 5% nhé').join('')).toBe('CN10 tăng 5% nhé');
});

it('the small buttons leave out the question just asked, and are not there before the first one', () => {
  const asks = (...said: Said[]) => nextQuestions(said).map((q) => q.ask);
  expect(asks()).toEqual([]);
  expect(asks({ role: 'user', text: QUESTIONS[1].ask }, { role: 'assistant', text: 'A', ...no })).toEqual([QUESTIONS[0].ask, QUESTIONS[2].ask, QUESTIONS[3].ask]);
  expect(asks({ role: 'user', text: 'Còn CN10 thì sao?' })).toHaveLength(4);
});

it('a failed question is not sent along with the next one, and only the last three are', () => {
  const said: Said[] = [
    { role: 'user', text: 'a' }, { role: 'assistant', text: 'A', ...no },
    { role: 'user', text: 'b' }, { role: 'assistant', text: 'lỗi', failed: true, ...no },
    { role: 'user', text: 'c' }, { role: 'assistant', text: 'C', ...no },
  ];
  expect(before(said).map((m) => m.content)).toEqual(['a', 'A', 'c', 'C']);
  expect(before([...said, ...said, ...said])).toHaveLength(6);
  expect(before([])).toEqual([]);
});
