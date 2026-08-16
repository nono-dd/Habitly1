import { useEffect, useRef, useState } from 'react';
import { format } from 'date-fns';
import { fr } from 'date-fns/locale';
import { exportBackup, importBackup, getLastBackupAt } from '../../hooks/useBackup.ts';
import { useProfile } from '../../hooks/useProfile.ts';
import { computeAge, type Profile } from '../../lib/profile.ts';
import {
  sanitizeText,
  isValidPersonName,
  isValidBirthDate,
  NAME_MAX_LENGTH,
  MIN_BIRTH_DATE,
  MAX_AGE_YEARS,
} from '../../lib/validation.ts';
import { dayKey } from '../../lib/frequency.ts';
import { tint } from '../../lib/color.ts';
import { FIELD_COLOR } from '../../constants/habitOptions.ts';
import { useStoragePersisted } from '../../hooks/useStorageHealth.ts';
import { useAsyncAction } from '../../hooks/useAsyncAction.ts';
import { useToday } from '../../hooks/useToday.ts';
import { Icon, type IconName } from '../ui/Icon.tsx';
import { Spinner } from '../ui/Spinner.tsx';
import { ConfirmDialog } from '../ui/ConfirmDialog.tsx';

interface SettingsScreenProps {
  onBack: () => void;
  /** Appelé après un import réussi : les ids existants ne sont plus fiables
   *  (toutes les données ont été remplacées), à l'appelant de revenir à un état sûr.
   *  Porte aussi le profil trouvé dans le fichier (`null` si absent — sauvegarde
   *  plus ancienne, ou profil trop malformé) : à l'appelant de le persister via
   *  SON PROPRE `useProfile()`, cet écran étant démonté dans la foulée. */
  onImported: (profile: Profile | null) => void;
  onOpenPrivate: () => void;
}

type ImportState =
  | { status: 'idle' }
  | { status: 'busy' }
  | { status: 'done'; summary: string }
  | { status: 'error'; message: string };

/** Ecran Réglages : export/import JSON. Pas de backend (cf. CLAUDE.md) → c'est la
 *  seule protection contre une perte de données (changement de navigateur, etc.). */
export function SettingsScreen({ onBack, onImported, onOpenPrivate }: SettingsScreenProps) {
  const fileInput = useRef<HTMLInputElement>(null);
  const [importState, setImportState] = useState<ImportState>({ status: 'idle' });
  /** Fichier choisi, en attente de confirmation (l'import écrase tout). */
  const [pendingImport, setPendingImport] = useState<File | null>(null);
  const [profile, saveProfile] = useProfile();
  // Brouillon local : on ne persiste que des valeurs valides (prénom/nom non
  // vides), sinon vider un champ relancerait l'onboarding au prochain démarrage.
  const [firstName, setFirstName] = useState(profile?.firstName ?? '');
  const [lastName, setLastName] = useState(profile?.lastName ?? '');
  const [birthDate, setBirthDate] = useState(profile?.birthDate ?? '');
  const [lastBackupAt, setLastBackupAt] = useState<string | null>(getLastBackupAt);
  const storagePersisted = useStoragePersisted();
  const exportAction = useAsyncAction();
  /** Confirmation fugace du profil. Pas de spinner ici : l'enregistrement est
   *  synchrone (localStorage) — un indicateur d'attente serait un mensonge. */
  const [profileSaved, setProfileSaved] = useState(false);
  const savedTimer = useRef<number | null>(null);
  useEffect(() => () => window.clearTimeout(savedTimer.current ?? undefined), []);

  const today = useToday();
  const age = computeAge(birthDate || undefined, today);
  const namesValid = isValidPersonName(firstName) && isValidPersonName(lastName);
  const birthValid = isValidBirthDate(birthDate, today);

  /** Reflète chaque frappe dans le brouillon, ne persiste que si valide
   *  (mêmes règles que l'onboarding — cf. lib/validation). */
  function updateProfile(nextFirst: string, nextLast: string, nextBirth: string) {
    setFirstName(nextFirst);
    setLastName(nextLast);
    setBirthDate(nextBirth);
    if (
      isValidPersonName(nextFirst) &&
      isValidPersonName(nextLast) &&
      isValidBirthDate(nextBirth, new Date())
    ) {
      saveProfile({
        firstName: sanitizeText(nextFirst, NAME_MAX_LENGTH),
        lastName: sanitizeText(nextLast, NAME_MAX_LENGTH),
        ...(nextBirth ? { birthDate: nextBirth } : {}),
      });
      setProfileSaved(true);
      window.clearTimeout(savedTimer.current ?? undefined);
      savedTimer.current = window.setTimeout(() => setProfileSaved(false), 1800);
    }
  }

  async function handleExport() {
    await exportBackup(profile);
    setLastBackupAt(getLastBackupAt());
  }

  function handleFileSelected(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = ''; // permet de resélectionner le même fichier ensuite
    if (file) setPendingImport(file);
  }

  async function runImport(file: File) {
    setPendingImport(null);
    setImportState({ status: 'busy' });
    try {
      const summary = await importBackup(file);
      setImportState({
        status: 'done',
        summary: `${summary.habits} habitude(s), ${summary.habitLogs} check-in(s), ${summary.earnedBadges} badge(s), ${summary.goals} objectif(s) restaurés.`,
      });
      // Le profil importé remonte à `App` plutôt que d'être persisté ici : cet
      // écran est démonté dans la foulée (`onImported` fait changer d'écran),
      // donc appeler NOTRE `saveProfile` mettrait à jour un état qui disparaît
      // aussitôt — le rail latéral et la garde d'onboarding lisent LEUR propre
      // `useProfile()` au niveau de `App`, qu'eux seuls peuvent rafraîchir.
      onImported(summary.profile);
    } catch (err) {
      setImportState({
        status: 'error',
        message: err instanceof Error ? err.message : 'Echec de l’import.',
      });
    }
  }

  return (
    <div>
      <header className="sticky top-0 z-10 flex items-center gap-3 border-b border-line-soft bg-frame/85 px-3.5 py-4 backdrop-blur-xl">
        <button
          onClick={onBack}
          aria-label="Retour"
          className="flex h-[38px] w-[38px] items-center justify-center rounded-full text-muted hover:text-ink"
        >
          <Icon name="chevronLeft" size={22} stroke={1.8} />
        </button>
        <div className="text-[15px] font-medium text-ink">Réglages</div>
      </header>

      <div className="flex flex-col gap-4 px-5 pb-8 pt-[22px]">
        <section className="rounded-[18px] border border-line bg-surface p-4">
          <div className="flex items-center gap-2.5 text-sm font-semibold text-ink">
            <SectionIcon name="user" color={FIELD_COLOR.identity} />
            Profil
            {profileSaved && (
              <span
                role="status"
                className="ml-auto inline-flex items-center gap-1 text-[11.5px] font-medium text-accent"
              >
                <Icon name="check" size={12} stroke={2.4} />
                Enregistré
              </span>
            )}
          </div>
          <p className="mt-1.5 text-[13px] leading-relaxed text-faint">
            Ton prénom apparaît dans la salutation de l'accueil.
            {age !== null && ` Tu as ${age} ans.`}
          </p>
          <div className="mt-3.5 flex gap-2">
            <input
              value={firstName}
              maxLength={NAME_MAX_LENGTH}
              onChange={(e) => updateProfile(e.target.value, lastName, birthDate)}
              placeholder="Prénom"
              aria-label="Prénom"
              className="min-w-0 flex-1 rounded-xl border border-line bg-surface px-3.5 py-2.5 text-sm text-ink outline-none placeholder:text-faint focus:border-accent"
            />
            <input
              value={lastName}
              maxLength={NAME_MAX_LENGTH}
              onChange={(e) => updateProfile(firstName, e.target.value, birthDate)}
              placeholder="Nom"
              aria-label="Nom"
              className="min-w-0 flex-1 rounded-xl border border-line bg-surface px-3.5 py-2.5 text-sm text-ink outline-none placeholder:text-faint focus:border-accent"
            />
          </div>
          <label className="mt-2.5 block">
            <span className="mb-1 block text-[12px] text-faint">Date de naissance (facultative)</span>
            <input
              type="date"
              value={birthDate}
              min={MIN_BIRTH_DATE}
              max={dayKey(today)}
              onChange={(e) => updateProfile(firstName, lastName, e.target.value)}
              className="w-full rounded-xl border border-line bg-surface px-3.5 py-2.5 text-sm text-ink outline-none [color-scheme:dark] focus:border-accent"
            />
          </label>
          {!namesValid && (
            <p className="mt-2 text-[12px] text-[#E0709A]">
              Prénom et nom requis, en lettres uniquement — une saisie invalide n'est pas
              enregistrée.
            </p>
          )}
          {!birthValid && (
            <p className="mt-2 text-[12px] text-[#E0709A]">
              Date de naissance entre le 01/01/1900 et aujourd’hui, {MAX_AGE_YEARS} ans maximum.
            </p>
          )}
        </section>

        <section className="rounded-[18px] border border-line bg-surface p-4">
          <button onClick={onOpenPrivate} className="flex w-full items-center gap-3 text-left">
            <SectionIcon name="book" color={FIELD_COLOR.appearance} />
            <span className="text-sm font-medium text-ink">Notes</span>
          </button>
        </section>

        <section className="rounded-[18px] border border-line bg-surface p-4">
          <div className="flex items-center gap-2.5 text-sm font-semibold text-ink">
            <SectionIcon name="archive" color={FIELD_COLOR.tracking} />
            Exporter mes données
          </div>
          <p className="mt-1.5 text-[13px] leading-relaxed text-faint">
            Télécharge un fichier JSON avec toutes tes habitudes, check-ins, badges, objectifs, défis
            et ton profil. Utile avant de changer de navigateur ou d'appareil.
          </p>
          <button
            onClick={() => exportAction.run(handleExport)}
            disabled={exportAction.busy}
            aria-busy={exportAction.busy}
            className="mt-3.5 inline-flex items-center gap-2 rounded-xl bg-accent px-4 py-2.5 text-sm font-medium text-frame disabled:opacity-60"
          >
            {exportAction.busy && <Spinner size={14} />}
            {exportAction.busy ? 'Export en cours…' : 'Exporter'}
          </button>
          {exportAction.error && (
            <p className="mt-3 text-[13px] text-[#E0709A]">{exportAction.error}</p>
          )}
          <p className="mt-3 text-[12px] text-faint">
            {lastBackupAt
              ? `Dernière sauvegarde : ${format(new Date(lastBackupAt), 'd MMMM yyyy', { locale: fr })}`
              : 'Aucune sauvegarde exportée pour l’instant.'}
          </p>
        </section>

        <section className="rounded-[18px] border border-line bg-surface p-4">
          <div className="flex items-center gap-2.5 text-sm font-semibold text-ink">
            <SectionIcon name="repeat" color={FIELD_COLOR.schedule} />
            Importer une sauvegarde
          </div>
          <p className="mt-1.5 text-[13px] leading-relaxed text-faint">
            Remplace toutes tes données actuelles par celles d'un fichier exporté
            précédemment. Cette action ne peut pas être annulée.
          </p>
          <button
            onClick={() => fileInput.current?.click()}
            disabled={importState.status === 'busy'}
            aria-busy={importState.status === 'busy'}
            className="mt-3.5 inline-flex items-center gap-2 rounded-xl border border-line px-4 py-2.5 text-sm font-medium text-ink disabled:opacity-50"
          >
            {importState.status === 'busy' && <Spinner size={14} />}
            {importState.status === 'busy' ? 'Import en cours…' : 'Choisir un fichier'}
          </button>
          <input
            ref={fileInput}
            type="file"
            accept="application/json"
            onChange={handleFileSelected}
            className="hidden"
          />
          {pendingImport && (
            <ConfirmDialog
              title="Remplacer toutes tes données ?"
              message={`« ${pendingImport.name} » va écraser tes habitudes, check-ins, badges, objectifs et défis actuels (et ton profil, si le fichier en contient un). Cette action est irréversible — exporte une sauvegarde d’abord si tu as un doute.`}
              confirmLabel="Remplacer"
              destructive
              onConfirm={() => void runImport(pendingImport)}
              onCancel={() => setPendingImport(null)}
            />
          )}
          {importState.status === 'done' && (
            <p className="mt-3 text-[13px] text-accent">{importState.summary}</p>
          )}
          {importState.status === 'error' && (
            <p className="mt-3 text-[13px] text-[#E0709A]">{importState.message}</p>
          )}
        </section>

        <section className="rounded-[18px] border border-line bg-surface p-4">
          <div className="flex items-center gap-2.5 text-sm font-semibold text-ink">
            <SectionIcon name="layers" color={FIELD_COLOR.organize} />
            Stockage local
          </div>
          <p className="mt-1.5 text-[13px] leading-relaxed text-faint">
            {storagePersisted === true &&
              'Stockage protégé : le navigateur ne supprimera pas tes données automatiquement.'}
            {storagePersisted === false &&
              'Le navigateur pourrait purger les données si l’espace vient à manquer. Installer l’app sur l’écran d’accueil renforce la protection — et exporte régulièrement.'}
            {storagePersisted === null &&
              'Statut de protection du stockage indisponible sur ce navigateur. Exporte régulièrement par précaution.'}
          </p>
        </section>
      </div>
    </div>
  );
}

/** Pastille colorée devant l'intitulé d'une section (cf. `FIELD_COLOR`) — même
 *  technique que les champs de HabitForm/GoalForm, appliquée ici à l'échelle
 *  de la section plutôt que du champ (les réglages n'ont pas de granularité
 *  plus fine que « une carte = un réglage »). */
function SectionIcon({ name, color }: { name: IconName; color: string }) {
  return (
    <span
      className="flex h-6 w-6 shrink-0 items-center justify-center rounded-[8px]"
      style={{ background: tint(color), color }}
    >
      <Icon name={name} size={14} stroke={2} />
    </span>
  );
}
