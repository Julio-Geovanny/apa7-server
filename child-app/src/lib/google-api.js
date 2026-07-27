const DRIVE_API = 'https://www.googleapis.com/drive/v3';
const PHOTOS_API = 'https://photoslibrary.googleapis.com/v1';

export async function listDriveFiles(token, query = '') {
  const params = new URLSearchParams({
    pageSize: 30,
    spaces: 'drive',
    fields: 'files(id,name,mimeType,size,modifiedTime,webViewLink,iconLink,thumbnailLink)',
    orderBy: 'modifiedTime desc',
  });
  if (query) params.set('q', query);

  const res = await fetch(`${DRIVE_API}/files?${params}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error?.message || `Drive API error: ${res.status}`);
  }
  return res.json();
}

export async function uploadToDrive(token, fileData) {
  const boundary = 'apa7_boundary_' + Date.now();
  const metadata = JSON.stringify({ name: fileData.name, mimeType: fileData.mimeType || 'application/octet-stream' });
  const encoder = new TextEncoder();

  const parts = [
    `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${metadata}\r\n`,
    `--${boundary}\r\nContent-Type: ${fileData.mimeType || 'application/octet-stream'}\r\n\r\n`,
  ];

  const head = encoder.encode(parts.join(''));
  const tail = encoder.encode(`\r\n--${boundary}--`);

  const content = fileData.content instanceof Uint8Array ? fileData.content : encoder.encode(String(fileData.content));
  const body = new Blob([head, content, tail], { type: `multipart/related; boundary=${boundary}` });

  const res = await fetch(`${DRIVE_API}/files?uploadType=multipart`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
    },
    body,
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error?.message || `Drive upload error: ${res.status}`);
  }
  return res.json();
}

export async function downloadDriveFile(token, fileId) {
  const res = await fetch(`${DRIVE_API}/files/${fileId}?alt=media`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) throw new Error(`Drive download error: ${res.status}`);
  return res;
}

export async function listPhotos(token) {
  const params = new URLSearchParams({ pageSize: 30 });
  const res = await fetch(`${PHOTOS_API}/mediaItems?${params}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error?.message || `Photos API error: ${res.status}`);
  }
  return res.json();
}

export async function getDriveFileMetadata(token, fileId) {
  const res = await fetch(`${DRIVE_API}/files/${fileId}?fields=id,name,mimeType,size,modifiedTime,webViewLink,iconLink,thumbnailLink,capabilities`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) throw new Error(`Drive metadata error: ${res.status}`);
  return res.json();
}

export function isDocxFile(file) {
  return file.mimeType === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
}

export function isPdfFile(file) {
  return file.mimeType === 'application/pdf';
}

export function isImageFile(file) {
  return file.mimeType?.startsWith('image/');
}

export function isGoogleDoc(file) {
  return file.mimeType === 'application/vnd.google-apps.document';
}