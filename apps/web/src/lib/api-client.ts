export interface ApiErrorDetail {
  field: string;
  message: string;
}

export interface ApiErrorEnvelope {
  error: {
    code: string;
    status: number;
    message: string;
    details?: ApiErrorDetail[];
    requestId?: string;
    timestamp?: string;
  };
}

export interface ApiResponseEnvelope<T> {
  data: T;
  meta?: { requestId?: string };
}

export interface PageInfo {
  nextCursor: string | null;
  hasMore: boolean;
  limit: number;
}

export interface PaginatedEnvelope<T> {
  data: T[];
  pageInfo: PageInfo;
  meta?: { requestId?: string };
}

export class ApiClientError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
    public readonly requestId?: string,
    public readonly details?: ApiErrorDetail[],
  ) {
    super(message);
    this.name = 'ApiClientError';
  }
}

const API_BASE = process.env.NEXT_PUBLIC_API_BASE_URL || '/api/v1';

let unauthListener: (() => void) | null = null;
export function setUnauthenticatedListener(fn: (() => void) | null): void {
  unauthListener = fn;
}

function readCookie(name: string): string | null {
  if (typeof document === 'undefined') return null;
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const match = new RegExp(`(?:^|;\\s*)${escaped}=([^;]*)`).exec(document.cookie);
  return match?.[1] ? decodeURIComponent(match[1]) : null;
}

const MUTATING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

// Single-flight refresh promise so concurrent 401s trigger only ONE /auth/refresh call.
let refreshInFlight: Promise<boolean> | null = null;

async function attemptSessionRefresh(): Promise<boolean> {
  if (refreshInFlight) return refreshInFlight;

  refreshInFlight = (async () => {
    try {
      const headers: Record<string, string> = {};
      const csrf = readCookie('lt_csrf');
      if (csrf) headers['X-CSRF-Token'] = csrf;

      const res = await fetch(`${API_BASE}/auth/refresh`, {
        method: 'POST',
        credentials: 'include',
        headers,
      });
      return res.ok;
    } catch {
      return false;
    } finally {
      refreshInFlight = null;
    }
  })();

  return refreshInFlight;
}

export interface RequestOptions extends Omit<RequestInit, 'body'> {
  body?: unknown;
  skipRefresh?: boolean;
}

function buildUrl(path: string): string {
  return `${API_BASE}${path.startsWith('/') ? path : `/${path}`}`;
}

async function rawRequest(path: string, options: RequestOptions = {}): Promise<Response> {
  const method = (options.method ?? 'GET').toUpperCase();
  const headers: Record<string, string> = {
    Accept: 'application/json',
    ...((options.headers as Record<string, string> | undefined) ?? {}),
  };

  let body: BodyInit | undefined;
  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
    body = JSON.stringify(options.body);
  }

  if (MUTATING_METHODS.has(method)) {
    const csrf = readCookie('lt_csrf');
    if (csrf) headers['X-CSRF-Token'] = csrf;
  }

  const doFetch = () =>
    fetch(buildUrl(path), {
      ...options,
      method,
      headers,
      body,
      credentials: 'include',
    });

  let res: Response;
  try {
    res = await doFetch();
  } catch {
    throw new ApiClientError(
      0,
      'NETWORK_ERROR',
      'Unable to reach the API server. Please ensure the backend is running and try again.',
    );
  }

  // Single-flight transparent refresh on expired access cookie
  if (
    res.status === 401 &&
    !options.skipRefresh &&
    !path.startsWith('/auth/login') &&
    !path.startsWith('/auth/register') &&
    !path.startsWith('/auth/refresh')
  ) {
    const refreshed = await attemptSessionRefresh();
    if (refreshed) {
      // Refresh cookie updated lt_csrf too — re-attach fresh CSRF token on retry!
      if (MUTATING_METHODS.has(method)) {
        const csrf = readCookie('lt_csrf');
        if (csrf) headers['X-CSRF-Token'] = csrf;
      }
      try {
        res = await doFetch();
      } catch {
        throw new ApiClientError(
          0,
          'NETWORK_ERROR',
          'Unable to reach the API server. Please ensure the backend is running and try again.',
        );
      }
    } else {
      unauthListener?.();
    }
  }

  return res;
}

async function parseError(res: Response): Promise<ApiClientError> {
  try {
    const json = (await res.json()) as Partial<ApiErrorEnvelope>;
    if (json.error) {
      return new ApiClientError(
        json.error.status ?? res.status,
        json.error.code ?? 'API_ERROR',
        json.error.message ?? `Request failed (${res.status})`,
        json.error.requestId,
        json.error.details,
      );
    }
  } catch {
    // Non-JSON error response (e.g., proxy 502)
  }
  return new ApiClientError(
    res.status,
    res.status >= 500 ? 'SERVER_ERROR' : 'API_ERROR',
    res.status === 502 || res.status === 503
      ? 'API service is currently unavailable. Please start the backend server and retry.'
      : `Request failed with status ${res.status}.`,
  );
}

export async function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const res = await rawRequest(path, options);
  if (!res.ok) throw await parseError(res);
  if (res.status === 204) return undefined as T;
  const json = (await res.json()) as ApiResponseEnvelope<T>;
  return json.data;
}

export async function apiPaginated<T>(
  path: string,
  options: RequestOptions = {},
): Promise<{ data: T[]; pageInfo: PageInfo }> {
  const res = await rawRequest(path, options);
  if (!res.ok) throw await parseError(res);
  const json = (await res.json()) as PaginatedEnvelope<T>;
  return { data: json.data, pageInfo: json.pageInfo };
}

export function buildQuery(params: Record<string, string | number | boolean | undefined | null>): string {
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && v !== '') {
      qs.set(k, String(v));
    }
  }
  const s = qs.toString();
  return s ? `?${s}` : '';
}

export function getApiErrorMessage(err: unknown): string {
  if (err instanceof ApiClientError) return err.message;
  if (err instanceof Error) return err.message;
  return 'Something went wrong. Please try again.';
}

export function getApiErrorRequestId(err: unknown): string | undefined {
  return err instanceof ApiClientError ? err.requestId : undefined;
}
