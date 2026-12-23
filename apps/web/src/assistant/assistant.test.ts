import { expect, it } from 'vitest';
import { before, linesOf, nextQuestions, QUESTIONS, type Said } from './assistant';

const no = { pages: [], people: {} };

it('names stand in the place of codes; a code nobody has stays', () => {
  const people = { NV019: { id: 9, name: 'Võ Hữu Châu' }, '12': { id: 3, name: 'Lê Yến' } };
  expect(linesOf('Trễ nhiều nhất:\n\n- #NV019 (CN03): 4 lần.\n- #12, #NV777.', people)).toEqual([
    { item: false, parts: ['Trễ nhiều nhất:'] },
    { item: true, parts: [{ id: 9, name: 'Võ Hữu Châu' }, ' (CN03): 4 lần.'] },
    { item: true, parts: [{ id: 3, name: 'Lê Yến' }, ', ', 'NV777', '.'] },
  ]);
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
