// Payslips on paper, in the layout of the client's own. Printed from a frame of its own, so nothing of the page comes along.
import { monthLabel } from '../dashboard/month';
import { PARTS, type Rule } from './calc';
import { type PayRow, PART_LABEL, vnd } from './pay';

const esc = (s: string) => s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
const day = (n: number) => n.toLocaleString('vi-VN', { maximumFractionDigits: 2 });

function slip(r: PayRow, month: string, rule: Rule, logo: string): string {
  const [l, p] = [r.line!, r.pay!];
  const row = (label: string, value: string, cls = '') => `<tr${cls && ` class="${cls}"`}><td>${esc(label)}</td><td>${esc(value)}</td></tr>`;
  const money = (label: string, n: number, cls = '') => row(label, vnd(n), cls);
  return `<section>
  <header><img src="${esc(logo)}" alt=""><p><b>CÔNG TY CỔ PHẦN HỆ THỐNG TAY GA HOÀNG GIA</b><br><b>Địa chỉ:</b> 51 Nguyễn Hữu Cầu, Phường Tân Định, TP HCM.</p></header>
  <h1>PHIẾU LƯƠNG NHÂN VIÊN</h1><h2>Tháng ${monthLabel(month)}</h2>
  <table>${row('Mã nhân viên', r.code)}${row('Họ và tên', r.name)}${row('Vị trí làm việc', r.branch, 'h')}${row('Chức vụ', l.title)}${row('Ngày làm thực tế', p.days === null ? '' : day(p.days))}${l.paidLeave ? row('Nghỉ phép có lương', day(l.paidLeave)) : ''}${p.off === null || l.work !== null || (r.attendance?.partMonth && l.off === null) ? '' : row('Nghỉ không lương', day(p.off))}${p.extra ? row(`Trừ thêm do nghỉ hơn ${day(rule.freeOff)} ngày`, day(p.extra)) : ''}</table>
  <table>${row('Khoản mục', 'Số tiền', 'h')}${PARTS.map((k) => money(PART_LABEL[k], l[k])).join('')}${money('Tổng thu nhập', p.total, 'r')}${l.bonus ? money('Thưởng / điều chỉnh', l.bonus) : ''}${money('Tổng TN thực tế', p.income!, 'h')}${money('BHXH', l.insurance)}${money('Tạm ứng', l.advance)}${row(`Đi trễ${p.late ? ` (${p.late} lần)` : ''}`, vnd(p.fine!))}${money('Lương chuyển khoản', l.transfer)}${money('Thực nhận', p.net!, 'n')}</table>
  <small>* Nhân sự nghỉ vượt ${day(rule.freeOff)} ngày x${day(rule.factor)} số ngày nghỉ</small></section>`;
}

/** One A5 page for each person. Everybody in `rows` has a `net`. `name` becomes the name of the PDF. */
export function slipsHtml(rows: PayRow[], month: string, rule: Rule, logo: string, name: string): string {
  return `<!doctype html><html lang="vi"><head><meta charset="utf-8"><title>Phiếu lương ${esc(name)} ${monthLabel(month)}</title><style>
    @page { size: A5; margin: 10mm } body { font: 13px/1.35 "Times New Roman", serif; color: #000; margin: 0 }
    header { display: flex; justify-content: space-between; align-items: center; gap: 16px } header img { height: 34px } header p { margin: 0; font: 9px/1.4 Arial, sans-serif }
    h1 { margin: 10px 0 0; font-size: 20px; text-align: center; color: #d0021b } h2 { margin: 2px 0 8px; font-size: 14px; text-align: center; color: #d0021b }
    table { width: 100%; border-collapse: collapse; margin-bottom: 10px } td { border: 1px solid #000; padding: 3px 6px; width: 50% } td + td { text-align: center }
    .h td { font-weight: 700; background: #e2efda } .r td { font-weight: 700; color: #d0021b } .n td { font-weight: 700; font-size: 16px; background: #e2efda } .n td:first-child { color: #d0021b }
    small { font-style: italic } section + section { break-before: page } * { print-color-adjust: exact; -webkit-print-color-adjust: exact }
  </style></head><body>${rows.map((r) => slip(r, month, rule, logo)).join('')}</body></html>`;
}

export function printSlips(rows: PayRow[], month: string, rule: Rule, name: string) {
  const f = document.createElement('iframe');
  f.setAttribute('aria-hidden', 'true');
  f.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0';
  f.srcdoc = slipsHtml(rows, month, rule, new URL('/hoanggia-logo.webp', window.location.href).href, name);
  f.onload = () => {
    f.contentWindow!.onafterprint = () => f.remove();
    f.contentWindow!.focus();
    f.contentWindow!.print();
  };
  document.body.append(f);
}
