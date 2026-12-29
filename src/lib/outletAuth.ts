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

export async function verifyOutletCredentials(
  usernameInput: string,
  passwordInput: string
): Promise<OutletAccount | null> {
  const accountId = resolveAccountId(usernameInput);
  if (!accountId) return null;

  const custom = loadCustomCredentials();
  const stored = custom[accountId] || DEFAULT_CREDENTIAL_HASHES[accountId];
  const candidateHash = await computeSaltedHash(stored.salt, passwordInput);

  if (!constantTimeEquals(candidateHash, stored.hash)) {
    return null;
  }

  return OUTLET_ACCOUNTS[accountId];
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
