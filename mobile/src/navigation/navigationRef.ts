import {createNavigationContainerRef} from '@react-navigation/native';
import type {RootStackParamList} from './types';

export const navigationRef = createNavigationContainerRef<RootStackParamList>();

let pendingNavigation: (() => void) | null = null;

export function navigateSafely<RouteName extends keyof RootStackParamList>(
  name: RouteName,
  params?: RootStackParamList[RouteName],
): void {
  const perform = () => {
    try {
      if (navigationRef.isReady()) {
        (navigationRef.navigate as any)(name, params);
      }
    } catch (err) {
      console.warn(`[navigateSafely] Route '${String(name)}' not available in active navigator:`, err);
    }
  };

  if (navigationRef.isReady()) {
    perform();
  } else {
    pendingNavigation = perform;
  }
}

export function goBackSafely(fallback?: () => void): void {
  try {
    if (navigationRef.isReady() && navigationRef.canGoBack()) {
      navigationRef.goBack();
    } else if (fallback) {
      fallback();
    }
  } catch (err) {
    console.warn('[goBackSafely] Go back failed:', err);
    if (fallback) fallback();
  }
}

export function flushPendingNavigation(): void {
  if (pendingNavigation && navigationRef.isReady()) {
    const action = pendingNavigation;
    pendingNavigation = null;
    action();
  }
}
