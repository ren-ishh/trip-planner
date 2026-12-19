import { AppState } from 'react-native';
import { create } from 'zustand';
import { checkHealth } from './api';

type Connection = {
  status: 'Checking' | 'Online' | 'API unavailable';
  checkedAt?: number;
  checking: boolean;
  recovery: number;
};

export const useConnection = create<Connection>(() => ({
  status: 'Checking',
  checking: false,
  recovery: 0,
}));

let inFlight: AbortController | undefined;
export async function refreshConnection() {
  if (inFlight) return;
  const controller = new AbortController();
  inFlight = controller;
  useConnection.setState({ checking: true });
  try {
    await checkHealth(controller.signal);
    if (!controller.signal.aborted) {
      useConnection.setState(({ recovery, status }) => ({
        status: 'Online',
        recovery: recovery + Number(status === 'API unavailable'),
      }));
    }
  } catch {
    if (!controller.signal.aborted) useConnection.setState({ status: 'API unavailable' });
  } finally {
    if (inFlight === controller) {
      inFlight = undefined;
      useConnection.setState({ checking: false, checkedAt: Date.now() });
    }
  }
}

// Navigation should not block on connectivity or spend a request per tap.
export function refreshIfStale() {
  const { checkedAt } = useConnection.getState();
  if (checkedAt === undefined || Date.now() - checkedAt >= 15000) void refreshConnection();
}

// Probe only the lightweight Worker endpoint, never spend place credits on a heartbeat.
export function monitorConnection() {
  let timer: ReturnType<typeof setTimeout>;
  function stop() {
    clearTimeout(timer);
    inFlight?.abort();
    inFlight = undefined;
    useConnection.setState({ checking: false });
  }
  function schedule() {
    clearTimeout(timer);
    if (AppState.currentState === 'active') {
      const delay = useConnection.getState().status === 'Online' ? 60000 : 15000;
      timer = setTimeout(refreshConnection, delay);
    }
  }
  const unsubscribe = useConnection.subscribe(schedule);
  const listener = AppState.addEventListener('change', (state) => {
    if (state === 'active') void refreshConnection();
    else stop();
  });
  void refreshConnection();
  return () => {
    unsubscribe();
    listener.remove();
    stop();
  };
}
