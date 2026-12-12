// Resolves one normalized backend API base for local and deployed builds.
export function getApiBase() {
  const configuredUrl = (
    import.meta.env.VITE_API_URL?.trim() || "http://localhost:8000/api"
  ).replace(/\/+$/, "");
  return configuredUrl.endsWith("/api")
    ? configuredUrl
    : `${configuredUrl}/api`;
}

export function apiFetch(url, options = {}) {
  const headers = new Headers(options.headers);
  headers.set("X-Convene-Request", "1");
  return fetch(url, { ...options, headers, credentials: "include" });
}

export async function signOut() {
  try {
    const result = await apiFetch(getApiBase() + "/auth/logout", {
      method: "POST",
    });
    if (result.ok || result.status === 401 || result.status === 404)
      return true;
  } catch {
    // Keep the session visible if revocation could not be confirmed.
  }
  window.alert("Sign out failed. Please reconnect and try again.");
  return false;
}
