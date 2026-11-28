import type { AuthUser } from "@/types/auth";

const ACCESS_TOKEN_KEY = "atelier_access_token";
const AUTH_USER_KEY = "atelier_auth_user";
const AUTH_CHANGE_EVENT = "atelier-auth-change";

export function setAuthSession(accessToken: string, user: AuthUser): void {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(ACCESS_TOKEN_KEY, accessToken);
  window.localStorage.setItem(AUTH_USER_KEY, JSON.stringify(user));
  window.dispatchEvent(new Event(AUTH_CHANGE_EVENT));
}

export function getAccessToken(): string | null {
  if (typeof window === "undefined") return null;
  return window.localStorage.getItem(ACCESS_TOKEN_KEY);
}

export function getStoredUser(): AuthUser | null {
  if (typeof window === "undefined") return null;
  const raw = window.localStorage.getItem(AUTH_USER_KEY);
  if (!raw) return null;

  try {
    return JSON.parse(raw) as AuthUser;
  } catch {
    return null;
  }
}

export function clearAuthSession(): void {
  if (typeof window === "undefined") return;
  window.localStorage.removeItem(ACCESS_TOKEN_KEY);
  window.localStorage.removeItem(AUTH_USER_KEY);
  window.dispatchEvent(new Event(AUTH_CHANGE_EVENT));
}

export function subscribeToAuthChange(callback: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  window.addEventListener("storage", callback);
  window.addEventListener(AUTH_CHANGE_EVENT, callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener(AUTH_CHANGE_EVENT, callback);
  };
}

export function getAuthSessionSnapshot(): string | null {
  const token = getAccessToken();
  const user = getStoredUser();
  if (!token || !user) return null;
  return JSON.stringify(user);
}

export function getServerAuthSessionSnapshot(): string | null {
  return null;
}

export function getCustomerSession(): { token: string; user: AuthUser } | null {
  const token = getAccessToken();
  const user = getStoredUser();
  if (!token || !user || user.role !== "customer") {
    return null;
  }
  return { token, user };
}

export function getAdminSession(): { token: string; user: AuthUser } | null {
  const token = getAccessToken();
  const user = getStoredUser();
  if (!token || !user || user.role !== "admin") {
    return null;
  }
  return { token, user };
}

export function getAdminSessionSnapshot(): string | null {
  const session = getAdminSession();
  if (!session) return null;
  return JSON.stringify(session.user);
}
