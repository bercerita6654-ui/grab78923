export type OutletAccountId = 'pusat' | 'TRK' | 'SDK';

export interface OutletAccount {
  id: OutletAccountId;
  username: string;
  label: string;
  role: 'admin' | 'branch';
  allowedSheetName: string | null; // null = all sheets (pusat)
}

export const OUTLET_ACCOUNTS: Record<OutletAccountId, OutletAccount> = {
  pusat: {
    id: 'pusat',
    username: 'pusat',
    label: 'Outlet Pusat',
    role: 'admin',
    allowedSheetName: 'Pusat',
  },
  TRK: {
    id: 'TRK',
    username: 'TRK',
    label: 'Outlet TRK',
    role: 'branch',
    allowedSheetName: 'TRK',
  },
  SDK: {
    id: 'SDK',
    username: 'SDK',
    label: 'Outlet SDK',
    role: 'branch',
    allowedSheetName: 'SDK',
  },
};

export const OUTLET_ACCOUNT_LIST: OutletAccount[] = [
  OUTLET_ACCOUNTS.pusat,
  OUTLET_ACCOUNTS.TRK,
  OUTLET_ACCOUNTS.SDK,
];

interface StoredCredential {
  salt: string;
  hash: string;
}

const DEFAULT_CREDENTIAL_HASHES: Record<OutletAccountId, StoredCredential> = {
  pusat: {
    salt: 'hargaoutlet:salt:pusat',
    hash: '00c497bcdd8097ab4699318333377f80312f958dd7b69687ae978b2c0cbeb43f',
  },
  TRK: {
    salt: 'hargaoutlet:salt:trk',
    hash: '1b1008df30bf8af05ed6102aab59597ef8eea4655e5a19744fd6e1308a831de2',
  },
  SDK: {
    salt: 'hargaoutlet:salt:sdk',
    hash: '983959bc001735ef34ac5e1a9301ba4200b9c5cf1d944ee2bf6b577d17c28414',
  },
};

const CREDENTIALS_STORAGE_KEY = 'harga_outlet_credentials_v1';

function bufferToHex(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let hex = '';
  for (let i = 0; i < bytes.length; i++) {
    hex += bytes[i].toString(16).padStart(2, '0');
  }
  return hex;
}

async function computeSaltedHash(salt: string, password: string): Promise<string> {
  const encoder = new TextEncoder();
  const data = encoder.encode(`${salt}:${password}`);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return bufferToHex(digest);
}

function constantTimeEquals(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

function generateRandomSalt(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return bufferToHex(bytes.buffer);
}

function loadCustomCredentials(): Partial<Record<OutletAccountId, StoredCredential>> {
  try {
    const raw = localStorage.getItem(CREDENTIALS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return {};
    return parsed as Partial<Record<OutletAccountId, StoredCredential>>;
  } catch {
    return {};
  }
}

function saveCustomCredentials(
  creds: Partial<Record<OutletAccountId, StoredCredential>>
): void {
  try {
    localStorage.setItem(CREDENTIALS_STORAGE_KEY, JSON.stringify(creds));
  } catch {
    // Ignore storage quota errors
  }
}

export function resolveAccountId(input: string): OutletAccountId | null {
  const normalized = input.trim().toLowerCase();
  if (normalized === 'pusat') return 'pusat';
  if (normalized === 'trk') return 'TRK';
  if (normalized === 'sdk') return 'SDK';
  return null;
}

const SHA256_K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);

function rotr(value: number, bits: number): number {
  return (value >>> bits) | (value << (32 - bits));
}

function sha256HexSync(input: string): string {
  const bytes = new TextEncoder().encode(input);
  const bitLen = bytes.length * 8;
  const paddedLen = Math.ceil((bytes.length + 9) / 64) * 64;
  const padded = new Uint8Array(paddedLen);
  padded.set(bytes);
  padded[bytes.length] = 0x80;

  const view = new DataView(padded.buffer);
  view.setUint32(paddedLen - 8, Math.floor(bitLen / 0x100000000), false);
  view.setUint32(paddedLen - 4, bitLen >>> 0, false);

  let h0 = 0x6a09e667;
  let h1 = 0xbb67ae85;
  let h2 = 0x3c6ef372;
  let h3 = 0xa54ff53a;
  let h4 = 0x510e527f;
  let h5 = 0x9b05688c;
  let h6 = 0x1f83d9ab;
  let h7 = 0x5be0cd19;

  const w = new Uint32Array(64);

  for (let offset = 0; offset < paddedLen; offset += 64) {
    for (let i = 0; i < 16; i++) {
      w[i] = view.getUint32(offset + i * 4, false);
    }
    for (let i = 16; i < 64; i++) {
      const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
      const s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }

    let a = h0;
    let b = h1;
    let c = h2;
    let d = h3;
    let e = h4;
    let f = h5;
    let g = h6;
    let h = h7;

    for (let i = 0; i < 64; i++) {
      const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + S1 + ch + SHA256_K[i] + w[i]) >>> 0;
      const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) >>> 0;

      h = g;
      g = f;
      f = e;
      e = (d + temp1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) >>> 0;
    }

    h0 = (h0 + a) >>> 0;
    h1 = (h1 + b) >>> 0;
    h2 = (h2 + c) >>> 0;
    h3 = (h3 + d) >>> 0;
    h4 = (h4 + e) >>> 0;
    h5 = (h5 + f) >>> 0;
    h6 = (h6 + g) >>> 0;
    h7 = (h7 + h) >>> 0;
  }

  return [h0, h1, h2, h3, h4, h5, h6, h7]
    .map((x) => x.toString(16).padStart(8, '0'))
    .join('');
}

export function verifyOutletCredentialsSync(
  usernameInput: string,
  passwordInput: string
): OutletAccount | null {
  const accountId = resolveAccountId(usernameInput);
  if (!accountId) return null;

  const custom = loadCustomCredentials();
  const stored = custom[accountId] || DEFAULT_CREDENTIAL_HASHES[accountId];
  const candidateHash = sha256HexSync(`${stored.salt}:${passwordInput}`);

  if (!constantTimeEquals(candidateHash, stored.hash)) {
    return null;
  }

  return OUTLET_ACCOUNTS[accountId];
}

export async function verifyOutletCredentials(
  usernameInput: string,
  passwordInput: string
): Promise<OutletAccount | null> {
  return verifyOutletCredentialsSync(usernameInput, passwordInput);
}

export async function updateOutletPassword(
  accountId: OutletAccountId,
  newPassword: string
): Promise<void> {
  const salt = generateRandomSalt();
  const hash = await computeSaltedHash(salt, newPassword);
  const custom = loadCustomCredentials();
  custom[accountId] = { salt, hash };
  saveCustomCredentials(custom);
}

export function resetOutletPasswordToDefault(accountId: OutletAccountId): void {
  const custom = loadCustomCredentials();
  delete custom[accountId];
  saveCustomCredentials(custom);
}

export function hasCustomPassword(accountId: OutletAccountId): boolean {
  const custom = loadCustomCredentials();
  return Boolean(custom[accountId]);
}
