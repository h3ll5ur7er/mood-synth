import { beforeEach, describe, expect, it } from 'vitest';
import { LEAD_IN, type Passage } from '../../src/audio/render';
import { Tape } from '../../src/audio/tape';
import { compose } from '../../src/core/compose';
import { createSession } from '../../src/core/session';

/** Just enough of the Web Audio API to see what the tape asks for. */
class FakeSource {
  buffer: unknown = null;
  onended: (() => void) | null = null;
  started: [when: number, offset: number] | null = null;
  stopped: number | null = null;
  connect = <T>(node: T): T => node;
  start(when: number, offset = 0): void {
    this.started = [when, offset];
  }
  stop(when = 0): void {
    this.stopped = when;
  }
}

let sources: FakeSource[];
let tape: Tape;

const param = { value: 1, setValueAtTime() {}, linearRampToValueAtTime() {}, cancelScheduledValues() {} };
const context = {
  currentTime: 100,
  createBufferSource() {
    const source = new FakeSource();
    sources.push(source);
    return source;
  },
  createGain: () => ({ gain: { ...param }, connect: <T>(node: T): T => node, disconnect() {} }),
} as unknown as BaseAudioContext;

/** Trance at 120 BPM: a bar takes two seconds, a step an eighth of a second. */
function passage(from: number, to: number): Passage {
  const session = createSession({ seed: 'TAPE01', genre: 'trance', overrides: { tempo: 120 } });
  return { session, song: compose(session.seed, session.genre, session.overrides), from, to };
}
const buffer = (seconds: number): AudioBuffer => ({ duration: seconds + 4 }) as AudioBuffer;

beforeEach(() => {
  sources = [];
  tape = new Tape(context, {} as AudioNode);
  tape.add(passage(4, 8), buffer(8), 100);
  tape.add(passage(8, 12), buffer(8), 108);
});

describe('the tape', () => {
  it('knows its place in the song at any time', () => {
    expect(tape.start).toBe(100);
    expect(tape.end).toBe(116);
    expect(tape.locate(100)).toMatchObject({ bar: 4, step: 0, time: 100 });
    expect(tape.locate(103.3)).toMatchObject({ bar: 5, step: 11, time: 103.375 });
    expect(tape.locate(103.3, 4)).toMatchObject({ bar: 5, step: 12, time: 103.5 });
    expect(tape.locate(107.99, 4)).toMatchObject({ bar: 8, step: 0, time: 108 });
    expect(tape.locate(116)).toBeNull();
  });

  it('stays silent until it is asked to roll', () => {
    expect(sources).toHaveLength(0);
    expect(tape.takeStarted(200)).toEqual([]);
  });

  it('joins in the middle of a recording, exactly in time', () => {
    tape.roll(103.5, 0.35);
    expect(sources[0]?.started?.[0]).toBe(103.5);
    expect(sources[0]?.started?.[1]).toBeCloseTo(3.5 + LEAD_IN);
    expect(sources[1]?.started?.[0]).toBeCloseTo(108 - LEAD_IN);
    tape.add(passage(12, 16), buffer(8), 116);
    expect(sources[2]?.started?.[0]).toBeCloseTo(116 - LEAD_IN);
  });

  it('reports every passage once, when it is heard', () => {
    tape.roll(103.5, 0.35);
    expect(tape.takeStarted(104).map((p) => p.from)).toEqual([4]);
    expect(tape.takeStarted(109).map((p) => p.from)).toEqual([8]);
    expect(tape.takeStarted(110)).toEqual([]);
  });

  it('lets the last reel ring while it waits for new ones', () => {
    tape.roll(103.5, 0.35);
    tape.rest();
    expect(sources.every((source) => source.stopped === null)).toBe(true);
    tape.add(passage(12, 16), buffer(8), 116);
    expect(sources).toHaveLength(2);
    expect(tape.start).toBe(116);
    tape.release(117, 0.1);
    expect(sources.every((source) => source.stopped !== null)).toBe(true);
  });

  it('forgets what was never played', () => {
    tape.prune(113);
    expect(tape.start).toBe(108);
  });
});
