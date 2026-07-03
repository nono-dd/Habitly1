import type { EncryptedPayload } from '../db/types.ts';

/**
 * PHASE 4 — cryptographie de la section privée. Pur (aucune dépendance Dexie ni
 * React), basé sur Web Crypto (`crypto.subtle`), natif au navigateur/Node.
 *
 * PBKDF2 (300 000 itérations, SHA-256) dérive une clé AES-GCM 256 bits à partir
 * du mot de passe + d'un sel aléatoire. Argon2 serait plus résistant au
 * brute-force GPU mais absent de Web Crypto (nécessiterait une dépendance WASM) —
 * écarté comme complexité disproportionnée pour ce modèle de menace (usage
 * personnel, pas un adversaire organisé). La clé est `extractable: false` :
 * aucun code ne peut jamais en exporter la matière brute.
 *
 * Le mot de passe et la clé dérivée ne sont JAMAIS persistés (cf. `useVault.ts`) :
 * ce module ne fait que dériver/chiffrer/déchiffrer, la durée de vie de la clé
 * est de la responsabilité de l'appelant.
 */

const PBKDF2_ITERATIONS = 300_000;
const AES_KEY_LENGTH = 256;
const IV_BYTES = 12; // taille standard recommandée pour AES-GCM

/** Constante fixe (pas secrète en soi) : sert uniquement à vérifier qu'un mot de
 *  passe déverrouille correctement le coffre, sans jamais stocker ce mot de passe. */
const VERIFIER_PLAINTEXT = 'habit-tracker-vault-v1';

export function generateSalt(): Uint8Array {
  return crypto.getRandomValues(new Uint8Array(16));
}

export function saltToBase64(salt: Uint8Array): string {
  return bytesToBase64(salt);
}

export function base64ToSalt(b64: string): Uint8Array {
  return base64ToBytes(b64);
}

/** Dérive une clé AES-GCM 256 bits à partir d'un mot de passe et d'un sel. */
export async function deriveKey(password: string, salt: Uint8Array): Promise<CryptoKey> {
  const baseKey = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(password),
    'PBKDF2',
    false,
    ['deriveKey'],
  );
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt: toArrayBuffer(salt), iterations: PBKDF2_ITERATIONS, hash: 'SHA-256' },
    baseKey,
    { name: 'AES-GCM', length: AES_KEY_LENGTH },
    false,
    ['encrypt', 'decrypt'],
  );
}

/** Chiffre n'importe quelle valeur JSON-sérialisable. IV aléatoire à chaque appel. */
export async function encryptJson(key: CryptoKey, data: unknown): Promise<EncryptedPayload> {
  const iv = crypto.getRandomValues(new Uint8Array(IV_BYTES));
  const plaintext = new TextEncoder().encode(JSON.stringify(data));
  const cipherBuf = await crypto.subtle.encrypt({ name: 'AES-GCM', iv: toArrayBuffer(iv) }, key, plaintext);
  return { iv: bytesToBase64(iv), cipher: bytesToBase64(new Uint8Array(cipherBuf)) };
}

/**
 * Déchiffre un payload produit par `encryptJson`. Lève une exception (échec
 * d'authentification AES-GCM) si la clé ne correspond pas ou si le payload a été
 * altéré — jamais de résultat silencieusement incorrect.
 */
export async function decryptJson<T>(key: CryptoKey, payload: EncryptedPayload): Promise<T> {
  const iv = base64ToBytes(payload.iv);
  const cipher = base64ToBytes(payload.cipher);
  const plainBuf = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: toArrayBuffer(iv) }, key, toArrayBuffer(cipher));
  return JSON.parse(new TextDecoder().decode(plainBuf)) as T;
}

/** Chiffre la constante de vérification avec la clé courante (à l'écriture du coffre). */
export function createVerifier(key: CryptoKey): Promise<EncryptedPayload> {
  return encryptJson(key, VERIFIER_PLAINTEXT);
}

/** Un mot de passe est-il correct ? Ne lève jamais — retourne `false` sur tout échec. */
export async function checkVerifier(key: CryptoKey, verifier: EncryptedPayload): Promise<boolean> {
  try {
    return (await decryptJson<string>(key, verifier)) === VERIFIER_PLAINTEXT;
  } catch {
    return false;
  }
}

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary);
}

function base64ToBytes(b64: string): Uint8Array {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}
