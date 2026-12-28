import { useState } from 'react';
import { useFormCheck } from '../../hooks/useFormCheck.ts';
import { confirmSaved } from '../../hooks/useNotice.ts';
import { useToday } from '../../hooks/useToday.ts';
import { useUnsavedGuard } from '../../hooks/useUnsavedGuard.ts';
import { dayKey } from '../../lib/frequency.ts';
import { computeAge, type Profile } from '../../lib/profile.ts';
import {
  MAX_AGE_YEARS,
  MIN_BIRTH_DATE,
  NAME_MAX_LENGTH,
  isValidBirthDate,
  isValidPersonName,
  sanitizeText,
} from '../../lib/validation.ts';
import { BackHeader, Field, inputClass, pageWidth, primaryButton } from '../ui/kit.tsx';

const LETTERS = 'Écris seulement des lettres. Les tirets et les apostrophes sont acceptés.';

export function ProfileScreen({
  profile,
  parent = 'Aujourd’hui',
  onSave,
  onBack,
}: {
  profile: Profile;
  parent?: string;
  onSave: (profile: Profile) => void;
  onBack: () => void;
}) {
  const today = useToday();
  const [firstName, setFirstName] = useState(profile.firstName);
  const [lastName, setLastName] = useState(profile.lastName);
  const [birthDate, setBirthDate] = useState(profile.birthDate ?? '');
  useUnsavedGuard(firstName !== profile.firstName || lastName !== profile.lastName || birthDate !== (profile.birthDate ?? ''));
  const form = useFormCheck({
    'profil-prenom': firstName.trim() === '' ? 'Écris ton prénom.' : !isValidPersonName(firstName) && LETTERS,
    'profil-nom': lastName.trim() !== '' && !isValidPersonName(lastName) && LETTERS,
    'profil-naissance':
      !isValidBirthDate(birthDate, today) && `Choisis une date entre le 1er janvier 1900 et aujourd’hui (${MAX_AGE_YEARS} ans au plus).`,
  });
  const age = computeAge(birthDate || undefined, today);

  function save() {
    const next = {
      firstName: sanitizeText(firstName, NAME_MAX_LENGTH),
      lastName: sanitizeText(lastName, NAME_MAX_LENGTH),
      ...(birthDate ? { birthDate } : {}),
    };
    setFirstName(next.firstName);
    setLastName(next.lastName);
    onSave(next);
    confirmSaved('Profil enregistré.');
  }

  return (
    <div>
      <BackHeader title="Mon profil" parent={parent} onBack={onBack} />
      <div className={`${pageWidth} pb-8 pt-5 md:pt-6`}>
        <form
          noValidate
          className="flex max-w-[560px] flex-col gap-5 rounded-card bg-surface p-4 sm:p-5"
          onSubmit={(e) => {
            e.preventDefault();
            void form.submit(save);
          }}
        >
          <Field label="Prénom" hint="Il sert à te saluer sur Aujourd’hui" htmlFor="profil-prenom" error={form.error('profil-prenom')}>
            <input {...form.field('profil-prenom')} value={firstName} maxLength={NAME_MAX_LENGTH} onChange={(e) => setFirstName(e.target.value)} autoComplete="given-name" className={inputClass} />
          </Field>
          <Field label="Nom" optional htmlFor="profil-nom" error={form.error('profil-nom')}>
            <input {...form.field('profil-nom')} value={lastName} maxLength={NAME_MAX_LENGTH} onChange={(e) => setLastName(e.target.value)} autoComplete="family-name" className={inputClass} />
          </Field>
          <Field label="Date de naissance" optional htmlFor="profil-naissance" error={form.error('profil-naissance')}>
            <input {...form.field('profil-naissance')} type="date" value={birthDate} min={MIN_BIRTH_DATE} max={dayKey(today)} onChange={(e) => setBirthDate(e.target.value)} className={inputClass} />
            {age !== null && isValidBirthDate(birthDate, today) && <p className="mt-2 text-sm text-muted">Tu as {age} ans.</p>}
          </Field>
          <button type="submit" className={`${primaryButton} self-start`}>Enregistrer</button>
        </form>
      </div>
    </div>
  );
}
