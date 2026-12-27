import { describe, expect, it } from 'vitest';
import { frameOpened, waited } from './clock';

describe('waited: one wait for the person, however many frames it has', () => {
  it('goes on from login to the code of the page to its numbers, and starts again for the next page', () => {
    expect(waited(1000)).toBe(0);
    const login = frameOpened();
    expect(waited(1250)).toBe(250); // the next frame is made before the last one goes away
    login(1251);
    const page = frameOpened();
    page(1900);
    expect(waited(1950)).toBe(950); // a moment between two frames
    expect(waited(5000)).toBe(0); // another page, much later
  });
});
