import { describe, expect, it } from 'vitest';
import { decideTransition } from '../../src/modules/incidents/incident.logic.js';

const state = (status, consecutiveFailures = 0) => ({ status, consecutiveFailures });

describe('decideTransition', () => {
  it('first successful check marks a new monitor up', () => {
    expect(decideTransition(state('unknown'), true, 2)).toEqual({
      status: 'up',
      consecutiveFailures: 0,
      incident: null,
    });
  });

  it('a failure below the threshold degrades without opening an incident', () => {
    expect(decideTransition(state('up'), false, 3)).toEqual({
      status: 'degraded',
      consecutiveFailures: 1,
      incident: null,
    });
  });

  it('reaching the threshold marks the monitor down and opens an incident', () => {
    expect(decideTransition(state('degraded', 2), false, 3)).toEqual({
      status: 'down',
      consecutiveFailures: 3,
      incident: 'open',
    });
  });

  it('threshold 1 opens an incident on the very first failure', () => {
    expect(decideTransition(state('up'), false, 1).incident).toBe('open');
    expect(decideTransition(state('unknown'), false, 1).incident).toBe('open');
  });

  it('further failures while down update the open incident instead of opening another', () => {
    expect(decideTransition(state('down', 5), false, 2)).toEqual({
      status: 'down',
      consecutiveFailures: 6,
      incident: 'update',
    });
  });

  it('recovery from down resolves the incident', () => {
    expect(decideTransition(state('down', 4), true, 2)).toEqual({
      status: 'up',
      consecutiveFailures: 0,
      incident: 'resolve',
    });
  });

  it('recovery from degraded just resets, there was no incident', () => {
    expect(decideTransition(state('degraded', 1), true, 2)).toEqual({
      status: 'up',
      consecutiveFailures: 0,
      incident: null,
    });
  });

  it('walks a full outage: up → degraded → down → down → up', () => {
    const threshold = 2;
    const outcomes = [false, false, false, true];
    let current = state('up');
    const actions = outcomes.map((ok) => {
      const next = decideTransition(current, ok, threshold);
      current = next;
      return `${next.status}:${next.incident}`;
    });
    expect(actions).toEqual(['degraded:null', 'down:open', 'down:update', 'up:resolve']);
  });
});
