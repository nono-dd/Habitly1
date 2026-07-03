import { useRef, useState, type ReactNode } from 'react';
import { VaultProvider, useVault, useHasVault } from '../../hooks/useVault.tsx';
import { importPrivateBackup } from '../../hooks/usePrivateBackup.ts';
import { Icon } from '../ui/Icon.tsx';

interface PrivateGateProps {
  onBack: () => void;
  children: ReactNode;
}

/**
 * Porte d'entrée de la section privée : monte le `VaultProvider` (la clé ne vit
 * jamais plus longtemps que ce sous-arbre — la démonter en revenant à Réglages
 * verrouille automatiquement). Trois états avant `children` : chargement, pas de
 * coffre encore créé, coffre verrouillé.
 */
export function PrivateGate({ onBack, children }: PrivateGateProps) {
  return (
    <VaultProvider>
      <PrivateGateInner onBack={onBack}>{children}</PrivateGateInner>
    </VaultProvider>
  );
}

function PrivateGateInner({ onBack, children }: PrivateGateProps) {
  const hasVault = useHasVault();
  const { unlocked } = useVault();

  if (unlocked) return <>{children}</>;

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
        <div className="text-[15px] font-medium text-ink">Notes</div>
      </header>

      <div className="px-5 pb-8 pt-[22px]">
        {hasVault === undefined ? (
          <p className="py-10 text-center text-sm text-faint">Chargement…</p>
        ) : hasVault ? (
          <UnlockForm />
        ) : (
          <SetupForm />
        )}
      </div>
    </div>
  );
}

function SetupForm() {
  const { setup } = useVault();
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);

  const canSubmit = password.length >= 4 && password === confirm && !busy;

  async function handleSubmit() {
    if (!canSubmit) return;
    setBusy(true);
    await setup(password);
  }

  return (
    <div className="rounded-[18px] border border-line bg-surface p-4">
      <div className="text-sm font-semibold text-ink">Créer un mot de passe</div>
      <p className="mt-1.5 text-[13px] leading-relaxed text-faint">
        Ce mot de passe chiffre vraiment le contenu de cette section — personne ne
        peut le lire sans lui, y compris en ouvrant directement le stockage du
        navigateur.
      </p>
      <p className="mt-2 text-[13px] font-medium leading-relaxed text-[#E0709A]">
        Si tu l'oublies, ce contenu est perdu définitivement : il n'existe aucun
        moyen de le récupérer.
      </p>
      <div className="mt-3.5 flex flex-col gap-2.5">
        <input
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="Mot de passe"
          autoFocus
          className="w-full rounded-xl border border-line bg-surface px-3.5 py-2.5 text-sm text-ink outline-none placeholder:text-faint focus:border-accent"
        />
        <input
          type="password"
          value={confirm}
          onChange={(e) => setConfirm(e.target.value)}
          placeholder="Confirmer le mot de passe"
          className="w-full rounded-xl border border-line bg-surface px-3.5 py-2.5 text-sm text-ink outline-none placeholder:text-faint focus:border-accent"
        />
      </div>
      {password.length > 0 && confirm.length > 0 && password !== confirm && (
        <p className="mt-2 text-[13px] text-[#E0709A]">Les mots de passe ne correspondent pas.</p>
      )}
      <button
        onClick={() => void handleSubmit()}
        disabled={!canSubmit}
        className="mt-3.5 w-full rounded-xl bg-accent py-2.5 text-sm font-medium text-frame disabled:opacity-40"
      >
        Créer
      </button>
      <ImportLink />
    </div>
  );
}

function UnlockForm() {
  const { unlock } = useVault();
  const [password, setPassword] = useState('');
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(false);

  async function handleSubmit() {
    if (!password || busy) return;
    setBusy(true);
    setError(false);
    const ok = await unlock(password);
    setBusy(false);
    if (ok) setPassword('');
    else setError(true);
  }

  return (
    <div className="rounded-[18px] border border-line bg-surface p-4">
      <div className="text-sm font-semibold text-ink">Mot de passe</div>
      <input
        type="password"
        value={password}
        onChange={(e) => {
          setPassword(e.target.value);
          setError(false);
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') void handleSubmit();
        }}
        placeholder="Mot de passe"
        autoFocus
        className="mt-3.5 w-full rounded-xl border border-line bg-surface px-3.5 py-2.5 text-sm text-ink outline-none placeholder:text-faint focus:border-accent"
      />
      {error && <p className="mt-2 text-[13px] text-[#E0709A]">Mot de passe incorrect.</p>}
      <button
        onClick={() => void handleSubmit()}
        disabled={busy || !password}
        className="mt-3.5 w-full rounded-xl bg-accent py-2.5 text-sm font-medium text-frame disabled:opacity-40"
      >
        Déverrouiller
      </button>
      <ImportLink />
    </div>
  );
}

/**
 * Restaure une sauvegarde exportée (cf. `usePrivateBackup.ts`) : remplace le
 * coffre local. Le contenu reste chiffré avec le sel d'origine — après import,
 * `useHasVault()` (live query) détecte le nouveau coffre et affiche naturellement
 * le formulaire de déverrouillage, sans état explicite à gérer ici.
 */
function ImportLink() {
  const fileInput = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | null>(null);

  async function handleFileSelected(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const confirmed = window.confirm(
      'Importer ce fichier va remplacer le contenu actuel de cette section par celui de la sauvegarde. Cette action est irréversible. Continuer ?',
    );
    if (!confirmed) return;

    setError(null);
    try {
      await importPrivateBackup(file);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Échec de l’import.');
    }
  }

  return (
    <div className="mt-3 text-center">
      <button onClick={() => fileInput.current?.click()} className="text-[13px] font-medium text-muted hover:text-ink">
        Importer une sauvegarde
      </button>
      <input
        ref={fileInput}
        type="file"
        accept="application/json"
        onChange={(e) => void handleFileSelected(e)}
        className="hidden"
      />
      {error && <p className="mt-2 text-[13px] text-[#E0709A]">{error}</p>}
    </div>
  );
}
