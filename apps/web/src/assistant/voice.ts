// Trợ lý AI by voice: when a pause is a pause, and when the question is finished. No browser parts here; those are in useMic.ts.

/** What is in the box, with the new words after it. */
export const addWords = (box: string, words: string, max: number) => [box.trim(), words].filter(Boolean).join(' ').slice(0, max);

export const PAUSE = 1_500; // quiet for so long = one piece is done (a guess)
export const SEND_AFTER = 2_000; // the words are on the screen and nobody says more: the question goes (a guess; time to read it and stop it)
export const IDLE = 10_000; // nobody speaks: the microphone goes off
export const LONGEST = 60_000;
const SHORTEST = 200; // a knock is shorter than a word
const ROOM = 3_000; // the quietest moment of so long is the room itself (a fan, the street): there are gaps between words
const NO_SOUND = 1_500; // a microphone that gives nothing at all for so long is not going to: do not keep the person waiting
const HEADSET = 2_000; // a guess: AirPods go from music to call mode first, and words spoken meanwhile are lost (user, 27/12), though there is a faint signal
export const isHeadset = (label: string) => /bluetooth|airpods|buds|headset|hands-?free/i.test(label);
/** Tells when the person may be invited to speak. `label`: the name of the microphone. */
export function opening(label: string): (loud: number, passed: number) => boolean {
  const least = isHeadset(label) ? HEADSET : 0;
  return (loud, passed) => passed >= least && (loud > 0 || passed >= NO_SOUND);
}
export type Sound = 'quiet' | 'voice' | 'cut' | 'end';
/** Told how loud it is (0–1) several times a second. 'cut': a piece with a voice in it is done; 'end': turn the microphone off. */
export function listener(start: number) {
  let recent: { at: number; loud: number }[] = [];
  let last = start, lastVoice = start, awake = start, voiced = 0;
  return {
    hasVoice: () => voiced >= SHORTEST,
    /** The words are on the screen only now: the person gets the whole time again to read them. */
    wait: (now: number) => void (awake = now),
    /** Nobody spoke for so long; 0 while a piece is not finished. */
    still: (now: number) => (voiced > 0 ? 0 : now - Math.max(lastVoice, awake)),
    step(loud: number, now: number): Sound {
      const passed = now - last;
      last = now;
      recent = [...recent.filter((r) => now - r.at < ROOM), { at: now, loud }];
      const voice = loud > Math.max(0.012, Math.min(...recent.map((r) => r.loud)) * 2.5);
      if (now - start >= LONGEST) return 'end';
      if (voice) {
        voiced += passed;
        lastVoice = now;
        return 'voice';
      }
      const quiet = now - lastVoice;
      if (quiet >= PAUSE && voiced > 0) {
        const word = voiced >= SHORTEST;
        voiced = 0;
        if (word) return 'cut';
      }
      return now - Math.max(lastVoice, awake) >= IDLE ? 'end' : 'quiet';
    },
  };
}
