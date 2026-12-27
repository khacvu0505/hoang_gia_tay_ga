// Trợ lý AI: ready questions, a text box, short answers with a link to the page the numbers are on. The chat is gone when the web page is closed.
import { useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { Button, Drawer, Input, type GetRef } from 'antd';
import { go, type PageKey } from '../App';
import { Loading } from '../look/Look';
import { IcAsk, IcBook, IcClock, IcDrop, IcHome, IcMic, IcSend, IcShop, IcSpark, IcStop } from '../shell/icons';
import { OpenStaffCtx, StaffLink } from '../search/staffLink';
import { ask, cutNumbers, linesOf, MAX_QUESTION, nextQuestions, PAGE_LINK, QUESTIONS, type Part, type Said } from './assistant';
import { ChatChart } from './ChatChart';
import { canListen, useMic } from './useMic';
import { addWords } from './voice';
import './assistant.css';

const ICON = { day: IcHome, people: IcClock, drop: IcDrop, book: IcBook };
const PAGE_ICON: Partial<Record<PageKey, () => ReactNode>> = { sales: IcShop, attendance: IcClock };

export function AssistantDrawer({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [said, setSaid] = useState<Said[]>([]);
  const [text, setText] = useState('');
  const typed = useRef(''); // the same text, for what is said while the page is not drawn again yet
  const [trouble, setTrouble] = useState(''); // what to know about the microphone
  const [busy, setBusy] = useState(false);
  const asking = useRef(false); // the same, known at once
  const end = useRef<HTMLDivElement>(null);
  const asked = useRef<HTMLParagraphElement>(null);
  const box = useRef<GetRef<typeof Input.TextArea>>(null);
  const openStaff = useContext(OpenStaffCtx);
  const put = (t: string) => setText((typed.current = t));
  const mic = useMic({
    onWords: (w) => {
      const all = addWords(typed.current, w, Infinity);
      const fits = all.length <= MAX_QUESTION;
      put(all.slice(0, MAX_QUESTION));
      setTrouble(fits ? '' : 'Câu hỏi dài quá nên phần cuối bị cắt. Anh/chị sửa ngắn lại rồi bấm nút gửi.');
      return fits;
    },
    onSend: () => void send(typed.current, true),
    onUnclear: () => setTrouble(typed.current.trim() ? 'Em chưa nghe rõ đoạn vừa rồi. Anh/chị nói lại, hoặc bấm nút gửi.' : 'Em chưa nghe rõ, anh/chị nói lại giúp em.'),
    onOff: (held) => setTrouble(typed.current.trim() ? (held ? 'Micro đã tắt. Anh/chị vừa chạm vào ô nên em chưa gửi. Sửa xong thì bấm nút gửi.' : 'Micro đã tắt. Câu hỏi còn trong ô, bấm nút gửi để hỏi.') : 'Micro đã tắt vì em không nghe thấy gì. Bấm micro để nói lại.'),
    onError: setTrouble,
  });

  const { cancel, keepReady } = mic;
  useEffect(() => {
    if (open) return;
    cancel();
    setTrouble('');
  }, [open, cancel]);

  useEffect(() => keepReady(open), [open, keepReady]);

  // Spoken words come in at the end of the box: that end is shown.
  useEffect(() => {
    const el = box.current?.resizableTextArea?.textArea;
    if (el && el !== document.activeElement) el.scrollTop = el.scrollHeight;
  }, [text]);

  useEffect(() => {
    if (!said.length) return;
    // Waiting: down to the end. Answered: the question goes to the top, so a long answer with a chart is read from its start.
    if (busy) end.current?.scrollIntoView({ block: 'end' });
    else asked.current?.scrollIntoView({ block: 'start' });
  }, [said, busy]);

  async function listen() {
    setTrouble('');
    await mic.start();
  }
  /** Gửi while the microphone is on: the last words are still written down first. */
  /** The box is touched while the microphone is on: the question waits for the person. */
  function holdBack() {
    if (!mic.on) return;
    mic.hold();
    if (typed.current.trim() || mic.writing) setTrouble('Em không tự gửi nữa. Sửa xong thì bấm nút gửi.');
  }
  async function submit() {
    const spoken = mic.on || mic.writing;
    if (spoken && !(await mic.finish())) return; // already sent, or it went wrong and says so
    if (asking.current) return; // the microphone went off at the same moment and sent it
    if (spoken && !typed.current.trim()) return setTrouble('Em chưa nghe thấy câu hỏi. Bấm micro rồi nói lại, hoặc gõ vào ô.');
    await send(typed.current, spoken);
  }

  /** `spoken`: the keyboard of a phone stays away. */
  async function send(question: string, spoken = false) {
    const q = question.trim();
    if (!q || asking.current) return;
    asking.current = true;
    mic.cancel();
    setTrouble('');
    put('');
    setBusy(true);
    setSaid((s) => [...s, { role: 'user', text: q }]);
    let reply: Said;
    try {
      reply = { role: 'assistant', ...(await ask(q, said)) };
    } catch (e) {
      reply = { role: 'assistant', text: (e as Error).message, pages: [], people: {}, failed: true };
    }
    setSaid((s) => [...s, reply]);
    asking.current = false;
    setBusy(false);
    if (!spoken) box.current?.focus({ preventScroll: true });
  }

  // A person or a page opens where the chat is now, so the chat makes room. It is still there when opened again.
  const openPage = (page: PageKey, query?: string) => {
    onClose();
    go(page, query);
  };
  const openPerson = (id: number) => {
    onClose();
    openStaff(id);
  };

  return (
    <Drawer
      open={open}
      onClose={onClose}
      size={480}
      rootClassName="hg-chat-drawer"
      closable={{ placement: 'end' }}
      title={
        <div className="hg-chat-head">
          <i aria-hidden>
            <IcAsk />
          </i>
          <span>
            <b>Trợ lý AI</b>
            <small>Trả lời từ số liệu trong app</small>
          </span>
        </div>
      }
      styles={{ body: { padding: 0 } }}
      afterOpenChange={(o) => o && box.current?.focus({ preventScroll: true })}
    >
      <OpenStaffCtx.Provider value={openPerson}>
        <div className="hg-chat">
          <div className="hg-chat-log" aria-live="polite">
            {!said.length && (
              <div className="hg-chat-start">
                <h2>Anh/chị muốn xem gì?</h2>
                <p>{canListen() ? 'Bấm một câu dưới đây, tự viết hoặc nói.' : 'Bấm một câu dưới đây, hoặc tự viết câu hỏi.'}</p>
                <div className="hg-chat-ready">
                  {QUESTIONS.map((q) => {
                    const Icon = ICON[q.icon];
                    return (
                      <button key={q.ask} type="button" className="hg-b" onClick={() => void send(q.ask)}>
                        <Icon />
                        <span>
                          <b>{q.ask}</b>
                          <small>{q.about}</small>
                        </span>
                        <svg className="hg-go" viewBox="0 0 24 24" aria-hidden>
                          <path d="M9 6l6 6-6 6" />
                        </svg>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
            {said.map((s, i) =>
              s.role === 'user' ? (
                <p key={i} className="hg-chat-q" ref={i >= said.length - 2 ? asked : undefined}>
                  {s.text}
                </p>
              ) : (
                <div key={i} className={s.failed ? 'hg-chat-a failed' : 'hg-chat-a'}>
                  <Who />
                  <Lines said={s} />
                  {s.chart && <ChatChart chart={s.chart} people={s.people} open={{ page: openPage, person: openPerson }} />}
                  {s.pages.length > 0 && (
                    <div className="hg-chat-links">
                      {s.pages.map((p) => {
                        const link = PAGE_LINK[p];
                        const Icon = link && PAGE_ICON[link.page];
                        return (
                          link && (
                            <button key={p} type="button" className="hg-b" onClick={() => openPage(link.page)}>
                              {Icon && <Icon />}
                              {link.label} ›
                            </button>
                          )
                        );
                      })}
                    </div>
                  )}
                </div>
              ),
            )}
            {busy && (
              <div className="hg-chat-a">
                <Who />
                <div className="hg-chat-wait">
                  <Loading small /> Đang xem số liệu…
                </div>
              </div>
            )}
            <div ref={end} className="hg-chat-end" />
          </div>
          <div className="hg-chat-foot">
            {said.length > 0 && (
              <div className="hg-chat-next" role="group" aria-label="Gợi ý">
                {nextQuestions(said).map((q) => (
                  <button key={q.ask} type="button" className="hg-b" disabled={busy} aria-label={q.ask} title={q.ask} onClick={() => void send(q.ask)}>
                    {q.short}
                  </button>
                ))}
              </div>
            )}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void submit();
              }}
            >
              <Input.TextArea
                ref={box}
                size="large"
                autoSize={{ minRows: 1, maxRows: 5 }}
                value={text}
                onChange={(e) => {
                  if (e.target.value === typed.current) return; // a browser add-on, not the person
                  put(e.target.value);
                  setTrouble('');
                  holdBack();
                }}
                onPointerDown={(e) => e.isTrusted && holdBack()}
                onPressEnter={(e) => {
                  if (e.shiftKey || e.nativeEvent.isComposing) return; // a new line; or a Vietnamese keyboard still putting the marks on
                  e.preventDefault();
                  void submit();
                }}
                maxLength={MAX_QUESTION}
                placeholder={mic.on ? (mic.ready ? 'Mời anh/chị nói…' : 'Chờ chút, đang mở micro…') : canListen() ? 'Viết hoặc nói câu hỏi' : 'Hỏi về doanh thu, chấm công…'}
                aria-label="Câu hỏi"
              />
              {canListen() && (
                <Button
                  size="large"
                  className={mic.on ? `hg-chat-mic ${mic.ready ? 'on' : 'opening'}${mic.voice ? ' voice' : ''}` : 'hg-chat-mic'}
                  disabled={busy || (mic.writing && !mic.on)}
                  aria-label={mic.on ? 'Tắt micro' : 'Bật micro'}
                  title={mic.on ? 'Tắt micro' : 'Bật micro'}
                  icon={mic.ready ? <IcStop /> : <IcMic />}
                  onClick={() => void (mic.on ? mic.finish() : listen())}
                />
              )}
              <Button type="primary" size="large" htmlType="submit" disabled={busy || !(text.trim() || mic.on || mic.writing)} aria-label="Gửi" title="Gửi" icon={<IcSend />} />
            </form>
            <p className={trouble ? 'hg-lb hg-chat-trouble' : 'hg-lb'} role="status">
              {trouble || (mic.writing ? 'Đang ghi thành chữ…' : mic.on && !mic.ready ? 'Chờ chút, đang mở micro…' : mic.on ? mic.sendIn ? <><b>Tự gửi sau {mic.sendIn} giây.</b> Nói tiếp, hoặc chạm vào ô để sửa.</> : <><b>Đang nghe.</b> Nói xong thì ngừng, em tự gửi.</> : 'AI có thể nhầm. Số trên các trang là số chính.')}
            </p>
          </div>
        </div>
      </OpenStaffCtx.Provider>
    </Drawer>
  );
}

/** Whose words these are, on top of every answer. */
const Who = () => (
  <div className="hg-chat-who">
    <IcSpark /> Trợ lý AI
  </div>
);

/** Lines that start with "- " become one list. */
function Lines({ said }: { said: Extract<Said, { role: 'assistant' }> }) {
  const lines = linesOf(said.text, said.people);
  const show = (parts: Part[]) => parts.map((p, i) => (typeof p === 'string' ? cutNumbers(p).map((t, j) => (j % 2 ? <b key={j}>{t}</b> : t)) : <StaffLink key={i} id={p.id}>{p.name}</StaffLink>));
  return lines.map((l, i) => {
    if (!l.item) return <p key={i}>{show(l.parts)}</p>;
    if (lines[i - 1]?.item) return null; // already in the list above
    const after = lines.slice(i).findIndex((x) => !x.item);
    return (
      <ul key={i}>
        {lines.slice(i, after < 0 ? undefined : i + after).map((x, j) => (
          <li key={j}>{show(x.parts)}</li>
        ))}
      </ul>
    );
  });
}
