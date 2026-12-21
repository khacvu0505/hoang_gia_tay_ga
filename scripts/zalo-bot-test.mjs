// Zalo Bot trial: send the sample morning report to one personal Zalo.
// Trial script only. It does not touch the app or the database. Notes: docs/HANDOFF.md, "Zalo report trial".
// Docs: https://bot.zaloplatforms.com/docs/
//
// Run from the repo root:
//   node --env-file=.dev-tools/.env scripts/zalo-bot-test.mjs me
//   node --env-file=.dev-tools/.env scripts/zalo-bot-test.mjs chat
//   node --env-file=.dev-tools/.env scripts/zalo-bot-test.mjs send [chat_id] [--md]
//
// .dev-tools/.env (git-ignored; create the folder if it is missing, never commit the token):
//   ZALO_BOT_TOKEN=...        (sent to you by "Zalo Bot Manager" when the bot is created)
//   ZALO_CHAT_ID=...          (printed by the "chat" command)
//   REPORT_LINK=...           (optional, default http://localhost:5173)

const API = 'https://bot-api.zaloplatforms.com';
const token = process.env.ZALO_BOT_TOKEN;
const link = process.env.REPORT_LINK || 'http://localhost:5173';
const MAX_TEXT = 2000; // sendMessage limit in the docs

// Sample numbers only (the text agreed in the chat on 21/12). Not real data.
function reportText(md) {
  const h = (s) => (md ? `**${s}**` : s);
  return [
    h('[Hoàng Gia] Báo cáo sáng 21/12'),
    '',
    h('CHẤM CÔNG SÁNG NAY'),
    'Có mặt 147/152 · Trễ 20 · Vắng 5 (không phép 3)',
    '',
    h('DOANH THU HÔM QUA 20/12: 268,4 tr'),
    '• Nồi Tay Ga (14 CN): 171,2 tr',
    '• Tay Ga Hoàng Gia (5 CN): 63,5 tr',
    '• Sài Gòn Tay Ga (3 CN): 33,7 tr',
    'Luỹ kế 01–20/12: 5,40 tỷ / KPI 8,57 tỷ (63%)',
    '',
    h('CẦN CHÚ Ý'),
    h('Nhân sự'),
    '• Hoàng Thanh Châu – Nồi Tay Ga 513 Phạm Văn Đồng: trễ 4 lần trong 7 ngày',
    '• Đỗ Thanh Khoa – Sài Gòn Tay Ga 75 Ký Con: trễ 4 lần trong 7 ngày',
    '• Hoàng Hữu Quân – Nồi Tay Ga 222 Bình Long: trễ 40 phút sáng nay',
    '',
    h('Chưa gửi (hôm qua)'),
    '• Báo cáo cuối ngày: Nồi Tay Ga Lô F C/c Ngô Gia Tự',
    '• Dữ liệu chấm công: không có (22/22 đã gửi)',
    '',
    h('Kinh doanh'),
    '• Chậm KPI nhất: Nồi Tay Ga 533 Cách Mạng Tháng Tám – dự kiến cuối tháng đạt khoảng 87%',
    '• Giảm mạnh: Nồi Tay Ga 242A Lãnh Binh Thăng – hôm qua thấp hơn 35% so với trung bình 7 ngày',
    '',
    `Xem đủ 22 chi nhánh: ${link}`,
    '',
    '(Tin thử – số liệu mẫu)',
  ].join('\n');
}

// Never print the token (it is part of the URL).
const scrub = (s) => (token ? String(s).split(token).join('<token>') : String(s));

async function call(method, body = {}, timeoutMs = 15000) {
  const res = await fetch(`${API}/bot${token}/${method}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(timeoutMs),
  });
  const raw = await res.text();
  let data;
  try {
    data = JSON.parse(raw);
  } catch {
    data = { ok: false, description: raw.slice(0, 300) };
  }
  return { status: res.status, data };
}

function fail(what, { status, data }) {
  console.error(`${what} failed. HTTP ${status}`);
  console.error(scrub(JSON.stringify(data, null, 2)));
  const code = data?.error_code ?? status;
  if (code === 401) console.error('→ Token is wrong or expired.');
  if (code === 410) console.error('→ chat_id is not valid.');
  if (code === 422) console.error('→ The bot is not allowed to message this chat_id (the person may need to message the bot first).');
  if (code === 429) console.error('→ Monthly message quota is used up.');
  process.exitCode = 1;
}

async function me() {
  const r = await call('getMe');
  if (!r.data?.ok) return fail('getMe', r);
  console.log('Token OK. Bot:', JSON.stringify(r.data.result));
}

// Waits (up to ~2 minutes) for a message sent to the bot and prints its chat id.
async function chat() {
  console.log('Now open the bot in Zalo and send it any message (waiting up to 2 minutes)…');
  const until = Date.now() + 120_000;
  while (Date.now() < until) {
    let r;
    try {
      r = await call('getUpdates', { timeout: '30' }, 40_000);
    } catch (e) {
      if (e?.name === 'TimeoutError') continue;
      throw e;
    }
    const msg = r.data?.result?.message;
    if (r.data?.ok && msg?.chat?.id) {
      console.log(`Got a message from "${msg.from?.display_name ?? '?'}": ${JSON.stringify(msg.text ?? '')}`);
      console.log(`chat type: ${msg.chat.chat_type ?? '?'}`);
      console.log(`\nAdd this line to .dev-tools/.env:\nZALO_CHAT_ID=${msg.chat.id}`);
      return;
    }
    const code = r.data?.error_code ?? r.status;
    if (code === 408 || (r.data?.ok && !msg)) continue; // nothing new yet
    return fail('getUpdates', r);
  }
  console.error('No message arrived in 2 minutes. Send the bot a message and run "chat" again.');
  process.exitCode = 1;
}

async function send(args) {
  const md = args.includes('--md');
  const chatId = args.find((a) => !a.startsWith('--')) || process.env.ZALO_CHAT_ID;
  if (!chatId) {
    console.error('No chat id. Run the "chat" command first, or pass it: send <chat_id>');
    process.exitCode = 1;
    return;
  }
  const text = reportText(md);
  if (text.length > MAX_TEXT) {
    console.error(`Text is ${text.length} characters; the limit is ${MAX_TEXT}.`);
    process.exitCode = 1;
    return;
  }
  const body = { chat_id: chatId, text };
  if (md) body.parse_mode = 'markdown';
  const r = await call('sendMessage', body);
  if (!r.data?.ok) return fail('sendMessage', r);
  console.log(`Sent (${text.length} characters, ${md ? 'markdown' : 'plain text'}) at ${new Date().toLocaleString('vi-VN')}.`);
  console.log('Result:', JSON.stringify(r.data.result));
}

const [cmd, ...args] = process.argv.slice(2);
const commands = { me, chat, send };

if (!commands[cmd]) {
  console.log('Usage: node --env-file=.dev-tools/.env scripts/zalo-bot-test.mjs <me | chat | send [chat_id] [--md]>');
  process.exitCode = cmd ? 1 : 0;
} else if (!token) {
  console.error('ZALO_BOT_TOKEN is not set. Put it in .dev-tools/.env (see the top of this file).');
  process.exitCode = 1;
} else {
  try {
    await commands[cmd](args);
  } catch (e) {
    console.error(scrub(`${e?.name ?? 'Error'}: ${e?.message ?? e}`));
    process.exitCode = 1;
  }
}
