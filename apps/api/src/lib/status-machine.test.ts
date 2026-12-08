import { describe, expect, it } from 'vitest';
import { assertTransition, canTransition, isTerminal } from './status-machine.js';

describe('item status machine', () => {
  it('allows the happy path', () => {
    expect(canTransition('Open', 'Claim Pending')).toBe(true);
    expect(canTransition('Claim Pending', 'Returned')).toBe(true);
  });

  it('allows withdrawing and reopening', () => {
    expect(canTransition('Open', 'Withdrawn')).toBe(true);
    expect(canTransition('Withdrawn', 'Open')).toBe(true);
  });

  it('treats Returned as terminal', () => {
    expect(isTerminal('Returned')).toBe(true);
    expect(canTransition('Returned', 'Open')).toBe(false);
    expect(canTransition('Returned', 'Claim Pending')).toBe(false);
  });

  it('refuses to skip the claim step', () => {
    expect(canTransition('Open', 'Returned')).toBe(false);
  });

  it('throws on an illegal transition', () => {
    expect(() => assertTransition('Returned', 'Open')).toThrow(/Illegal status transition/);
  });
});
