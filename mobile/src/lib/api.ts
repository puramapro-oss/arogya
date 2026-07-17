/**
 * AROGYA mobile — API client helpers.
 * Calls Next.js API routes with Bearer auth from zustand session.
 */
import { useAuthStore } from "@/store/auth-store";

const API_BASE =
  process.env.EXPO_PUBLIC_API_BASE_URL ?? "https://arogya.purama.dev";

export class APIError extends Error {
  code?: string;
  status: number;

  constructor(message: string, status: number, code?: string) {
    super(message);
    this.status = status;
    this.code = code;
    this.name = "APIError";
  }
}

export async function apiFetch<T = unknown>(
  path: string,
  options?: {
    method?: "GET" | "POST" | "PATCH" | "DELETE";
    body?: Record<string, unknown>;
  }
): Promise<T> {
  const session = useAuthStore.getState().session;
  const token = session?.access_token;

  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  if (token) headers.Authorization = `Bearer ${token}`;

  const res = await fetch(`${API_BASE}${path}`, {
    method: options?.method ?? "GET",
    headers,
    body: options?.body ? JSON.stringify(options.body) : undefined,
  });

  const json = await res.json();
  if (!res.ok) {
    throw new APIError(json.error ?? `Erreur ${res.status}`, res.status, json.code);
  }
  return json as T;
}
