// Resolves one normalized backend API base for local and deployed builds.
export function getApiBase() {
  const configuredUrl = (
    import.meta.env.VITE_API_URL?.trim() || "http://localhost:8000/api"
  ).replace(/\/+$/, "");
  return configuredUrl.endsWith("/api")
    ? configuredUrl
    : `${configuredUrl}/api`;
}

export async function apiFetch(url, options = {}) {
  const headers = new Headers(options.headers);
  headers.set("X-Convene-Request", "1");
  const response = await fetch(url, {
    ...options,
    headers,
    credentials: "include",
  });
  if (
    response.status === 401 &&
    !/\/auth\/(login|register|me|logout)$/.test(url)
  ) {
    const data = await response
      .clone()
      .json()
      .catch(() => ({}));
    if (data.code === "SESSION_ENDED")
      window.dispatchEvent(new Event("convene:session-ended"));
  }
  return response;
}

export async function signOut(everywhere = false) {
  try {
    const result = await apiFetch(getApiBase() + "/auth/logout", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ everywhere }),
    });
    if (result.ok || result.status === 401 || result.status === 404)
      return true;
  } catch {
    // Keep the session visible if revocation could not be confirmed.
  }
  window.alert("Sign out failed. Please reconnect and try again.");
  return false;
}
