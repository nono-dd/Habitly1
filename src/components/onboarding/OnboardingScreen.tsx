import { useState } from 'react';
import { dayKey } from '../../lib/frequency.ts';
import type { Profile } from '../../lib/profile.ts';
import { legacyUserName } from '../../hooks/useProfile.ts';
import { Icon } from '../ui/Icon.tsx';

interface OnboardingScreenProps {
  onDone: (profile: Profile) => void;
}

/**
 * Écran de bienvenue affiché au tout premier lancement (profil absent).
 * Prénom et nom sont requis, la date de naissance est facultative — le tout
 * reste modifiable ensuite dans les réglages.
 */
export function OnboardingScreen({ onDone }: OnboardingScreenProps) {
  const [firstName, setFirstName] = useState(legacyUserName);
  const [lastName, setLastName] = useState('');
  const [birthDate, setBirthDate] = useState('');

  const todayKey = dayKey(new Date());
  // Une date future n'a pas de sens : bloquée par `max` ET revalidée ici.
  const birthDateValid = birthDate === '' || birthDate <= todayKey;
  const canSubmit = firstName.trim() !== '' && lastName.trim() !== '' && birthDateValid;

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!canSubmit) return;
    onDone({
      firstName: firstName.trim(),
      lastName: lastName.trim(),
      ...(birthDate ? { birthDate } : {}),
    });
  }

  return (
    <div className="flex min-h-full flex-col justify-center px-7 py-10">
      <span className="mb-6 flex h-16 w-16 items-center justify-center self-center rounded-[22px] bg-accent/15 text-accent">
        <Icon name="flame" size={30} stroke={1.6} />
      </span>

      <h1 className="text-center font-display text-[28px] font-semibold tracking-tight text-ink">
        Bienvenue
      </h1>
      <p className="mt-2 text-center text-[14px] leading-relaxed text-muted">
        Fais connaissance avec ton tracker : dis-nous qui tu es, et on s'occupe du reste.
      </p>

      <form onSubmit={handleSubmit} className="mt-8 flex flex-col gap-4">
        <Field label="Prénom" required>
          <input
            autoFocus
            value={firstName}
            onChange={(e) => setFirstName(e.target.value)}
            placeholder="ex. Alex"
            className="w-full rounded-xl border border-line bg-surface px-3.5 py-3 text-[15px] text-ink outline-none placeholder:text-faint focus:border-accent"
          />
        </Field>

        <Field label="Nom" required>
          <input
            value={lastName}
            onChange={(e) => setLastName(e.target.value)}
            placeholder="ex. Durand"
            className="w-full rounded-xl border border-line bg-surface px-3.5 py-3 text-[15px] text-ink outline-none placeholder:text-faint focus:border-accent"
          />
        </Field>

        <Field label="Date de naissance" hint="Facultative">
          <input
            type="date"
            value={birthDate}
            max={todayKey}
            onChange={(e) => setBirthDate(e.target.value)}
            className="w-full rounded-xl border border-line bg-surface px-3.5 py-3 text-[15px] text-ink outline-none [color-scheme:dark] focus:border-accent"
          />
        </Field>

        <button
          type="submit"
          disabled={!canSubmit}
          className="mt-3 rounded-2xl bg-accent py-3.5 text-[15px] font-semibold text-frame transition-opacity disabled:opacity-40"
        >
          C'est parti
        </button>
        <p className="text-center text-[12px] leading-relaxed text-faint">
          Tout reste sur cet appareil — aucune donnée n'est envoyée nulle part.
        </p>
      </form>
    </div>
  );
}

function Field({
  label,
  required,
  hint,
  children,
}: {
  label: string;
  required?: boolean;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <label className="block">
      <span className="mb-1.5 flex items-baseline gap-2 text-[13px] font-medium text-ink">
        {label}
        {required && <span className="text-accent">*</span>}
        {hint && <span className="text-[11px] font-normal text-faint">{hint}</span>}
      </span>
      {children}
    </label>
  );
}
