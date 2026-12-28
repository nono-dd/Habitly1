import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db/db.ts';
import {
  deriveKey,
  generateSalt,
  saltToBase64,
  base64ToSalt,
  createVerifier,
  checkVerifier,
} from '../lib/vaultCrypto.ts';

/**
 * État du coffre privé (section chiffrée, phase 4). Existe-t-il déjà un coffre,
 * peu importe s'il est actuellement déverrouillé ?
 */
export function useHasVault(): boolean | undefined {
  return useLiveQuery(async () => (await db.vault.get('default')) !== undefined, []);
}

interface VaultContextValue {
  unlocked: boolean;
  /** `null` tant que verrouillé — jamais exposée en dehors de ce contexte. */
  key: CryptoKey | null;
  setup: (password: string) => Promise<void>;
  /** `true` si le mot de passe est correct (coffre déverrouillé dans la foulée). */
  unlock: (password: string) => Promise<boolean>;
  lock: () => void;
}

const VaultContext = createContext<VaultContextValue | null>(null);

/**
 * Portée délibérément locale à la section privée : monté par `PrivateGate`, PAS
 * globalement dans App.tsx. Démonter ce provider (revenir à Réglages) efface la
 * clé de mémoire — c'est le mécanisme de verrouillage automatique en quittant la
 * section, sans code de nettoyage explicite à écrire ailleurs.
 */
export function VaultProvider({ children }: { children: ReactNode }) {
  const keyRef = useRef<CryptoKey | null>(null);
  const [unlocked, setUnlocked] = useState(false);

  const setup = useCallback(async (password: string) => {
    const salt = generateSalt();
    const key = await deriveKey(password, salt);
    const verifier = await createVerifier(key);
    // Une autre fenêtre a pu créer le coffre pendant la dérivation du mot de passe.
    // Ne jamais écraser sa clé de chiffrement.
    await db.vault.add({ id: 'default', salt: saltToBase64(salt), verifier });
    keyRef.current = key;
    setUnlocked(true);
  }, []);

  const unlock = useCallback(async (password: string) => {
    const meta = await db.vault.get('default');
    if (!meta) return false;
    const key = await deriveKey(password, base64ToSalt(meta.salt));
    const ok = await checkVerifier(key, meta.verifier);
    if (ok) {
      keyRef.current = key;
      setUnlocked(true);
    }
    return ok;
  }, []);

  const lock = useCallback(() => {
    keyRef.current = null;
    setUnlocked(false);
  }, []);

  return (
    <VaultContext.Provider value={{ unlocked, key: keyRef.current, setup, unlock, lock }}>
      {children}
    </VaultContext.Provider>
  );
}

export function useVault(): VaultContextValue {
  const ctx = useContext(VaultContext);
  if (!ctx) throw new Error('useVault() doit être appelé sous <VaultProvider>.');
  return ctx;
}
