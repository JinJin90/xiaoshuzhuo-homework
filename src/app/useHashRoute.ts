import { useSyncExternalStore } from 'react';

import { parseDateKey } from '../domain/date';

export type AppRoute =
  | { page: 'today' }
  | { page: 'history'; dateKey: string | null };

function isValidDateKey(value: string): boolean {
  try {
    parseDateKey(value);
    return true;
  } catch {
    return false;
  }
}

export function parseHashRoute(hash: string): AppRoute {
  const routePath = hash.replace(/^#\/?/, '').replace(/\/+$/, '');

  if (routePath === 'history') {
    return { page: 'history', dateKey: null };
  }

  if (routePath.startsWith('history/')) {
    const dateKey = decodeURIComponent(routePath.slice('history/'.length));
    return {
      page: 'history',
      dateKey: isValidDateKey(dateKey) ? dateKey : null,
    };
  }

  return { page: 'today' };
}

function subscribeToHashChange(onStoreChange: () => void): () => void {
  window.addEventListener('hashchange', onStoreChange);
  return () => window.removeEventListener('hashchange', onStoreChange);
}

function getHashSnapshot(): string {
  return window.location.hash;
}

export function useHashRoute(): AppRoute {
  const hash = useSyncExternalStore(subscribeToHashChange, getHashSnapshot);
  return parseHashRoute(hash);
}

