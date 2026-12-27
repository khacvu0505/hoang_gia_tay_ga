// The microphone of Trợ lý AI. Records until a pause, has the piece written down by the API, and goes on listening. Nothing is kept.
import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../api';
import { isHeadset, listener, opening, SEND_AFTER } from './voice';

const TYPE = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4'];
const SOUND = { audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } };
const KEEP = 5 * 60_000; // a headset that is held ready but not used is let go after so long
const EVERY = 100; // ms between two looks at how loud it is
/** Not there on a page without https, or in an old browser: no button then. */
export const canListen = () => Boolean(navigator.mediaDevices?.getUserMedia) && typeof MediaRecorder !== 'undefined' && typeof AudioContext !== 'undefined';

const why = (e: unknown) => {
  const name = (e as Error)?.name;
  if (name === 'NotAllowedError') return 'Trình duyệt chưa cho phép dùng micro. Hãy cho phép trong phần cài đặt của trang này rồi bấm lại.';
  if (name === 'NotFoundError') return 'Máy này không có micro. Anh/chị gõ câu hỏi giúp em.';
  return 'Chưa bật được micro. Anh/chị thử lại, hoặc gõ câu hỏi.';
};

/** `finish` answers whether all that was said is in the box and still has to be sent. */
type Session = { finish: () => Promise<boolean>; cancel: () => void; hold: () => void };
type Open = { stream: MediaStream; opened: number };
const letGo = (o?: Open | null) => o?.stream.getTracks().forEach((t) => t.stop());
const works = (s: MediaStream) => s.getAudioTracks()[0]?.readyState === 'live';
/** A Bluetooth headset is what will be listened to, and the browser does not have to ask any more. */
async function headsetAllowed(): Promise<boolean> {
  const { state } = await navigator.permissions.query({ name: 'microphone' as PermissionName });
  if (state !== 'granted') return false;
  const all = (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === 'audioinput');
  return isHeadset((all.find((d) => d.deviceId === 'default') ?? all[0])?.label ?? '');
}
type Told = {
  /** Answers whether they all fit in the box; if not, they are not sent by themselves. */
  onWords: (words: string) => boolean;
  /** The person has finished: words are in the box and nothing more was said, or the microphone was cut off after them. */
  onSend: () => void;
  /** A piece without words in it, and no words before it that are on their way. */
  onUnclear: () => void;
  /** It went off by itself, with nothing sent. `held`: because the box was touched. */
  onOff: (held: boolean) => void;
  onError: (message: string) => void;
};

export function useMic(told: Told) {
  const [on, setOn] = useState(false);
  const [ready, setReady] = useState(false); // sound comes in: only now may the person be told to speak, or the first words are lost
  const [voice, setVoice] = useState(false); // somebody speaks right now
  const [sendIn, setSendIn] = useState(0); // seconds until the question goes by itself; 0 = not going
  const [writing, setWriting] = useState(0); // pieces that are being written down
  const now = useRef<Session | null>(null); // the newest one; stays after it went off, for the pieces still being written down
  const busy = useRef(false); // the microphone is on, or the browser is asking for it
  const wanted = useRef(false); // the chat is open: hold a headset ready
  const spare = useRef<Promise<Open | null> | null>(null); // open, but nothing is recorded from it
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const tell = useRef(told);
  tell.current = told;

  const release = useCallback(() => {
    clearTimeout(timer.current);
    void spare.current?.then(letGo);
    spare.current = null;
  }, []);
  const keep = useCallback(
    (open: Promise<Open | null>) => {
      spare.current = open;
      clearTimeout(timer.current);
      timer.current = setTimeout(release, KEEP);
    },
    [release],
  );
  /** AirPods need about 2 seconds to go into call mode. With the chat open that is done before the tap, so the person can speak at once. */
  const prepare = useCallback(() => {
    if (!wanted.current || busy.current || spare.current || !canListen() || document.visibilityState === 'hidden') return;
    keep(
      (async () => {
        if (!(await headsetAllowed())) return null;
        const stream = await navigator.mediaDevices.getUserMedia(SOUND);
        return { stream, opened: Date.now() };
      })().catch(() => null), // then the tap opens it, and says what is wrong
    );
  }, [keep]);
  /** `want`: the chat is open. */
  const keepReady = useCallback(
    (want: boolean) => {
      wanted.current = want;
      if (want) prepare();
      else release();
    },
    [prepare, release],
  );
  useEffect(() => {
    const seen = () => (document.visibilityState === 'hidden' ? release() : prepare());
    document.addEventListener('visibilitychange', seen);
    return () => {
      document.removeEventListener('visibilitychange', seen);
      wanted.current = false;
      release();
    };
  }, [prepare, release]);

  const start = useCallback(async () => {
    if (busy.current) return;
    now.current?.cancel();
    busy.current = true;
    let live = true; // false: whatever still comes in is dropped
    let mine: Open | undefined;
    let shut = false;
    let clock: ReturnType<typeof setInterval> | undefined;
    const sound = new AudioContext(); // before the first wait: iPhone only allows it right after a tap
    let toSend = false; // the words in the box may go
    let heldAt = 0;
    const gone = () => off(true);
    const hidden = () => document.visibilityState === 'hidden' && off(true); // another tab, or the phone is locked
    const quiet = () => {
      if (shut) return; // by now the microphone can belong to the next question
      shut = true;
      clearInterval(clock);
      document.removeEventListener('visibilitychange', hidden);
      const track = mine?.stream.getAudioTracks()[0];
      track?.removeEventListener('ended', gone);
      if (mine && track && wanted.current && works(mine.stream) && isHeadset(track.label) && document.visibilityState !== 'hidden') keep(Promise.resolve(mine));
      else letGo(mine);
      if (sound.state !== 'closed') void sound.close();
      setOn(false);
      setReady(false);
      setVoice(false);
      setSendIn(0);
      busy.current = false;
    };
    const session: Session = {
      finish: async () => (session.cancel(), true), // until the microphone is there: nothing was said yet
      cancel: () => {
        if (!live) return;
        live = false;
        setWriting(0);
        quiet();
      },
      hold: () => {},
    };
    /** By itself. What was said still goes, unless the person was in the middle of it (`whole` = false) or touched the box. */
    const off = (whole: boolean) => void session.finish().then((left) => left && (whole && toSend ? tell.current.onSend() : tell.current.onOff(heldAt > 0)));
    now.current = session;
    document.addEventListener('visibilitychange', hidden);
    setOn(true);
    const fail = (message: string) => {
      if (!live) return;
      session.cancel();
      tell.current.onError(message);
    };

    try {
      const before = spare.current;
      spare.current = null;
      clearTimeout(timer.current);
      const kept = before && (await before);
      const got = kept && works(kept.stream) ? kept : { stream: await navigator.mediaDevices.getUserMedia(SOUND), opened: Date.now() };
      if (!live) return letGo(got); // closed while the browser was asking
      mine = got;
      const { stream: from, opened } = got;
      from.getAudioTracks()[0]?.addEventListener('ended', gone); // pulled out, or no longer allowed
      const type = TYPE.find((t) => MediaRecorder.isTypeSupported(t));
      const record = () => {
        const r = new MediaRecorder(from, { ...(type && { mimeType: type }), audioBitsPerSecond: 64_000 });
        const parts: Blob[] = [];
        const done = new Promise<Blob>((ok) => (r.onstop = () => ok(new Blob(parts, { type: r.mimeType || type }))));
        r.ondataavailable = (e) => parts.push(e.data);
        r.start();
        return () => {
          if (r.state !== 'inactive') r.stop();
          return done;
        };
      };
      let stop = record(); // at once: people speak as soon as they have tapped
      await sound.resume();
      if (!live) return;
      const look = sound.createAnalyser();
      look.fftSize = 2048;
      sound.createMediaStreamSource(from).connect(look);
      const wave = new Float32Array(look.fftSize);
      const loud = () => {
        look.getFloatTimeDomainData(wave);
        return Math.sqrt(wave.reduce((t, x) => t + x * x, 0) / wave.length);
      };

      const ear = listener(Date.now());
      let inOrder: Promise<void> = Promise.resolve(); // a short piece can be written down before the long one ahead of it
      let left = 0; // pieces not written down yet
      session.hold = () => {
        toSend = false;
        heldAt = Date.now();
        setSendIn(0);
      };
      const write = (clip: Promise<Blob>) => {
        const cutAt = Date.now();
        left++;
        setWriting((n) => n + 1);
        const text = clip.then((file) => {
          const form = new FormData();
          form.append('file', file, 'cau-hoi');
          return api<{ text: string }>('/assistant/listen', { method: 'POST', body: form, signal: AbortSignal.timeout(35_000) }); // the server gives up after 30
        });
        text.catch(() => {}); // told below, in its turn
        inOrder = inOrder.then(async () => {
          try {
            const words = (await text).text.trim();
            if (!live) return;
            setWriting((n) => n - 1);
            left--;
            ear.wait(Date.now());
            if (words) {
              toSend = tell.current.onWords(words) && cutAt > heldAt;
              if (toSend) heldAt = 0;
            } else if (!toSend) tell.current.onUnclear(); // else: a noise after the question, which still goes
          } catch (e) {
            fail((e as Error).message);
          }
        });
      };

      session.finish = () => {
        const all = () => inOrder.then(() => live);
        session.finish = all;
        if (ear.hasVoice()) write(stop());
        quiet();
        return all();
      };
      const isOpen = opening(from.getAudioTracks()[0]?.label ?? '');
      let invited = false;
      clock = setInterval(() => {
        if (left) ear.wait(Date.now()); // the person is waiting for us
        const level = loud();
        if (!invited && isOpen(level, Date.now() - opened)) {
          invited = true;
          ear.wait(Date.now());
          setReady(true);
        }
        const s = ear.step(level, Date.now());
        setVoice(s === 'voice');
        if (s === 'end') return off(ear.still(Date.now()) > 0);
        if (s === 'cut') {
          write(stop());
          stop = record();
        }
        const still = ear.still(Date.now());
        const going = toSend && !left && still > 0;
        setSendIn(going ? Math.max(1, Math.ceil((SEND_AFTER - still) / 1000)) : 0);
        if (going && still >= SEND_AFTER) {
          toSend = false;
          tell.current.onSend();
        }
      }, EVERY);
    } catch (e) {
      fail(why(e));
    }
  }, [keep]);

  /** Off, but what was already said is still written down. */
  const finish = useCallback(() => now.current?.finish() ?? Promise.resolve(true), []);
  /** Off, and nothing more comes. */
  const cancel = useCallback(() => now.current?.cancel(), []);
  /** The words in the box are being looked at or changed: they do not go by themselves, until more is said. */
  const hold = useCallback(() => now.current?.hold(), []);
  useEffect(() => cancel, [cancel]);
  return { on, ready, voice, sendIn, hold, keepReady, writing: writing > 0, start, finish, cancel };
}
