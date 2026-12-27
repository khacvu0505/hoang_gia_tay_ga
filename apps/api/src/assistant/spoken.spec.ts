import { describe, expect, it } from 'vitest';
import { BRANCHES } from '@hoanggia/seed/generate';
import { asWritten, datesInDigits, putRight, sound } from './spoken.js';

const STREETS = [...new Set(BRANCHES.map((b) => b.name.split(' · ')[1].replace(/^\d+\S*\s+/, '')))];
const fix = (t: string) => putRight(t, STREETS);

describe('words that were heard with the wrong letters', () => {
  it('writes the words of the app the right way', () => {
    expect(fix('Gianh thu của ngày hôm nay')).toBe('Doanh thu của ngày hôm nay'); // seen by the user, 26/12
    for (const t of ['Danh thu', 'Doan thu', 'Doanh thu', 'Ranh thu', 'Vanh thu']) expect(fix(`${t} hôm nay?`), t).toBe('Doanh thu hôm nay?');
    expect(fix('Hôm nay ai đi chễ, tri nhánh nào chưa có xổ thu? OK.')).toBe('Hôm nay ai đi trễ, chi nhánh nào chưa có sổ thu? OK.');
    expect(fix('Ai đi trể? Gianh thu tháng chước?')).toBe('Ai đi trễ? Doanh thu tháng trước?');
    expect(fix('Gianh thu'.normalize('NFD'))).toBe('Doanh thu');
  });
  it('writes the streets of the branches the right way', () => {
    expect(fix('Lảnh Bin Thăng thu bao nhiêu')).toBe('Lãnh Binh Thăng thu bao nhiêu');
    expect(fix('394 nguyễn trí thanh hôm qua')).toBe('394 Nguyễn Chí Thanh hôm qua');
  });
  it('leaves everything else as it was heard', () => {
    for (const t of ['', 'OK.', 'Chi nhánh nào đang thu nhiều nhất?', 'Số thu hôm nay', 'An Giang thu bao nhiêu', 'Anh Danh thu bao nhiêu', 'Thu của ngày hôm nay', 'Giảm nhiều nhất là chi nhánh nào?', 'Danh, thu ngân, có đi làm không?', 'DOANH THU hôm nay'])
      expect(fix(t), t).toBe(t);
  });
  it('knows every phrase and street in its own spelling, and no two streets sound the same', () => {
    for (const s of STREETS) expect(fix(`Hôm nay ${s} thu bao nhiêu?`), s).toBe(`Hôm nay ${s} thu bao nhiêu?`);
    const sounds = STREETS.map((s) => s.split(' ').map(sound).join(' '));
    expect(new Set(sounds).size).toBe(sounds.length);
  });
  it('two streets that sound the same: does not choose', () => expect(putRight('nguyễn chí thanh', ['Nguyễn Trí Thanh', 'Nguyễn Chí Thanh'])).toBe('nguyễn chí thanh'));
});

describe('dates that were said in words', () => {
  it.each([
    ['Doanh thu ngày hai lăm tháng mười hai của toàn bộ chi nhánh.', 'Doanh thu ngày 25/12 của toàn bộ chi nhánh.'], // seen by the user, 27/12
    ['Ngày hai mươi lăm tháng mười hai', 'Ngày 25/12'],
    ['ngày 25 tháng 12 ai đi trễ?', 'ngày 25/12 ai đi trễ?'],
    ['ngày một tháng giêng', 'ngày 1/1'],
    ['ngày mười tháng mười năm nay', 'ngày 10/10 năm nay'],
    ['ngày ba mốt tháng mười năm hai nghìn không trăm hai mươi sáu', 'ngày 31/10/2026'],
    ['ngày hai tư tháng tư năm hai ngàn hai sáu', 'ngày 24/4/2026'],
    ['ngày 5 tháng 1 năm 2027', 'ngày 5/1/2027'],
    ['từ ngày hai mươi đến hai mươi ba tháng mười một', 'từ ngày 20 đến 23/11'],
    ['ngày hai hai tháng mười hai, ngày mười lăm thì sao', 'ngày 22/12, ngày 15 thì sao'],
    ['Còn doanh thu của tháng mười hai thì sao?', 'Còn doanh thu của tháng 12 thì sao?'], // seen by the user, 27/12
    ['Tháng mười hai năm hai nghìn không trăm hai mươi sáu', 'Tháng 12/2026'],
    ['so sánh tháng mười một với tháng mười năm nay', 'so sánh tháng 11 với tháng 10 năm nay'],
    ['tháng năm năm nay', 'tháng 5 năm nay'],
    ['chi nhánh mười hai tháng ba thu bao nhiêu', 'chi nhánh mười hai tháng 3 thu bao nhiêu'],
    ['Cách Mạng Tháng Tám tháng mười hai thu bao nhiêu', 'Cách Mạng Tháng Tám tháng 12 thu bao nhiêu'],
    ['ngày hai lăm tháng mười hai'.normalize('NFD'), 'ngày 25/12'],
  ])('%s', (said, want) => expect(datesInDigits(said)).toBe(want));
  it('leaves what is not a date', () => {
    for (const t of ['533 Cách Mạng Tháng Tám tuần này', 'ba tháng gần đây', 'ngày hôm nay', 'mỗi ngày hai lần', 'hai ngày ba chi nhánh', 'ngày 45 tháng 12', 'ngày ba tháng năm nay', 'tháng này', 'tháng năm nay tăng không', 'ba tháng hai lần', 'mỗi tháng hai triệu', '3 Tháng 2', 'mấy tháng', '25/12'])
      expect(datesInDigits(t), t).toBe(t);
  });
});

describe('all of it, as it comes into the text box', () => {
  it.each([
    ['Ai đi chế, ai dắng?', 'Ai đi trễ, ai vắng?'], // the first two and "Triển" were heard so in the trial of 26/12
    ['533 cách mạng tháng Tám tuần này tăng hai giảm?', '533 Cách Mạng Tháng Tám tuần này tăng hay giảm?'],
    ['So sánh thắng này với thán trước', 'So sánh tháng này với tháng trước'],
    ['Triển Đình Thảo thu bao nhiêu?', 'Trịnh Đình Thảo thu bao nhiêu?'],
    ['Chi nhánh Nguyễn Chí Thành hôm nay', 'Chi nhánh Nguyễn Chí Thanh hôm nay'],
    ['Chi nhanh nào chưa có số thu?', 'Chi nhánh nào chưa có sổ thu?'],
    ['Chi nhánh mười tháng mười hai thu bao nhiêu?', 'Chi nhánh 10 tháng 12 thu bao nhiêu?'],
    ['Chi nhánh số hai mươi hai', 'Chi nhánh số 22'],
    ['Ngàn thư của ngày hôm nay.', 'Doanh thu của ngày hôm nay.'], // seen by the user, 27/12
    ['Ngàn thu hôm nay bao nhiêu?', 'Doanh thu hôm nay bao nhiêu?'],
    ['Oanh thu hôm qua bao nhiêu?', 'Doanh thu hôm qua bao nhiêu?'], // the D is not in the user's recording
    ['Oanh thư của tháng mười hai', 'Doanh thu của tháng 12'],
    ['So sánh Triển Đình Thảo với Minh Phụng tháng này.', 'So sánh Trịnh Đình Thảo với Minh Phụng tháng này.'], // this and the next: trial of 27/12
    ['Năm trăm ba mươi ba Cách Mạng Tháng Tám tuần này tăng hai giảm.', '533 Cách Mạng Tháng Tám tuần này tăng hay giảm.'],
    ['năm ba ba cách mạng tháng tám, ba trăm chín tư Nguyễn Trí Thanh', '533 Cách Mạng Tháng Tám, 394 Nguyễn Chí Thanh'],
    ['một trăm lẻ năm Quang Trung và ba trăm Bình Long', '105 Quang Trung và 300 Bình Long'],
  ])('%s', (heard, want) => expect(asWritten(heard, STREETS)).toBe(want));
  it('does not turn a person into a street, or a right question into another one', () => {
    for (const t of ['Nguyễn Chí Thành đi trễ mấy ngày?', 'Phạm Văn Đông có đi làm không?', 'Lê Văn Sơn vắng mấy ngày?', 'Chi nhánh có số thu cao nhất', 'Các chi nhánh năm nay thế nào?', 'Các chi nhánh hai tuần qua', 'Chi nhánh ba tháng gần đây', 'Tổng thu của ngày hôm nay', 'Sổ thu của tháng này', 'Số thu của chi nhánh 5', 'Chị Oanh thu hôm nay bao nhiêu?', 'Thu của ngày hôm nay', 'Đi trả xe cho khách', 'Hai chi nhánh Nguyễn Chí Thanh', 'Năm trăm triệu', 'Có ba người ở Quang Trung vắng'])
      expect(asWritten(t, STREETS), t).toBe(t);
  });
});
