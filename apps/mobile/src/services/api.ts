import * as Shared from '@trip/shared';
import { z } from 'zod';

/**
 * Thin fetch wrapper for the Trip Planner API. Every response is validated
 * with the shared Zod schemas before it reaches the app.
 *
 * Base URL comes from EXPO_PUBLIC_API_URL (.env, gitignored). No secrets are
 * shipped in the app bundle.
 */
const DEFAULT_API_URL = 'https://api.renish474.workers.dev';
const DEFAULT_TIMEOUT_MS = 12_000;

// There is no Health schema in shared. The worker returns exactly { ok: true }.
const health = z.object({ ok: z.literal(true) });
export const checkHealth = (signal?: AbortSignal) =>
  apiGet('/health', health, undefined, { signal, timeoutMs: 8000 });

export type ApiParams = Record<string, string | number | undefined | null>;

export class ApiRequestError extends Error {
  readonly code: string;
  readonly status?: number;

  constructor(code: string, message: string, status?: number) {
    super(message);
    this.name = 'ApiRequestError';
    this.code = code;
    this.status = status;
  }
}

export function getApiBaseUrl(): string {
  const configured = process.env.EXPO_PUBLIC_API_URL?.trim();
  if (!configured) return DEFAULT_API_URL;
  // A developer's local Worker must never become the API for a standalone build.
  try {
    const url = new URL(configured);
    const dev = typeof __DEV__ !== 'undefined' && __DEV__;
    if (
      !dev &&
      (url.protocol !== 'https:' ||
        /^(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|\[::1\])/.test(url.hostname))
    ) {
      return DEFAULT_API_URL;
    }
    return configured.replace(/\/+$/, '');
  } catch {
    return DEFAULT_API_URL;
  }
}

export function buildUrl(path: string, params?: ApiParams): string {
  const query = params
    ? Object.entries(params)
        .filter(([, value]) => value !== undefined && value !== null && value !== '')
        .map(([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(String(value))}`)
        .join('&')
    : '';

  const base = `${getApiBaseUrl()}${path.startsWith('/') ? path : `/${path}`}`;
  return query ? `${base}?${query}` : base;
}

export function photoUrl(ref: string | null | undefined, width = 400): string | null {
  if (!ref) return null;
  return buildUrl('/places/photo', { ref, w: width });
}

export function isAbortError(error: unknown): boolean {
  return (
    error instanceof Error &&
    (error.name === 'AbortError' ||
      error.name === 'CanceledError' ||
      error.name === 'CancelledError')
  );
}

export type ApiRequestOptions = {
  signal?: AbortSignal;
  timeoutMs?: number;
};

export async function apiGet<T>(
  path: string,
  schema: z.ZodType<T>,
  params?: ApiParams,
  options: ApiRequestOptions = {}
): Promise<T> {
  const url = buildUrl(path, params);
  const payload = await fetchJson(url, options.signal, options.timeoutMs);

  const parsed = schema.safeParse(payload);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    const detail = issue
      ? `${issue.path.join('.') || 'body'}: ${issue.message}`
      : 'invalid payload';
    throw new ApiRequestError(
      'invalid_response',
      `The server returned an unexpected response (${detail}).`
    );
  }
  return parsed.data;
}

async function fetchJson(
  url: string,
  externalSignal?: AbortSignal,
  timeoutMs: number = DEFAULT_TIMEOUT_MS
): Promise<unknown> {
  const controller = new AbortController();
  const abort = () => controller.abort();

  if (externalSignal) {
    if (externalSignal.aborted) controller.abort();
    else externalSignal.addEventListener('abort', abort);
  }
  const timeout = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(url, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });

    const body: unknown = await response.json().catch(() => null);

    if (!response.ok) {
      const parsed = Shared.ApiError.safeParse(body);
      if (parsed.success) {
        throw new ApiRequestError(
          parsed.data.error.code,
          parsed.data.error.message,
          response.status
        );
      }
      throw new ApiRequestError(
        'http_error',
        `Request failed with status ${response.status}.`,
        response.status
      );
    }

    return body;
  } catch (error) {
    if (isAbortError(error) || controller.signal.aborted) {
      // Caller cancelled (screen unmounted, new query) - let react-query ignore it.
      if (externalSignal?.aborted) throw error;
      throw new ApiRequestError('timeout', 'The server took too long to respond. Try again.');
    }
    if (error instanceof ApiRequestError) throw error;
    throw new ApiRequestError(
      'network_error',
      "Can't reach the Trip Planner API. Check your connection and try again."
    );
  } finally {
    clearTimeout(timeout);
    externalSignal?.removeEventListener('abort', abort);
  }
}
