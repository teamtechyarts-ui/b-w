import {NativeModules, DeviceEventEmitter, Platform} from 'react-native';

const {SystemNotification} = NativeModules;

export interface SystemNotificationPayload {
  title: string;
  body: string;
  data?: Record<string, any>;
}

export async function displaySystemNotification(
  title: string,
  body: string,
  data?: Record<string, any>,
): Promise<number | null> {
  if (Platform.OS !== 'android' || !SystemNotification?.displayNotification) {
    return null;
  }
  try {
    return await SystemNotification.displayNotification(title, body, data || {});
  } catch (error) {
    console.warn('[SystemNotification] displayNotification error:', error);
    return null;
  }
}

export async function getInitialSystemNotification(): Promise<Record<string, any> | null> {
  if (Platform.OS !== 'android' || !SystemNotification?.getInitialNotification) {
    return null;
  }
  try {
    return await SystemNotification.getInitialNotification();
  } catch {
    return null;
  }
}

export async function areSystemNotificationsEnabled(): Promise<boolean> {
  if (Platform.OS !== 'android' || !SystemNotification?.areNotificationsEnabled) {
    return true;
  }
  try {
    return await SystemNotification.areNotificationsEnabled();
  } catch {
    return false;
  }
}

export function addSystemNotificationTapListener(
  callback: (data: Record<string, any>) => void,
): () => void {
  if (Platform.OS !== 'android') {
    return () => {};
  }
  const subscription = DeviceEventEmitter.addListener(
    'onSystemNotificationTap',
    callback,
  );
  return () => {
    subscription.remove();
  };
}
