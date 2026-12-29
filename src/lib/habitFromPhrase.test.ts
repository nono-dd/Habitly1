import { expect, it } from 'vitest';
import { habitFromPhrase } from './habitFromPhrase.ts';

const TODAY = new Date(2026, 7, 12); // mercredi

it('un simple nom : tous les jours, à cocher', () => {
  const { draft } = habitFromPhrase('  Ranger le bureau ', [], TODAY);
  expect(draft).toMatchObject({ name: 'Ranger le bureau', frequency: { type: 'DAILY' }, tracking: { type: 'BOOLEAN' } });
});

it('la phrase règle l’objectif, les jours et le rappel', () => {
  const { draft } = habitFromPhrase('Lire 20 pages le lundi à 21h', [], TODAY);
  expect(draft).toMatchObject({
    name: 'Lire',
    icon: 'book',
    frequency: { type: 'SPECIFIC_DAYS', days: [1] },
    tracking: { type: 'QUANTITY', unit: 'pages', target: 20, inputMode: 'manual' },
    reminderTime: '21:00',
  });
  expect(habitFromPhrase('Méditer 10 min 3 fois par semaine', [], TODAY).draft).toMatchObject({
    frequency: { type: 'TIMES_PER_WEEK', times: 3 },
    tracking: { unit: 'min', target: 10, inputMode: 'timer' },
  });
});

it('un rythme que l’app ne suit pas est signalé', () => {
  expect(habitFromPhrase('Courir 20 km par semaine', [], TODAY).unsupported).toBeTruthy();
});
