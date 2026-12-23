import { strangeNumbers } from './check.js';
import { change, day, money, range } from './words.js';

const names = ['CN10', 'Nồi Tay Ga · 533 Cách Mạng Tháng Tám', '533 Cách Mạng Tháng Tám', 'CN14', '900 Tỉnh Lộ 10'];
const facts = ['{"period":"7 ngày (16/12/2026–22/12/2026)","revenue":"1,96 tỷ","change":"tăng 14,4%","rank":"22/22","present_of_staff":"146/152","late":6,"visits":1430,"staff":"#NV019"}'];
const strange = (text: string) => strangeNumbers(text, facts, names);

describe('numbers that are not in the facts', () => {
  it('a right answer passes, however it is written', () => {
    expect(strange('CN10 (533 Cách Mạng Tháng Tám) tăng 14,4% trong 7 ngày 16–22/12, hạng 22/22. Doanh thu 1,96 tỉ, 1.430 lượt, có mặt 146/152, #NV019 trễ. 900 Tỉnh Lộ 10 thì chưa có.')).toEqual([]);
  });
  it('a wrong amount, unit, day, share or person is found', () => {
    expect(strange('1,97 tỷ')).toEqual(['1.97 tỷ']);
    expect(strange('1,96 tr')).toEqual(['1.96 tr']);
    expect(strange('14,4 tr')).toEqual(['14.4 tr']);
    expect(strange('ngày 21/12')).toEqual(['21/12']);
    expect(strange('có mặt 145/152')).toEqual(['145/152']);
    expect(strange('#NV020 đi trễ 6 lần')).toEqual(['#NV020']);
    expect(strange('CN99 giảm')).toEqual(['99']);
  });
  it('an amount is not taken for a share without its sign', () => expect(strange('tăng 14,4')).toEqual(['14.4']));
});

it('amounts, changes and days are written as on the pages', () => {
  expect([money(243_900_000), money(1_960_000_000), money(999_960_000), money(70_000_000)]).toEqual(['243,9 tr', '1,96 tỷ', '1,00 tỷ', '70 tr']);
  expect([change(0.0532), change(-0.318), change(0.0004)]).toEqual(['tăng 5,3%', 'giảm 31,8%', 'không đổi']);
  expect([day('2026-12-22'), range('2026-12-16', '2026-12-22'), range('2026-12-20', '2026-12-20')]).toEqual(['thứ Ba 22/12/2026', '16/12/2026–22/12/2026', 'Chủ nhật 20/12/2026']);
});
