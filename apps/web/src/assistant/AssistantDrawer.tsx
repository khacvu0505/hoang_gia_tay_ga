// Trợ lý AI: ready questions, a text box, short answers with a link to the page the numbers are on. The chat is gone when the web page is closed.
import { useContext, useEffect, useRef, useState } from 'react';
import { Button, Drawer, Input, type InputRef } from 'antd';
import { go, type PageKey } from '../App';
import { Loading } from '../look/Look';
import { IcBook, IcClock, IcDrop, IcHome } from '../shell/icons';
import { OpenStaffCtx, StaffLink } from '../search/staffLink';
import { ask, linesOf, nextQuestions, PAGE_LINK, QUESTIONS, type Part, type Said } from './assistant';
import { ChatChart } from './ChatChart';
import './assistant.css';

const ICON = { day: IcHome, people: IcClock, drop: IcDrop, book: IcBook };

export function AssistantDrawer({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [said, setSaid] = useState<Said[]>([]);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const end = useRef<HTMLDivElement>(null);
  const asked = useRef<HTMLParagraphElement>(null);
  const box = useRef<InputRef>(null);
  const openStaff = useContext(OpenStaffCtx);

  useEffect(() => {
    if (!said.length) return;
    // Waiting: down to the end. Answered: the question goes to the top, so a long answer with a chart is read from its start.
    if (busy) end.current?.scrollIntoView({ block: 'end' });
    else asked.current?.scrollIntoView({ block: 'start' });
  }, [said, busy]);

  async function send(question: string) {
    const q = question.trim();
    if (!q || busy) return;
    setText('');
    setBusy(true);
    setSaid((s) => [...s, { role: 'user', text: q }]);
    let reply: Said;
    try {
      reply = { role: 'assistant', ...(await ask(q, said)) };
    } catch (e) {
      reply = { role: 'assistant', text: (e as Error).message, pages: [], people: {}, failed: true };
    }
    setSaid((s) => [...s, reply]);
    setBusy(false);
    box.current?.focus({ preventScroll: true });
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
    <Drawer open={open} onClose={onClose} size={480} title="Trợ lý AI" styles={{ body: { padding: 0 } }} afterOpenChange={(o) => o && box.current?.focus({ preventScroll: true })}>
      <OpenStaffCtx.Provider value={openPerson}>
        <div className="hg-chat">
          <div className="hg-chat-log" aria-live="polite">
            {!said.length && (
              <div className="hg-chat-start">
                <h2>Anh/chị muốn xem gì?</h2>
                <p>Em trả lời từ số liệu doanh thu và chấm công trong app.</p>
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
                  <Lines said={s} />
                  {s.chart && <ChatChart chart={s.chart} people={s.people} open={{ page: openPage, person: openPerson }} />}
                  {s.pages.length > 0 && (
                    <div className="hg-chat-links">
                      {s.pages.map((p) => {
                        const link = PAGE_LINK[p];
                        return (
                          link && (
                            <button key={p} type="button" className="hg-b hg-lk" onClick={() => openPage(link.page)}>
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
              <div className="hg-chat-wait">
                <Loading small /> Đang xem số liệu…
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
                void send(text);
              }}
            >
              <Input ref={box} size="large" value={text} onChange={(e) => setText(e.target.value)} maxLength={500} placeholder="Viết câu hỏi" aria-label="Câu hỏi" />
              <Button type="primary" size="large" htmlType="submit" disabled={busy || !text.trim()}>
                Gửi
              </Button>
            </form>
            <p className="hg-lb">AI có thể nhầm. Số trên các trang là số chính.</p>
          </div>
        </div>
      </OpenStaffCtx.Provider>
    </Drawer>
  );
}

/** Lines that start with "- " become one list. */
function Lines({ said }: { said: Extract<Said, { role: 'assistant' }> }) {
  const lines = linesOf(said.text, said.people);
  const show = (parts: Part[]) => parts.map((p, i) => (typeof p === 'string' ? p : <StaffLink key={i} id={p.id}>{p.name}</StaffLink>));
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
