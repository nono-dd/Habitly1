import { useEffect, useRef, useState } from 'react';
import { format } from 'date-fns';
import { fr } from 'date-fns/locale';
import {
  exportBackup,
  importBackup,
  previewBackup,
  restoreSnapshot,
  getLastBackupAt,
  type BackupCounts,
  type ImportSummary,
} from '../../hooks/useBackup.ts';
import { useSnapshots } from '../../hooks/useSnapshots.ts';
import type { Snapshot } from '../../db/types.ts';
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
import { plural } from '../../lib/tracking.ts';
import { useDonePlace, type DonePlace } from '../../hooks/useDonePlace.ts';
import { useMoments, useShortcutsEnabled } from '../../hooks/useStoredFlag.ts';
import { TABS } from '../layout/tabs.ts';
import { useTheme, type Theme } from '../../hooks/useTheme.ts';
import { useStoragePersisted } from '../../hooks/useStorageHealth.ts';
import { useAsyncAction } from '../../hooks/useAsyncAction.ts';
import { useToday } from '../../hooks/useToday.ts';
import { Icon } from '../ui/Icon.tsx';
import {
  BackHeader,
  Field,
  Segmented,
  clickableCard,
  inputClass,
  pageWidth,
  primaryButton,
  secondaryButton,
} from '../ui/kit.tsx';
import { Spinner } from '../ui/Spinner.tsx';
import { ConfirmDialog } from '../ui/ConfirmDialog.tsx';

const titleClass = 'text-lg font-extrabold tracking-tight text-ink';

const THEMES: { value: Theme; label: string }[] = [
  { value: 'auto', label: 'Automatique' },
  { value: 'light', label: 'Clair' },
  { value: 'dark', label: 'Sombre' },
];

const DONE_PLACES: { value: DonePlace; label: string }[] = [
  { value: 'inPlace', label: 'En place' },
  { value: 'bottom', label: 'En bas' },
  { value: 'hidden', label: 'Masquées' },
];

const LIST_ORDERS = [
  { value: 'one', label: 'Une seule liste' },
  { value: 'moments', label: 'Par moment' },
];

const ON_OFF = [
  { value: 'on', label: 'Activés' },
  { value: 'off', label: 'Coupés' },
];

const SHORTCUTS: [keys: string, what: string][] = [
  ['N', 'Ouvrir le menu de création'],
  [`1 à ${TABS.length}`, 'Changer de vue'],
  ['Ctrl + Z', 'Annuler la dernière action'],
];

/** Le nom est facultatif : vide est valide, le reste suit la règle des prénoms. */
const isValidLastName = (name: string) => name.trim() === '' || isValidPersonName(name);

const longDay = (iso: string) => format(new Date(iso), 'do MMMM yyyy', { locale: fr });

const describeCounts = ({ habits, habitLogs, goals, tasks }: BackupCounts) =>
  `${plural(habits, 'habitude')}, ${plural(habitLogs, 'check-in')} et ${plural(goals, 'objectif')}${tasks === undefined ? '' : ', ' + plural(tasks, 'tâche')}`;

/** « samedi 26 décembre à 08:12 », le jour en toutes lettres : c'est lui qu'on cherche. */
const momentOf = (iso: string) => format(new Date(iso), "EEEE d MMMM 'à' HH:mm", { locale: fr });

/** Ce qui arrive, ce qui part, et le filet. */
function importMessage(
  name: string,
  { exportedAt, incoming, current }: Awaited<ReturnType<typeof previewBackup>>,
): string {
  return (
    `« ${name} »${Number.isNaN(Date.parse(exportedAt)) ? '' : `, du ${longDay(exportedAt)},`} contient ${describeCounts(incoming)}. ` +
    `Il remplacera ${describeCounts(current)}, avec les badges et défis. ${incoming.tasks === undefined ? 'Les tâches locales seront conservées. ' : ''}` +
    'Une copie de tes données actuelles sera gardée dans « Copies automatiques ».'
  );
}

interface SettingsScreenProps {
  onBack: () => void;
  /** Appelé après un import réussi : les ids existants ne sont plus fiables
   *  (toutes les données ont été remplacées), à l'appelant de revenir à un état sûr.
   *  Porte aussi le profil trouvé dans le fichier (`null` si absent — sauvegarde
   *  plus ancienne, ou profil trop malformé) : à l'appelant de le persister via
   *  SON PROPRE `useProfile()`, cet écran étant démonté dans la foulée. Pour la même
   *  raison, c'est à lui d'afficher `summary`, le résumé de ce qui a été restauré. */
  onImported: (profile: Profile | null, summary: string) => void;
  onOpenPrivate: () => void;
}

type ImportState =
  | { status: 'idle' }
  | { status: 'busy' }
  | { status: 'error'; message: string };

/** Ecran Réglages : export/import JSON. Pas de backend (cf. CLAUDE.md) → c'est la
 *  seule protection contre une perte de données (changement de navigateur, etc.). */
export function SettingsScreen({ onBack, onImported, onOpenPrivate }: SettingsScreenProps) {
  const fileInput = useRef<HTMLInputElement>(null);
  const [importState, setImportState] = useState<ImportState>({ status: 'idle' });
  /** Fichier choisi et relu, en attente de confirmation (l'import écrase tout). */
  const [pendingImport, setPendingImport] = useState<{
    file: File;
    preview: Awaited<ReturnType<typeof previewBackup>>;
  } | null>(null);
  const [profile, saveProfile] = useProfile();
  // Brouillon local : on ne persiste que des valeurs valides (prénom non
  // vide), sinon vider le champ relancerait l'onboarding au prochain démarrage.
  const [firstName, setFirstName] = useState(profile?.firstName ?? '');
  const [lastName, setLastName] = useState(profile?.lastName ?? '');
  const [birthDate, setBirthDate] = useState(profile?.birthDate ?? '');
  const [lastBackupAt, setLastBackupAt] = useState<string | null>(getLastBackupAt);
  const [theme, setTheme] = useTheme();
  const [donePlace, setDonePlace] = useDonePlace();
  const [moments, setMoments] = useMoments();
  const [shortcuts, setShortcuts] = useShortcutsEnabled();
  const storagePersisted = useStoragePersisted();
  const exportAction = useAsyncAction();
  const snapshots = useSnapshots();
  /** Copie choisie, en attente de confirmation. */
  const [toRestore, setToRestore] = useState<Snapshot | null>(null);
  /** Confirmation fugace du profil. Pas de spinner ici : l'enregistrement est
   *  synchrone (localStorage) — un indicateur d'attente serait un mensonge. */
  const [profileSaved, setProfileSaved] = useState(false);
  const savedTimer = useRef<number | null>(null);
  useEffect(() => () => window.clearTimeout(savedTimer.current ?? undefined), []);

  const today = useToday();
  const age = computeAge(birthDate || undefined, today);
  // Pas de bouton ici : chaque frappe s'enregistre, donc chaque refus se dit aussitôt.
  const problems = {
    first: firstName.trim() === ''
      ? 'Écris ton prénom : sans lui, rien n’est enregistré.'
      : isValidPersonName(firstName)
        ? undefined
        : 'Lettres uniquement (tirets et apostrophes acceptés).',
    last: isValidLastName(lastName) ? undefined : 'Lettres uniquement (tirets et apostrophes acceptés).',
    birth: isValidBirthDate(birthDate, today)
      ? undefined
      : `Choisis une date entre le 1er janvier 1900 et aujourd’hui (${MAX_AGE_YEARS} ans au plus).`,
  };

  /** Reflète chaque frappe dans le brouillon, ne persiste que si valide
   *  (mêmes règles que l'onboarding — cf. lib/validation). */
  function updateProfile(nextFirst: string, nextLast: string, nextBirth: string) {
    setFirstName(nextFirst);
    setLastName(nextLast);
    setBirthDate(nextBirth);
    if (
      isValidPersonName(nextFirst) &&
      isValidLastName(nextLast) &&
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

  /** Relu avant la question : un fichier illisible se dit tout de suite, et on
   *  confirme en sachant ce qu'on perd et ce qu'on reçoit. */
  async function handleFileSelected(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = ''; // permet de resélectionner le même fichier ensuite
    if (!file) return;
    setImportState({ status: 'idle' });
    try {
      setPendingImport({ file, preview: await previewBackup(file) });
    } catch (err) {
      setImportState({ status: 'error', message: err instanceof Error ? err.message : 'Fichier illisible.' });
    }
  }

  async function runImport(replace: () => Promise<ImportSummary>, done: string) {
    setPendingImport(null);
    setToRestore(null);
    setImportState({ status: 'busy' });
    try {
      const summary = await replace();
      // Le profil importé remonte à `App` plutôt que d'être persisté ici : cet
      // écran est démonté dans la foulée (`onImported` fait changer d'écran),
      // donc appeler NOTRE `saveProfile` mettrait à jour un état qui disparaît
      // aussitôt — le rail latéral et la garde d'onboarding lisent LEUR propre
      // `useProfile()` au niveau de `App`, qu'eux seuls peuvent rafraîchir.
      onImported(
        summary.profile,
        `${done} : ${plural(summary.habits, 'habitude')}, ${plural(summary.habitLogs, 'check-in')}, ${plural(summary.earnedBadges, 'badge')}, ${plural(summary.goals, 'objectif')}${summary.tasks === undefined ? '' : ', ' + plural(summary.tasks, 'tâche')}.`,
      );
    } catch (err) {
      setImportState({
        status: 'error',
        message: err instanceof Error ? err.message : 'Echec de l’import.',
      });
    }
  }

  return (
    <div>
      <BackHeader title="Réglages" onBack={onBack} />

      {/* Ordinateur : les préférences à gauche, les données à droite. */}
      <div className={`${pageWidth} flex flex-col gap-3 pb-8 pt-2 md:gap-4 md:pt-6 xl:grid xl:grid-cols-2 xl:items-start`}>
        <div className="flex flex-col gap-3 md:gap-4">
        <section className="rounded-card bg-surface p-4 sm:p-5">
          <div className="flex items-center justify-between">
            <h2 className={titleClass}>Profil</h2>
            {profileSaved && (
              <span
                role="status"
                className="inline-flex items-center gap-1 text-sm font-semibold text-success"
              >
                <Icon name="check" size={12} stroke={2.4} />
                Enregistré
              </span>
            )}
          </div>
          <p className="mt-1 text-sm leading-relaxed text-muted">
            Ton prénom apparaît dans la salutation de l'accueil.
            {age !== null && ` Tu as ${age} ans.`}
          </p>
          <div className="mt-4 grid grid-cols-2 gap-x-2 gap-y-4">
            <Field label="Prénom" htmlFor="profil-prenom" error={problems.first}>
              <input
                id="profil-prenom"
                value={firstName}
                maxLength={NAME_MAX_LENGTH}
                onChange={(e) => updateProfile(e.target.value, lastName, birthDate)}
                autoComplete="given-name"
                aria-invalid={problems.first !== undefined}
                aria-describedby={problems.first && 'profil-prenom-erreur'}
                className={inputClass}
              />
            </Field>
            <Field label="Nom" optional htmlFor="profil-nom" error={problems.last}>
              <input
                id="profil-nom"
                value={lastName}
                maxLength={NAME_MAX_LENGTH}
                onChange={(e) => updateProfile(firstName, e.target.value, birthDate)}
                autoComplete="family-name"
                aria-invalid={problems.last !== undefined}
                aria-describedby={problems.last && 'profil-nom-erreur'}
                className={inputClass}
              />
            </Field>
            <div className="col-span-2">
              <Field label="Date de naissance" optional htmlFor="profil-naissance" error={problems.birth}>
                <input
                  id="profil-naissance"
                  type="date"
                  value={birthDate}
                  min={MIN_BIRTH_DATE}
                  max={dayKey(today)}
                  onChange={(e) => updateProfile(firstName, lastName, e.target.value)}
                  aria-invalid={problems.birth !== undefined}
                  aria-describedby={problems.birth && 'profil-naissance-erreur'}
                  className={inputClass}
                />
              </Field>
            </div>
          </div>
        </section>

        <section className="rounded-card bg-surface p-4 sm:p-5">
          <h2 className={titleClass}>Apparence</h2>
          <Segmented className="mt-3" options={THEMES} value={theme} onChange={setTheme} />
        </section>

        <section className="rounded-card bg-surface p-4 sm:p-5">
          <h2 className={titleClass}>Habitudes faites</h2>
          <p className="mt-1 text-sm leading-relaxed text-muted">
            Où elles vont sur l’accueil, une fois cochées.
          </p>
          <Segmented className="mt-3" options={DONE_PLACES} value={donePlace} onChange={setDonePlace} />
        </section>

        <section className="rounded-card bg-surface p-4 sm:p-5">
          <h2 className={titleClass}>Liste du jour</h2>
          <p className="mt-1 text-sm leading-relaxed text-muted">
            Par moment : matin, après-midi et soir, selon le moment choisi dans chaque habitude, indépendamment du rappel.
          </p>
          <Segmented
            className="mt-3"
            options={LIST_ORDERS}
            value={moments ? 'moments' : 'one'}
            onChange={(v) => setMoments(v === 'moments')}
          />
        </section>

        {/* Un clavier externe ou une aide technique peut aussi servir sur mobile. */}
        <section className="rounded-card bg-surface p-4 sm:p-5">
          <h2 className={titleClass}>Raccourcis clavier</h2>
          <dl className="mt-3 flex flex-col gap-2 text-sm">
            {SHORTCUTS.map(([keys, what]) => (
              <div key={keys} className="flex items-baseline justify-between gap-4">
                <dt className="text-muted">{what}</dt>
                <dd className="shrink-0 font-semibold text-ink">{keys}</dd>
              </div>
            ))}
          </dl>
          <Segmented
            className="mt-4"
            options={ON_OFF}
            value={shortcuts ? 'on' : 'off'}
            onChange={(v) => setShortcuts(v === 'on')}
            label="Raccourcis clavier"
          />
        </section>

        <button
          onClick={onOpenPrivate}
          className={`flex min-h-14 items-center justify-between rounded-card bg-surface px-4 text-left text-base font-bold text-ink sm:px-5 ${clickableCard}`}
        >
          Notes
          <Icon name="chevronRight" size={20} stroke={2} className="text-faint" />
        </button>

        </div>

        <div className="flex flex-col gap-3 md:gap-4">
        <section className="rounded-card bg-surface p-4 sm:p-5">
          <h2 className={titleClass}>Exporter mes données</h2>
          <p className="mt-1 text-sm leading-relaxed text-muted">
            Télécharge un fichier JSON avec toutes tes habitudes, check-ins, badges, objectifs, défis
            et ton profil. Utile avant de changer de navigateur ou d'appareil.
          </p>
          <button
            onClick={() => exportAction.run(handleExport)}
            disabled={exportAction.busy}
            aria-busy={exportAction.busy}
            className={`${primaryButton} mt-4`}
          >
            {exportAction.busy && <Spinner size={14} />}
            {exportAction.busy ? 'Export en cours…' : 'Exporter'}
          </button>
          {exportAction.error && (
            <p className="mt-3 text-sm text-danger">{exportAction.error}</p>
          )}
          <p className="mt-3 text-sm text-muted">
            {lastBackupAt
              ? `Dernière sauvegarde : ${longDay(lastBackupAt)}`
              : 'Aucune sauvegarde exportée pour l’instant.'}
          </p>
        </section>

        <section className="rounded-card bg-surface p-4 sm:p-5">
          <h2 className={titleClass}>Importer une sauvegarde</h2>
          <p className="mt-1 text-sm leading-relaxed text-muted">
            Remplace toutes tes données actuelles par celles d'un fichier exporté
            précédemment. Une copie de tes données actuelles est gardée avant.
          </p>
          <button
            onClick={() => fileInput.current?.click()}
            disabled={importState.status === 'busy'}
            aria-busy={importState.status === 'busy'}
            className={`${secondaryButton} mt-4`}
          >
            {importState.status === 'busy' && <Spinner size={14} />}
            {importState.status === 'busy' ? 'Import en cours…' : 'Choisir un fichier'}
          </button>
          <input
            ref={fileInput}
            type="file"
            accept="application/json"
            onChange={(e) => void handleFileSelected(e)}
            className="hidden"
          />
          {pendingImport && (
            <ConfirmDialog
              title="Remplacer toutes tes données ?"
              message={importMessage(pendingImport.file.name, pendingImport.preview)}
              confirmLabel="Remplacer"
              destructive
              onConfirm={() => void runImport(() => importBackup(pendingImport.file, profile), 'Sauvegarde restaurée')}
              onCancel={() => setPendingImport(null)}
            />
          )}
          {importState.status === 'error' && (
            <p className="mt-3 text-sm text-danger">{importState.message}</p>
          )}
        </section>

        <section className="rounded-card bg-surface p-4 sm:p-5">
          <h2 className={titleClass}>Copies automatiques</h2>
          <p className="mt-1 text-sm leading-relaxed text-muted">
            Une copie par jour où tu ouvres l’app, sept au plus, et une avant chaque remplacement. Elles
            rattrapent une erreur. Si le navigateur efface tes données, elles partent aussi : exporte
            régulièrement. « Notes » n’y est pas comprise.
          </p>
          {snapshots && snapshots.length === 0 && (
            <p className="mt-3 text-sm text-muted">La première se fera toute seule, dès ta première habitude.</p>
          )}
          <ul className="mt-2">
            {(snapshots ?? []).map((s, i) => (
              <li key={s.id} className={`flex items-center gap-3 py-2 ${i > 0 ? 'border-t border-line' : ''}`}>
                <div className="min-w-0 flex-1">
                  <div className="text-base font-semibold text-ink first-letter:uppercase">{momentOf(s.createdAt)}</div>
                  <div className="text-sm text-muted">
                    {s.kind === 'before' && 'Avant un remplacement. '}
                    {describeCounts(s)}
                  </div>
                </div>
                <button
                  onClick={() => setToRestore(s)}
                  disabled={importState.status === 'busy'}
                  aria-label={`Revenir à la copie de ${momentOf(s.createdAt)}`}
                  className="min-h-11 shrink-0 rounded-chip bg-surface-2 px-3.5 text-sm font-semibold text-ink"
                >
                  Revenir
                </button>
              </li>
            ))}
          </ul>
          {toRestore && (
            <ConfirmDialog
              title="Revenir à cette copie ?"
              message={`Elle date de ${momentOf(toRestore.createdAt)} et contient ${describeCounts(toRestore)}. Tout ce qui a été noté depuis s’en ira, mais une copie de tes données actuelles sera gardée ici.`}
              confirmLabel="Revenir"
              destructive
              onConfirm={() => void runImport(() => restoreSnapshot(toRestore.id, profile), 'Copie remise en place')}
              onCancel={() => setToRestore(null)}
            />
          )}
        </section>

        <section className="rounded-card bg-surface p-4 sm:p-5">
          <h2 className={titleClass}>Stockage local</h2>
          <p className="mt-1 text-sm leading-relaxed text-muted">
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
    </div>
  );
}
