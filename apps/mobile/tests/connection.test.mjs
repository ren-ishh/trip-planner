import { afterEach, expect, test, vi } from 'vitest';
import { getApiBaseUrl } from '../src/services/api';
import {
  refreshConnection,
  refreshIfStale,
  useConnection,
  monitorConnection,
} from '../src/services/connection';

const listeners = vi.hoisted(() => new Set());
vi.mock('react-native', () => ({
  AppState: {
    currentState: 'active',
    addEventListener(_, listen) {
      listeners.add(listen);
      return { remove: () => listeners.delete(listen) };
    },
  },
}));

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  useConnection.setState(useConnection.getInitialState(), true);
});

test('standalone previews ignore accidental emulator, local and invalid server URLs', () => {
  for (const host of ['http://10.0.2.2:5173', 'https://localhost:5173', 'invalid', '']) {
    vi.stubEnv('EXPO_PUBLIC_API_URL', host);
    expect(getApiBaseUrl()).toBe('https://api.renish474.workers.dev');
  }
  vi.stubEnv('EXPO_PUBLIC_API_URL', 'https://preview.example.com/');
  expect(getApiBaseUrl()).toBe('https://preview.example.com');
});

test('a 200 captive portal or invalid payload is not online, only recovery triggers a retry', async () => {
  const fetch = vi
    .fn()
    .mockResolvedValueOnce(new Response('<html>sign in</html>'))
    .mockResolvedValueOnce(Response.json({ ok: false }))
    .mockImplementation(() => Promise.resolve(Response.json({ ok: true })));
  vi.stubGlobal('fetch', fetch);
  await refreshConnection();
  expect(useConnection.getState().status).toBe('API unavailable');
  await refreshConnection();
  expect(useConnection.getState().recovery).toBe(0);
  await Promise.all([refreshConnection(), refreshConnection()]);
  await refreshConnection();
  expect(fetch).toHaveBeenCalledTimes(4);
  expect(useConnection.getState()).toMatchObject({ status: 'Online', recovery: 1 });
});

test('disconnected devices retry health automatically and stop when unmounted', async () => {
  vi.useFakeTimers();
  const fetch = vi
    .fn()
    .mockRejectedValueOnce(new TypeError('Network request failed'))
    .mockResolvedValueOnce(Response.json({ ok: true }));
  vi.stubGlobal('fetch', fetch);
  const stop = monitorConnection();
  await vi.advanceTimersByTimeAsync(100);
  expect(useConnection.getState().status).toBe('API unavailable');
  await vi.advanceTimersByTimeAsync(15000);
  expect(useConnection.getState().status).toBe('Online');
  stop();
  await vi.advanceTimersByTimeAsync(120000);
  expect(fetch).toHaveBeenCalledTimes(2);
  expect(listeners.size).toBe(0);
});

test('tab changes recheck a stale connection once and recover after airplane mode', async () => {
  vi.useFakeTimers();
  const fetch = vi
    .fn()
    .mockResolvedValueOnce(Response.json({ ok: true }))
    .mockRejectedValueOnce(new TypeError('Network request failed'))
    .mockResolvedValueOnce(Response.json({ ok: true }));
  vi.stubGlobal('fetch', fetch);
  await refreshConnection();
  refreshIfStale();
  expect(fetch).toHaveBeenCalledTimes(1);
  await vi.advanceTimersByTimeAsync(15000);
  refreshIfStale();
  refreshIfStale();
  await vi.advanceTimersByTimeAsync(1);
  expect(fetch).toHaveBeenCalledTimes(2);
  expect(useConnection.getState().status).toBe('API unavailable');
  await refreshConnection();
  expect(useConnection.getState()).toMatchObject({ status: 'Online', recovery: 1 });
});
