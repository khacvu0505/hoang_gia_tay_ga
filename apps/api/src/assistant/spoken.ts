// Puts right what speech recognition wrote with the wrong letters: "Gianh thu" is "Doanh thu". Only whole phrases we know;
// anything else stays as it was heard, for the person to see in the text box. Free check with many sentences: .dev-tools/assistant/heard-check.ts
/** The phrase, and what it was or can be heard as when that does not sound the same (`sound` finds the rest by itself: "đi chễ", "tri nhánh"). No real phrase may stand here. */
const PHRASES: Record<string, string[]> = {
  'doanh thu': ['oanh thu', 'ngàn thu', 'ngàn thư', 'gian thư', 'doang thu', 'quanh thu', 'xoanh thu', 'doanh thư', 'doanh thủ', 'doanh thù'],
  'doanh số': [],
  'sổ thu': [],
  'chưa có sổ thu': ['chưa có số thu'], // "số thu" alone can be the amount
  'thiếu sổ thu': ['thiếu số thu'],
  'chưa gửi sổ thu': ['chưa gửi số thu'],
  'chấm công': ['chấm con', 'trầm công', 'chậm công', 'chăm công'],
  'chi nhánh': ['chi nhanh', 'chi nhành'],
  'đi trễ': ['đi chế', 'đi trẻ', 'đi trế', 'đi trị', 'đi trề'],
  'ai vắng': ['ai vắn'],
  'về sớm': [],
  'tóm tắt': ['tốm tắt', 'tôm tắt', 'tóm tát'],
  'so sánh': [],
  'giảm nhiều': [],
  'nhiều nhất': ['nhiều nhứt'],
  'tăng hay giảm': ['tăng hai giảm'],
  'nhân viên': [],
  'khách hàng': [],
  'hôm nay': ['hôm nai', 'hôm này'],
  'tuần này': ['tuần nài'],
  'tuần trước': [],
  'tháng này': ['tháng nài', 'thắng này', 'thán này'],
  'tháng trước': ['thắng trước', 'thán trước'],
};

const TONES = /[\u0300\u0301\u0303\u0309\u0323]/g;
const ONSET: Record<string, string> = { gi: 'd', v: 'd', r: 'd', tr: 'ch', s: 'x' };
/** One syllable, the same for spellings that many people say the same way: d/gi/v/r, tr/ch, s/x, hỏi/ngã, -nh/-n, -c/-ch/-t, oa/a before a last consonant. */
export function sound(syllable: string): string {
  const marks = syllable.toLowerCase().normalize('NFD');
  const tone = (marks.match(TONES)?.[0] ?? '').replace('\u0303', '\u0309');
  const [, first = '', rest] = /^(ngh?|nh|gh|gi(?=.)|kh|ph|th|tr|ch|qu|[bcdđghklmnprstvx])?(.*)$/u.exec(marks.replace(TONES, '').normalize('NFC'))!;
  const end = rest.replace(/^o(?=[aă]\p{L})/u, '').replace(/^y$/, 'i').replace(/nh$/, 'n').replace(/(?:ch|c)$/, 't');
  return `${ONSET[first] ?? first}|${end}|${tone}`;
}

const syllables = (text: string) => [...text.matchAll(/[\p{L}\p{N}]+/gu)].map((m) => ({ at: m.index, end: m.index + m[0].length, text: m[0] }));
const isCapital = (t: string) => /^\p{Lu}/u.test(t);

type Word = { at: number; end: number; text: string; sound: string };
type Known = { name: string; sounds: string[]; street: boolean };
/** The same street with one syllable heard as another that begins or ends the same: "Triển Đình Thảo". */
function nearly(k: Known, part: Word[]): boolean {
  const off = k.sounds.flatMap((s, i) => (s === part[i].sound ? [] : [[s.split('|'), part[i].sound.split('|')]]));
  return k.street && k.sounds.length > 2 && off.length === 1 && [0, 1].some((x) => off[0][0][x] === off[0][1][x]);
}
/** "chi nhánh …", "533 …", "so sánh … với …", "… thu bao nhiêu": a shop. Anywhere else it can be a person: "Nguyễn Chí Thành đi trễ mấy ngày". */
const isShop = (before: string, after: string) =>
  /(?:^|[^\p{L}])(?:chi nhánh|tiệm|đường|so sánh|\d+\p{L}?|trăm(?: \p{L}+){1,3}) $/iu.test(before) ||
  /so sánh .*(?:với|và) $/iu.test(before) ||
  /^,? (?:(?:hôm|tuần|tháng) \p{L}+ )?(?:thu|doanh thu|bán)(?!\p{L})/iu.test(after);

/** `streets`: names as they are written in the app. */
export function putRight(heard: string, streets: string[]): string {
  const text = heard.normalize('NFC');
  const make = (name: string, as: string, street: boolean): Known => ({ name, sounds: syllables(as).map((s) => sound(s.text)), street });
  const known = [...Object.entries(PHRASES).flatMap(([name, wrong]) => [name, ...wrong].map((as) => make(name, as, false))), ...streets.map((s) => make(s.normalize('NFC'), s, true))]
    .filter((k) => k.sounds.length > 1) // one syllable alone is too easily another word
    .sort((a, b) => b.sounds.length - a.sounds.length);
  const words: Word[] = syllables(text).map((w) => ({ ...w, sound: sound(w.text) }));
  let out = '';
  let done = 0;
  for (let i = 0; i < words.length; ) {
    const partOf = (k: Known) => {
      const part = words.slice(i, i + k.sounds.length);
      return part.length === k.sounds.length && !part.some((w, j) => j > 0 && text.slice(part[j - 1].end, w.at).trim()) ? part : null;
    };
    let fits = known.filter((k) => {
      const part = partOf(k);
      if (!part || part.some((w, j) => w.sound !== k.sounds[j])) return false;
      // A capital in the middle of a sentence is somebody's name: "anh Danh thu bao nhiêu".
      const opens = /(?:^|[.?!…])\s*$/.test(text.slice(0, words[i].at));
      return k.street || !part.some((w, j) => isCapital(w.text) && !(j === 0 && opens));
    });
    if (!fits.length)
      fits = known.filter((k) => {
        const part = partOf(k);
        return part && nearly(k, part) && isShop(text.slice(0, part[0].at), text.slice(part.at(-1)!.end));
      });
    if (!fits.length) {
      i++;
      continue;
    }
    const n = fits[0].sounds.length;
    const { at } = words[i];
    const { end } = words[i + n - 1];
    const was = text.slice(at, end);
    const names = [...new Set(fits.filter((f) => f.sounds.length === n).map((f) => f.name))];
    const { name, street } = fits[0];
    // Two streets that sound the same: not ours to choose. Right already: left alone, but a long street gets its capitals.
    if (names.length === 1 && (street && n > 2 ? was !== name : was.toLowerCase() !== name.toLowerCase())) {
      out += text.slice(done, at) + (isCapital(was) ? name[0].toUpperCase() + name.slice(1) : name);
      done = end;
    }
    i += n;
  }
  return out + text.slice(done);
}

const REAL_THU = /^(?:tổng|sổ|số|mức|tiền|khoản|nguồn|phần|đã|đang|sẽ|có|chưa|được|phải|cần|mới|vừa|lại|hay|và|còn|cả|lượt|kỳ|mùa|bài|lá|bức|văn|bí|thống)$/iu;
/** The first word is what the microphone spoils most (user, 26 and 27/12: "Gianh thu", "Ngàn thư"). "[one odd word] thu của ngày …" at the start can only be the revenue. */
export const firstWord = (text: string): string =>
  text.normalize('NFC').replace(/^(\s*)(\p{L}+) (?:thu|thư|thủ|thù)(?= của (?:ngày|hôm|tuần|tháng|quý|năm|toàn bộ|tất cả|các chi nhánh|chi nhánh)(?!\p{L}))/iu, (all, space: string, word: string) => (REAL_THU.test(word) ? all : `${space}Doanh thu`));

const UNIT: Record<string, number> = { một: 1, mốt: 1, hai: 2, ba: 3, bốn: 4, tư: 4, năm: 5, lăm: 5, nhăm: 5, sáu: 6, bảy: 7, bẩy: 7, tám: 8, chín: 9 };
const ONE = 'một|hai|ba|bốn|tư|năm|sáu|bảy|bẩy|tám|chín';
const AFTER_TEN = 'một|mốt|hai|ba|bốn|tư|lăm|nhăm|sáu|bảy|bẩy|tám|chín'; // not "năm": "tháng mười năm nay" is October of this year
const BIG_DAY = `mười(?: (?:${AFTER_TEN}))?|(?:hai|ba)(?: mươi)? (?:${AFTER_TEN})|(?:hai|ba) mươi`;
const DAY = `\\d{1,2}|${BIG_DAY}|${ONE}`;
const MONTH = `\\d{1,2}|mười(?: (?:một|hai))?|giêng|chạp|${ONE}`;
const YEAR = `20\\d\\d|hai (?:nghìn|ngàn)(?: không trăm)? (?:${BIG_DAY})|hai không (?:${BIG_DAY})`;
const END = '(?![\\p{L}\\p{N}])';
const DATE = new RegExp(`(?<![\\p{L}\\p{N}])(ngày|đến|tới) (${DAY}) tháng (${MONTH})${END}(?! (?:nay|ngoái|trước|sau)${END})(?: năm (${YEAR})${END})?`, 'giu');
const DAY_ONLY = new RegExp(`(?<![\\p{L}\\p{N}])(ngày) (${BIG_DAY})${END}`, 'giu');
const MONTH_ONLY = new RegExp(`(?<![\\p{L}\\p{N}])(tháng) (${MONTH})${END}(?: năm (${YEAR})${END})?`, 'giu');
const COUNT_BEFORE = new RegExp(`(?<![\\p{L}\\p{N}])(?:(?:\\d+|mươi|mười|lăm|mốt|${ONE}) )+$`, 'iu');
/** "ba tháng hai lần", "mỗi tháng hai triệu", "Cách Mạng Tháng Tám": a number of months, or a street. "chi nhánh mười tháng ba" is March. */
function isMonth(before: string, after: string): boolean {
  if (/(?:^|\s)(?:mạng|mỗi|mấy|hàng|hằng|từng|vài|nhiều) $/iu.test(before) || /^ (?:mươi|trăm|nghìn|ngàn|triệu|tỷ|lần)(?!\p{L})/iu.test(after)) return false;
  const count = COUNT_BEFORE.exec(before);
  return !count || /(?:chi nhánh|tháng) $/iu.test(before.slice(0, count.index));
}

/** "hai mươi lăm", "hai lăm", "mười", "12" → the number. */
function numberOf(words: string): number {
  const w = words.toLowerCase();
  if (/^\d+$/.test(w)) return Number(w);
  if (w === 'giêng') return 1;
  if (w === 'chạp') return 12;
  const parts = w.split(' ').filter((p) => p !== 'mươi');
  if (parts[0] === 'mười') return 10 + (UNIT[parts[1]] ?? 0);
  return parts.length === 2 || w.endsWith('mươi') ? UNIT[parts[0]] * 10 + (UNIT[parts[1]] ?? 0) : UNIT[parts[0]];
}
const BRANCH = new RegExp(`(?<![\\p{L}\\p{N}])(chi nhánh(?: số)?) (${BIG_DAY}|${ONE})${END}(?! (?:nay|ngoái|mươi|trăm|triệu|ngày|tuần|quý|lần|người|giờ|chi nhánh)${END})(?! (?:tháng|năm)${END}(?! (?:${MONTH})${END}))`, 'giu');
/** "chi nhánh mười" → "chi nhánh 10", the way the app writes it. Not "các chi nhánh hai tuần qua", "chi nhánh năm nay". */
export const branchInDigits = (text: string): string => text.normalize('NFC').replace(BRANCH, (_, before: string, n: string) => `${before} ${numberOf(n)}`);

const yearOf = (y: string) => (/^\d/.test(y) ? y : 2000 + numberOf(y.toLowerCase().replace(/^hai (?:nghìn|ngàn|không)(?: không trăm)? /, '')));
/** "ngày hai lăm tháng mười hai" → "ngày 25/12", "tháng mười hai" → "tháng 12". */
export function datesInDigits(text: string): string {
  return text
    .normalize('NFC')
    .replace(DATE, (all, before: string, d: string, m: string, y?: string) => {
      const [day, month] = [numberOf(d), numberOf(m)];
      if (day < 1 || day > 31 || month < 1 || month > 12) return all;
      return `${before} ${day}/${month}${y ? `/${yearOf(y)}` : ''}`;
    })
    .replace(DAY_ONLY, (all, before: string, d: string) => (numberOf(d) <= 31 ? `${before} ${numberOf(d)}` : all))
    .replace(MONTH_ONLY, (all: string, word: string, m: string, y: string | undefined, at: number, whole: string) => {
      const after = whole.slice(at + all.length);
      const unclear = m.toLowerCase() === 'năm' && !y && /^ (?:nay|ngoái|trước|sau)(?!\p{L})/iu.test(after); // this year, or May?
      if (unclear || numberOf(m) > 12 || numberOf(m) < 1 || !isMonth(whole.slice(0, at), after)) return all;
      return `${word} ${numberOf(m)}${y ? `/${yearOf(y)}` : ''}`;
    });
}

const TWO = `mười(?: (?:${AFTER_TEN}))?|(?:hai|ba|bốn|năm|sáu|bảy|tám|chín)(?: mươi)?(?: (?:${AFTER_TEN}|năm))?`;
const HOUSE = `(?:${ONE}) trăm(?: (?:linh|lẻ) (?:${ONE})| (?:${TWO}))?|(?:${ONE})(?: (?:${ONE})){1,2}|(?:hai|ba|bốn|năm|sáu|bảy|tám|chín) mươi(?: (?:${AFTER_TEN}))?|(?:hai|ba|bốn|năm|sáu|bảy|tám|chín) (?:lăm|mốt)|mười(?: (?:${AFTER_TEN}))?`;
/** "năm trăm ba mươi ba", "năm ba ba" → 533. */
function houseNumber(words: string): number {
  const [hundreds, rest] = words.toLowerCase().includes(' trăm') ? words.toLowerCase().split(' trăm') : ['', words.toLowerCase()];
  const w = rest.trim().replace(/^(?:linh|lẻ) /, '');
  if (!hundreds) return w.split(' ').every((x) => x in UNIT) ? Number(w.split(' ').map((x) => UNIT[x]).join('')) : numberOf(w);
  return UNIT[hundreds] * 100 + (w ? numberOf(w) : 0);
}
/** The number of a house, only right before one of our streets. */
function housesInDigits(text: string, streets: string[]): string {
  if (!streets.length) return text;
  const names = streets.map((s) => s.normalize('NFC').replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')).join('|');
  return text.replace(new RegExp(`(?<![\\p{L}\\p{N}])(?<!chi nhánh )(${HOUSE}) (?=(?:${names})${END})`, 'giu'), (_, n: string) => `${houseNumber(n)} `);
}

/** All of it, for the text box. */
export const asWritten = (heard: string, streets: string[]): string => datesInDigits(branchInDigits(housesInDigits(putRight(firstWord(heard), streets), streets)));
