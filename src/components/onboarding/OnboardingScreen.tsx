import { useState } from 'react';
import type { Profile } from '../../lib/profile.ts';
import { sanitizeText, isValidPersonName, NAME_MAX_LENGTH } from '../../lib/validation.ts';
import { legacyUserName } from '../../hooks/useProfile.ts';
import { useFormCheck } from '../../hooks/useFormCheck.ts';
import { Field, HabitTile, inputClass, primaryButton } from '../ui/kit.tsx';
import { Logo } from '../ui/Logo.tsx';

interface OnboardingScreenProps {
  onDone: (profile: Profile) => void;
}

/** Démonstration du principe : trois lignes qui se colorient. */
const DEMO = [
  { name: 'Boire de l’eau', icon: 'droplet', color: '#5DB9F5', pct: 100 },
  { name: 'Méditation', icon: 'sun', color: '#8396FF', pct: 60 },
  { name: 'Lecture', icon: 'book', color: '#F6C445', pct: 0 },
] as const;

/**
 * Premier lancement. Montre l'idée avant de demander quoi que ce soit, et ne
 * demande que le prénom : nom et date de naissance se complètent dans les
 * réglages, ils ne servent à rien pour commencer.
 */
export function OnboardingScreen({ onDone }: OnboardingScreenProps) {
  const [firstName, setFirstName] = useState(legacyUserName);
  const form = useFormCheck({
    'accueil-prenom':
      firstName.trim() === ''
        ? 'Écris ton prénom pour commencer.'
        : !isValidPersonName(firstName) && 'Lettres uniquement (tirets et apostrophes acceptés).',
  });

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    void form.submit(() => onDone({ firstName: sanitizeText(firstName, NAME_MAX_LENGTH), lastName: '' }));
  }

  return (
    <div className="mx-auto flex min-h-full w-full max-w-[440px] flex-col justify-center px-6 py-8 lg:grid lg:max-w-[1200px] lg:grid-cols-2 lg:items-center lg:gap-20 lg:px-12">
      <div aria-hidden="true" className="flex flex-col gap-2 lg:order-last lg:gap-3">
        {DEMO.map((h, i) => (
          <div
            key={h.name}
            className="relative isolate flex h-16 items-center gap-3 overflow-hidden rounded-card bg-surface px-3 lg:h-24 lg:px-6"
          >
            <span
              className="absolute inset-y-0 left-0 -z-10 origin-left"
              style={{
                width: `${h.pct}%`,
                background:
                  h.pct === 100
                    ? h.color
                    : `color-mix(in srgb, ${h.color} 32%, var(--color-surface))`,
                animation: `paint .7s cubic-bezier(.2,.8,.3,1) ${0.25 + i * 0.35}s both`,
              }}
            />
            <HabitTile habit={h} size={40} />
            <span className={`text-base font-bold ${h.pct === 100 ? 'text-on-color' : 'text-ink'}`}>
              {h.name}
            </span>
          </div>
        ))}
      </div>

      <div>
      <Logo className="mt-8 w-[132px] lg:mt-0 lg:w-[168px]" />
      <h1 className="mt-8 text-4xl lg:mt-0 lg:text-6xl font-extrabold leading-[1.05] tracking-tight text-ink">
        Colorie tes journées, une habitude à la fois
      </h1>
      <p className="mt-3 text-base leading-relaxed text-muted lg:mt-5 lg:max-w-[46ch] lg:text-lg">
        Un geste par habitude, et ta semaine se remplit sous tes yeux. Sans compte, sans publicité,
        et tout reste sur cet appareil.
      </p>

      <form noValidate onSubmit={handleSubmit} className="mt-7 lg:max-w-[400px]">
        <Field label="Ton prénom" htmlFor="accueil-prenom" error={form.error('accueil-prenom')}>
          <input
            {...form.field('accueil-prenom')}
            value={firstName}
            maxLength={NAME_MAX_LENGTH}
            onChange={(e) => setFirstName(e.target.value)}
            placeholder="ex. Alex"
            autoComplete="given-name"
            className={inputClass}
          />
        </Field>
        <button type="submit" className={`${primaryButton} mt-3 w-full`}>
          C'est parti
        </button>
      </form>
      </div>
    </div>
  );
}
