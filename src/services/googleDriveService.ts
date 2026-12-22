import {
  GoogleAuthProvider,
  signInWithPopup,
  onAuthStateChanged,
  type User
} from 'firebase/auth';
import { auth } from '../config/firebase';

export const GOOGLE_DRIVE_SCOPES = [
  'https://www.googleapis.com/auth/drive',
  'https://www.googleapis.com/auth/drive.activity',
  'https://www.googleapis.com/auth/drive.activity.readonly',
  'https://www.googleapis.com/auth/drive.appdata',
  'https://www.googleapis.com/auth/drive.apps.readonly',
  'https://www.googleapis.com/auth/drive.file',
  'https://www.googleapis.com/auth/drive.install',
  'https://www.googleapis.com/auth/drive.meet.readonly',
  'https://www.googleapis.com/auth/drive.metadata',
  'https://www.googleapis.com/auth/drive.metadata.readonly',
  'https://www.googleapis.com/auth/drive.photos.readonly',
  'https://www.googleapis.com/auth/drive.readonly',
  'https://www.googleapis.com/auth/drive.scripts'
] as const;

export interface DriveFileItem {
  id: string;
  name: string;
  mimeType: string;
  size?: string;
  modifiedTime?: string;
  webViewLink?: string;
}

const driveProvider = new GoogleAuthProvider();
driveProvider.setCustomParameters({ prompt: 'select_account' });
for (const scope of GOOGLE_DRIVE_SCOPES) {
  driveProvider.addScope(scope);
}

// Keep Google Drive OAuth access token strictly in memory (never in localStorage/sessionStorage).
let cachedDriveAccessToken: string | null = null;
let cachedDriveEmail: string | null = null;
let isConnectingDrive = false;

onAuthStateChanged(auth, (user: User | null) => {
  if (!user && !isConnectingDrive) {
    cachedDriveAccessToken = null;
    cachedDriveEmail = null;
  }
});

export function getCachedDriveToken(): string | null {
  return cachedDriveAccessToken;
}

export function getCachedDriveEmail(): string | null {
  return cachedDriveEmail;
}

export function clearDriveToken(): void {
  cachedDriveAccessToken = null;
  cachedDriveEmail = null;
}

export async function connectGoogleDrive(): Promise<{
  accessToken: string;
  email: string;
  displayName: string;
}> {
  isConnectingDrive = true;
  try {
    const result = await signInWithPopup(auth, driveProvider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error('Could not obtain Google Drive access token. Please try signing in again.');
    }
    cachedDriveAccessToken = credential.accessToken;
    cachedDriveEmail = result.user.email || '';
    return {
      accessToken: cachedDriveAccessToken,
      email: cachedDriveEmail,
      displayName: result.user.displayName || cachedDriveEmail || 'Google Account'
    };
  } finally {
    isConnectingDrive = false;
  }
}

export async function listDriveFiles(
  accessToken: string,
  searchQuery = ''
): Promise<DriveFileItem[]> {
  const escapedQuery = searchQuery.trim().replace(/\\/g, '\\\\').replace(/'/g, "\\'");
  const qParts = ['trashed = false'];
  if (escapedQuery) {
    qParts.push(`name contains '${escapedQuery}'`);
  }

  const params = new URLSearchParams({
    pageSize: '25',
    orderBy: 'modifiedTime desc',
    fields: 'files(id,name,mimeType,size,modifiedTime,webViewLink)',
    q: qParts.join(' and ')
  });

  const res = await fetch(`https://www.googleapis.com/drive/v3/files?${params.toString()}`, {
    headers: {
      Authorization: `Bearer ${accessToken}`
    }
  });

  if (res.status === 401 || res.status === 403) {
    clearDriveToken();
    const err = new Error('Google Drive session expired or permission missing. Please reconnect.');
    (err as Error & { status?: number }).status = res.status;
    throw err;
  }

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Failed to load Google Drive files (${res.status}). ${errText.slice(0, 140)}`);
  }

  const data = (await res.json()) as { files?: DriveFileItem[] };
  return Array.isArray(data.files) ? data.files : [];
}

export async function uploadJsonBackupToDrive(
  accessToken: string,
  fileName: string,
  payload: Record<string, unknown>
): Promise<DriveFileItem> {
  const metadata = {
    name: fileName,
    mimeType: 'application/json'
  };

  const form = new FormData();
  form.append('metadata', new Blob([JSON.stringify(metadata)], { type: 'application/json' }));
  form.append(
    'file',
    new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' })
  );

  const res = await fetch(
    'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,mimeType,size,modifiedTime,webViewLink',
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`
      },
      body: form
    }
  );

  if (res.status === 401 || res.status === 403) {
    clearDriveToken();
    const err = new Error('Google Drive session expired or permission missing. Please reconnect.');
    (err as Error & { status?: number }).status = res.status;
    throw err;
  }

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Failed to save backup to Google Drive (${res.status}). ${errText.slice(0, 140)}`);
  }

  return (await res.json()) as DriveFileItem;
}

export async function deleteDriveFile(accessToken: string, fileId: string): Promise<void> {
  const res = await fetch(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}`, {
    method: 'DELETE',
    headers: {
      Authorization: `Bearer ${accessToken}`
    }
  });

  if (res.status === 401 || res.status === 403) {
    clearDriveToken();
    const err = new Error('Google Drive session expired or permission missing. Please reconnect.');
    (err as Error & { status?: number }).status = res.status;
    throw err;
  }

  if (!res.ok && res.status !== 204) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Failed to delete Google Drive file (${res.status}). ${errText.slice(0, 140)}`);
  }
}
