import { describe, it, expect } from 'vitest';
import { addPause, describePause, pauseOn, removePause } from './pauses.ts';

const semaine = [{ from: '2026-06-08', until: '2026-06-15' }];

describe('pauseOn', () => {
  it('couvre du premier jour à la veille de la reprise', () => {
    const on = (key: string) => pauseOn({ pauses: semaine }, key) !== undefined;
    expect(['2026-06-07', '2026-06-08', '2026-06-14', '2026-06-15'].map(on)).toEqual([false, true, true, false]);
    expect(pauseOn({ pauses: [{ from: '2026-06-08' }] }, '2030-01-01')).toBeDefined();
    expect(pauseOn({}, '2026-06-08')).toBeUndefined();
  });
});

describe('addPause', () => {
  it('trie, et garde séparées deux pauses qui ne se touchent pas', () => {
    expect(addPause(semaine, '2026-06-01', '2026-06-02')).toEqual([
      { from: '2026-06-01', until: '2026-06-02' },
      ...semaine,
    ]);
  });

  it('réunit deux jours passés de suite', () => {
    expect(addPause(semaine, '2026-06-15', '2026-06-16')).toEqual([{ from: '2026-06-08', until: '2026-06-16' }]);
  });

  it('un jour déjà dans une pause ne la raccourcit pas', () => {
    expect(addPause(semaine, '2026-06-10', '2026-06-11')).toEqual(semaine);
    expect(addPause([{ from: '2026-06-08' }], '2026-06-10', '2026-06-11')).toEqual([{ from: '2026-06-08' }]);
  });

  it('une pause sans fin absorbe celles qui suivent', () => {
    expect(addPause(semaine, '2026-06-05')).toEqual([{ from: '2026-06-05' }]);
  });
});

describe('removePause', () => {
  it('retirer un jour au milieu coupe la pause en deux', () => {
    expect(removePause(semaine, '2026-06-10', '2026-06-11')).toEqual([
      { from: '2026-06-08', until: '2026-06-10' },
      { from: '2026-06-11', until: '2026-06-15' },
    ]);
    expect(removePause([{ from: '2026-06-08' }], '2026-06-10', '2026-06-11')).toEqual([
      { from: '2026-06-08', until: '2026-06-10' },
      { from: '2026-06-11' },
    ]);
  });

  it('retirer le jour passé ne laisse rien', () => {
    expect(removePause([{ from: '2026-06-10', until: '2026-06-11' }], '2026-06-10', '2026-06-11')).toEqual([]);
  });

  it('reprendre garde le début de la pause et ignore les pauses terminées', () => {
    expect(removePause([...semaine, { from: '2026-06-20' }], '2026-06-24')).toEqual([
      ...semaine,
      { from: '2026-06-20', until: '2026-06-24' },
    ]);
    expect(removePause([{ from: '2026-06-24' }], '2026-06-24')).toEqual([]);
  });
});

describe('describePause', () => {
  const dire = (until?: string, key = '2026-06-10') =>
    describePause(until ? { from: '2026-06-08', until } : { from: '2026-06-08' }, key, '2026-06-10');
  it('annonce la reprise', () => {
    expect(dire()).toBe('En pause');
    expect(dire('2026-06-11')).toBe('En pause aujourd’hui');
    expect(dire('2026-06-15')).toBe('En pause, reprise le 15 juin');
    expect(dire('2026-06-15', '2026-06-09')).toBe('En pause ce jour-là');
  });
});
