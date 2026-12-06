import { isPreview, previewFetch, previewToken } from './preview';

const TOKEN_KEY = 'notecraft.token';

export const getToken = () => localStorage.getItem(TOKEN_KEY) ?? previewToken();
export const setToken = (token: string | null) => {
  if (token) localStorage.setItem(TOKEN_KEY, token);
  else localStorage.removeItem(TOKEN_KEY);
};

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

async function parseError(response: Response) {
  try {
    const data = await response.json();
    if (typeof data.detail === 'string') return data.detail;
    if (Array.isArray(data.detail)) return data.detail.map((item: { msg: string }) => item.msg).join(', ');
    return 'Something went wrong. Please try again.';
  } catch {
    return response.statusText || 'Unable to reach Notecraft.';
  }
}

export async function api<T>(path: string, options: RequestInit = {}): Promise<T> {
  // A preview build answers from an example workspace kept in this browser,
  // so the app can be tried with no server. A normal build skips this.
  if (isPreview()) return previewFetch<T>(path, options);
  const token = getToken();
  const headers = new Headers(options.headers);
  if (token) headers.set('Authorization', `Bearer ${token}`);
  if (options.body && !(options.body instanceof FormData)) headers.set('Content-Type', 'application/json');
  const response = await fetch(`/api${path}`, { ...options, headers });
  if (response.status === 401 && !path.startsWith('/auth/login') && !path.startsWith('/auth/signup')) {
    setToken(null);
    window.dispatchEvent(new Event('notecraft:unauthorized'));
  }
  if (!response.ok) throw new ApiError(await parseError(response), response.status);
  if (response.status === 204) return undefined as T;
  return response.json() as Promise<T>;
}

export const json = (method: string, body?: unknown): RequestInit => ({ method, body: body === undefined ? undefined : JSON.stringify(body) });

export function downloadText(filename: string, content: string, type = 'text/markdown;charset=utf-8') {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Uploads an image and returns the address to show it from. */
export async function uploadImage(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) throw new ApiError('Choose an image file', 415);
  const body = new FormData();
  body.append('file', file);
  const result = await api<{ url: string }>('/uploads', { method: 'POST', body });
  return result.url;
}
