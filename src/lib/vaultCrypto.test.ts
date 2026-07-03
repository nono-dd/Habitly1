import { describe, it, expect } from 'vitest';
import {
  generateSalt,
  deriveKey,
  encryptJson,
  decryptJson,
  createVerifier,
  checkVerifier,
  saltToBase64,
  base64ToSalt,
} from './vaultCrypto.ts';

describe('generateSalt / saltToBase64 / base64ToSalt', () => {
  it('aller-retour base64 préserve les octets', () => {
    const salt = generateSalt();
    expect(base64ToSalt(saltToBase64(salt))).toEqual(salt);
  });

  it('deux sels générés sont différents (aléatoire)', () => {
    expect(saltToBase64(generateSalt())).not.toBe(saltToBase64(generateSalt()));
  });
});

describe('deriveKey / encryptJson / decryptJson', () => {
  it('aller-retour : les données déchiffrées sont identiques aux données chiffrées', async () => {
    const salt = generateSalt();
    const key = await deriveKey('correct horse battery staple', salt);
    const data = { name: 'Test', value: 42, nested: { ok: true } };
    const payload = await encryptJson(key, data);
    expect(await decryptJson(key, payload)).toEqual(data);
  });

  it('deux chiffrements des mêmes données produisent des IV et cipher différents', async () => {
    const key = await deriveKey('pw', generateSalt());
    const a = await encryptJson(key, { x: 1 });
    const b = await encryptJson(key, { x: 1 });
    expect(a.iv).not.toBe(b.iv);
    expect(a.cipher).not.toBe(b.cipher);
  });

  it('même mot de passe + même sel => clés qui déchiffrent mutuellement', async () => {
    const salt = generateSalt();
    const keyA = await deriveKey('pw', salt);
    const keyB = await deriveKey('pw', salt);
    const payload = await encryptJson(keyA, { ok: true });
    expect(await decryptJson(keyB, payload)).toEqual({ ok: true });
  });

  it('rejette le déchiffrement avec une clé dérivée d’un mauvais mot de passe', async () => {
    const salt = generateSalt();
    const key = await deriveKey('bon-mot-de-passe', salt);
    const wrongKey = await deriveKey('mauvais-mot-de-passe', salt);
    const payload = await encryptJson(key, { secret: 'donnée sensible' });
    await expect(decryptJson(wrongKey, payload)).rejects.toThrow();
  });

  it('rejette le déchiffrement si le cipher a été altéré', async () => {
    const key = await deriveKey('pw', generateSalt());
    const payload = await encryptJson(key, { secret: 'x' });
    const tampered = { ...payload, cipher: payload.cipher.slice(0, -4) + 'AAAA' };
    await expect(decryptJson(key, tampered)).rejects.toThrow();
  });
});

describe('createVerifier / checkVerifier', () => {
  it('valide le bon mot de passe', async () => {
    const salt = generateSalt();
    const key = await deriveKey('mon-mot-de-passe', salt);
    const verifier = await createVerifier(key);
    expect(await checkVerifier(key, verifier)).toBe(true);
  });

  it('rejette un mauvais mot de passe sans jamais lever d’exception', async () => {
    const salt = generateSalt();
    const key = await deriveKey('mon-mot-de-passe', salt);
    const verifier = await createVerifier(key);
    const wrongKey = await deriveKey('autre-mot-de-passe', salt);
    await expect(checkVerifier(wrongKey, verifier)).resolves.toBe(false);
  });
});
