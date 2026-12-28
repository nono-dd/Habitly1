import { useState } from 'react';
import type { HabitDraft } from '../../hooks/useHabits.ts';
import type { Profile } from '../../lib/profile.ts';
import { sanitizeText, isValidPersonName, NAME_MAX_LENGTH } from '../../lib/validation.ts';
import { legacyUserName } from '../../hooks/useProfile.ts';
import { useBackLayer } from '../../hooks/useBackButton.ts';
import { useFormCheck } from '../../hooks/useFormCheck.ts';
import { HabitForm } from '../habits/HabitForm.tsx';
import { Field, inputClass, linkButton, pageWidth, primaryButton } from '../ui/kit.tsx';
import { Logo } from '../ui/Logo.tsx';

interface OnboardingScreenProps {
  /** `habit` : la première habitude, si on en a créé une. */
  onDone: (profile: Profile, habit?: HabitDraft) => void | Promise<void>;
}

/** Premier lancement, en deux temps : un prénom, une première habitude. Les deux se passent. */
export function OnboardingScreen({ onDone }: OnboardingScreenProps) {
  const [firstName, setFirstName] = useState(legacyUserName);
  const [step, setStep] = useState<1 | 2>(1);
  /** Prénom gardé à l'étape 1, vide si on l'a passée. */
  const [kept, setKept] = useState('');
  useBackLayer(() => setStep(1), step === 2);
  const form = useFormCheck({
    'accueil-prenom':
      firstName.trim() === ''
        ? 'Écris ton prénom, ou appuie sur « Passer ».'
        : !isValidPersonName(firstName) && 'Écris seulement des lettres. Les tirets et les apostrophes sont acceptés.',
  });

  function next(name: string) {
    setKept(name);
    setStep(2);
  }

  if (step === 2) {
    const profile = { firstName: kept, lastName: '' };
    return (
      <HabitForm
        first={{ onBack: () => setStep(1) }}
        onSubmit={(draft) => onDone(profile, draft)}
        onCancel={() => void onDone(profile)}
      />
    );
  }

  return (
    <div>
      <header className="bandeau md:bg-brand-blue md:text-brand-white">
        <div className={`${pageWidth} pb-6 pt-7`}>
          <div className="mx-auto max-w-[640px]">
            <div className="flex min-h-12 items-center justify-between gap-4">
              <Logo onBlue className="w-[86px]" />
              <span className="text-base font-semibold">1 sur 2</span>
            </div>
            <h1 className="titre mt-3 max-w-[12ch] text-[30px] leading-[1.15] max-[359px]:text-[26px]">Comment tu t’appelles ?</h1>
          </div>
        </div>
      </header>
      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void form.submit(() => next(sanitizeText(firstName, NAME_MAX_LENGTH)));
        }}
        className={`${pageWidth} pb-8 pt-6`}
      >
        <div className="mx-auto flex max-w-[640px] flex-col gap-5">
          <Field label="Ton prénom" hint="Pour te saluer. Il reste sur cet appareil." htmlFor="accueil-prenom" error={form.error('accueil-prenom')}>
            <input
              {...form.field('accueil-prenom')}
              value={firstName}
              maxLength={NAME_MAX_LENGTH}
              onChange={(e) => setFirstName(e.target.value)}
              autoComplete="given-name"
              className={inputClass}
            />
          </Field>
          <button type="submit" className={`${primaryButton} w-full`}>Continuer</button>
          <button type="button" onClick={() => next('')} className={`${linkButton} -mt-2 self-center`}>Passer</button>
        </div>
      </form>
    </div>
  );
}
