import { useState } from 'react';
import { dayKey } from '../../lib/frequency.ts';
import type { Profile } from '../../lib/profile.ts';
import {
  sanitizeText,
  isValidPersonName,
  isValidBirthDate,
  NAME_MAX_LENGTH,
  MIN_BIRTH_DATE,
  MAX_AGE_YEARS,
} from '../../lib/validation.ts';
import { legacyUserName } from '../../hooks/useProfile.ts';
import { useToday } from '../../hooks/useToday.ts';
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

  const today = useToday();
  const todayKey = dayKey(today);
  // Règles centralisées dans lib/validation : lettres seulement pour les noms,
  // date bornée 1900→aujourd'hui. `min`/`max` sur l'input ne suffisent pas
  // (saisie clavier possible) : tout est revalidé ici.
  const firstNameValid = isValidPersonName(firstName);
  const lastNameValid = isValidPersonName(lastName);
  const birthDateValid = isValidBirthDate(birthDate, today);
  const canSubmit = firstNameValid && lastNameValid && birthDateValid;

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!canSubmit) return;
    onDone({
      firstName: sanitizeText(firstName, NAME_MAX_LENGTH),
      lastName: sanitizeText(lastName, NAME_MAX_LENGTH),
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
            maxLength={NAME_MAX_LENGTH}
            onChange={(e) => setFirstName(e.target.value)}
            placeholder="ex. Alex"
            className="w-full rounded-xl border border-line bg-surface px-3.5 py-3 text-[15px] text-ink outline-none placeholder:text-faint focus:border-accent"
          />
          {firstName.trim() !== '' && !firstNameValid && (
            <FieldError>Lettres uniquement (tirets et apostrophes acceptés).</FieldError>
          )}
        </Field>

        <Field label="Nom" required>
          <input
            value={lastName}
            maxLength={NAME_MAX_LENGTH}
            onChange={(e) => setLastName(e.target.value)}
            placeholder="ex. Durand"
            className="w-full rounded-xl border border-line bg-surface px-3.5 py-3 text-[15px] text-ink outline-none placeholder:text-faint focus:border-accent"
          />
          {lastName.trim() !== '' && !lastNameValid && (
            <FieldError>Lettres uniquement (tirets et apostrophes acceptés).</FieldError>
          )}
        </Field>

        <Field label="Date de naissance" hint="Facultative">
          <input
            type="date"
            value={birthDate}
            min={MIN_BIRTH_DATE}
            max={todayKey}
            onChange={(e) => setBirthDate(e.target.value)}
            className="w-full rounded-xl border border-line bg-surface px-3.5 py-3 text-[15px] text-ink outline-none [color-scheme:dark] focus:border-accent"
          />
          {!birthDateValid && (
            <FieldError>Entre le 01/01/1900 et aujourd’hui, {MAX_AGE_YEARS} ans maximum.</FieldError>
          )}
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

function FieldError({ children }: { children: React.ReactNode }) {
  return <p className="mt-1.5 text-[12px] text-[#E0709A]">{children}</p>;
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
