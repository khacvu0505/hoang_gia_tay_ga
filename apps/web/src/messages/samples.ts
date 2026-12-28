// The words of the three example templates, as a customer would see them. The real words are written and approved at Zalo; then these must follow them.
export type Sample = { title: string; before: string; after: string; dayLabel: string; buttons: string[]; voucher?: { title: string; rule: string } };
export const SAMPLES: Record<string, Sample> = {
  thanks: { title: 'Cảm ơn quý khách đã sửa xe', before: 'Cảm ơn quý khách', after: 'đã sửa xe tại Tay Ga Hoàng Gia.', dayLabel: 'Ngày sửa', buttons: ['Liên hệ OA'] },
  service: { title: 'Xe đã tới hạn bảo dưỡng', before: 'Xe của quý khách', after: 'đã tới hạn bảo dưỡng định kỳ.', dayLabel: 'Sửa lần cuối', buttons: ['Đặt lịch qua Zalo'] },
  voucher: {
    title: 'Ưu đãi dành cho quý khách', before: 'Cảm ơn quý khách', after: 'đã từng sửa xe tại Tay Ga Hoàng Gia. Quý khách đưa mã khi thanh toán để nhận ưu đãi.', dayLabel: '',
    buttons: ['Xem mã ưu đãi', 'Liên hệ OA'], voucher: { title: 'Giảm 50.000 đồng', rule: 'Hoá đơn từ 300.000 đồng' },
  },
};
/** Nobody real. */
export const SAMPLE_PERSON = { name: 'Trần Minh Khoa', bike: 'SH 150i', branch: '394 Nguyễn Chí Thanh' };
