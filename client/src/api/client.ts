import axios, { AxiosError } from "axios";
import { useAuth } from "@/store/auth";

export const api = axios.create({
  baseURL: "/api",
  withCredentials: true,
});

// Attach access token.
api.interceptors.request.use((config) => {
  const token = useAuth.getState().accessToken;
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

// On 401, try a one-shot refresh then replay.
let refreshing: Promise<string | null> | null = null;

api.interceptors.response.use(
  (res) => res,
  async (error: AxiosError) => {
    const original = error.config as (typeof error.config & { _retry?: boolean });
    if (
      error.response?.status === 401 &&
      original &&
      !original._retry &&
      !original.url?.includes("/auth/")
    ) {
      original._retry = true;
      refreshing ??= refreshAccessToken();
      const token = await refreshing;
      refreshing = null;
      if (token) {
        original.headers = original.headers ?? {};
        original.headers.Authorization = `Bearer ${token}`;
        return api(original);
      }
    }
    return Promise.reject(error);
  }
);

async function refreshAccessToken(): Promise<string | null> {
  try {
    const res = await axios.post("/api/auth/refresh", null, { withCredentials: true });
    const { accessToken, user } = res.data;
    useAuth.getState().setAuth(accessToken, user);
    return accessToken;
  } catch {
    useAuth.getState().clear();
    return null;
  }
}

/** Pull an error message out of an axios error. */
export function errMessage(e: unknown): string {
  if (axios.isAxiosError(e)) {
    return (e.response?.data as { error?: string })?.error ?? e.message;
  }
  return e instanceof Error ? e.message : "Unknown error";
}
