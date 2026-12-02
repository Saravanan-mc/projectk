const SESSION_KEY = 'kalai_session_v1';

let refreshPromise = null;
let onSessionExpiredCallback = null;

export function setOnSessionExpired(fn) {
  onSessionExpiredCallback = fn;
}

export function getStoredSession() {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function setStoredSession(session) {
  if (!session) {
    localStorage.removeItem(SESSION_KEY);
    if (typeof caches !== 'undefined') {
      caches.delete('kalai-api-cache').catch(() => {});
    }
    return;
  }
  const prev = getStoredSession();
  if (prev?.user?.id && session?.user?.id && prev.user.id !== session.user.id) {
    if (typeof caches !== 'undefined') {
      caches.delete('kalai-api-cache').catch(() => {});
    }
  }
  localStorage.setItem(SESSION_KEY, JSON.stringify(session));
}

async function refreshAccessToken() {
  if (refreshPromise) return refreshPromise;
  const session = getStoredSession();
  if (!session?.refreshToken) return null;

  refreshPromise = (async () => {
    try {
      const res = await fetch('/api/auth/refresh', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken: session.refreshToken }),
      });
      if (!res.ok) throw new Error('Refresh failed');
      const data = await res.json();
      const next = {
        ...session,
        accessToken: data.accessToken,
        refreshToken: data.refreshToken,
        user: data.user || session.user,
      };
      setStoredSession(next);
      return next.accessToken;
    } catch {
      setStoredSession(null);
      if (onSessionExpiredCallback) onSessionExpiredCallback();
      return null;
    } finally {
      refreshPromise = null;
    }
  })();

  return refreshPromise;
}

async function request(path, options = {}, retry = true) {
  const session = getStoredSession();
  const headers = new Headers(options.headers || {});
  if (session?.accessToken) {
    headers.set('Authorization', `Bearer ${session.accessToken}`);
  }
  if (!(options.body instanceof FormData) && options.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(path, {
    ...options,
    headers,
  });

  if (res.status === 401 && retry && !path.includes('/api/auth/login') && !path.includes('/api/auth/refresh')) {
    const newToken = await refreshAccessToken();
    if (newToken) {
      return request(path, options, false);
    }
  }

  const contentType = res.headers.get('content-type') || '';
  if (contentType.includes('application/json')) {
    const data = await res.json();
    if (!res.ok) {
      const err = new Error(data.error || 'Request failed');
      err.status = res.status;
      err.data = data;
      throw err;
    }
    return data;
  }

  if (!res.ok) {
    const text = await res.text();
    const err = new Error(text || 'Request failed');
    err.status = res.status;
    throw err;
  }

  return res;
}

export const api = {
  get: (url) => request(url),
  post: (url, body) =>
    request(url, {
      method: 'POST',
      body: body instanceof FormData ? body : JSON.stringify(body || {}),
    }),
  put: (url, body) =>
    request(url, {
      method: 'PUT',
      body: body instanceof FormData ? body : JSON.stringify(body || {}),
    }),
  patch: (url, body) =>
    request(url, {
      method: 'PATCH',
      body: body instanceof FormData ? body : JSON.stringify(body || {}),
    }),
  delete: (url) => request(url, { method: 'DELETE' }),
  async download(url, fallbackFilename, retry = true) {
    const session = getStoredSession();
    const res = await fetch(url, {
      headers: session?.accessToken ? { Authorization: `Bearer ${session.accessToken}` } : {},
    });
    if (res.status === 401 && retry) {
      const newToken = await refreshAccessToken();
      if (newToken) {
        return api.download(url, fallbackFilename, false);
      }
    }
    if (!res.ok) {
      let msg = 'Download failed';
      try {
        const j = await res.json();
        msg = j.error || msg;
      } catch {
        // ignore
      }
      throw new Error(msg);
    }
    const blob = await res.blob();
    const disposition = res.headers.get('content-disposition') || '';
    const match = /filename="?([^"]+)"?/i.exec(disposition);
    const filename = match?.[1] || fallbackFilename;
    const objUrl = URL.createObjectURL(blob);
    try {
      const a = document.createElement('a');
      a.href = objUrl;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
    } finally {
      URL.revokeObjectURL(objUrl);
    }
  },
};
