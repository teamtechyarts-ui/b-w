/* global jest */
// @ts-ignore
global.IS_REACT_ACT_ENVIRONMENT = true;
jest.setTimeout(15000);
jest.mock('react-native-config', () => ({}));
jest.mock('react-native-safe-area-context', () => {
  const React = require('react');
  const defaultInsets = { top: 0, bottom: 0, left: 0, right: 0 };
  const defaultFrame = { x: 0, y: 0, width: 375, height: 812 };
  const SafeAreaInsetsContext = React.createContext(defaultInsets);
  const SafeAreaFrameContext = React.createContext(defaultFrame);
  return {
    SafeAreaProvider: ({ children }: any) =>
      React.createElement(
        SafeAreaInsetsContext.Provider,
        { value: defaultInsets },
        React.createElement(
          SafeAreaFrameContext.Provider,
          { value: defaultFrame },
          children
        )
      ),
    SafeAreaView: ({ children, style }: any) => React.createElement('View', { style }, children),
    useSafeAreaInsets: () => defaultInsets,
    useSafeAreaFrame: () => defaultFrame,
    SafeAreaInsetsContext,
    SafeAreaFrameContext,
    initialWindowMetrics: { insets: defaultInsets, frame: defaultFrame },
  };
});

jest.mock('@react-native-firebase/messaging', () => {
  const getInitialNotification = jest.fn().mockResolvedValue(null);
  const onNotificationOpenedApp = jest.fn().mockReturnValue(() => {});
  const onMessage = jest.fn().mockReturnValue(() => {});
  const onTokenRefresh = jest.fn().mockReturnValue(() => {});
  const requestPermission = jest.fn().mockResolvedValue(1);
  const getToken = jest.fn().mockResolvedValue('mock-fcm-token');
  const setBackgroundMessageHandler = jest.fn();
  const getMessaging = jest.fn().mockReturnValue({});

  return {
    getMessaging,
    getInitialNotification,
    onNotificationOpenedApp,
    onMessage,
    onTokenRefresh,
    requestPermission,
    getToken,
    setBackgroundMessageHandler,
    AuthorizationStatus: {
      NOT_DETERMINED: -1,
      DENIED: 0,
      AUTHORIZED: 1,
      PROVISIONAL: 2,
    },
  };
});

jest.mock('@react-native-google-signin/google-signin', () => ({
  statusCodes: {
    SIGN_IN_CANCELLED: 'SIGN_IN_CANCELLED',
    IN_PROGRESS: 'IN_PROGRESS',
    PLAY_SERVICES_NOT_AVAILABLE: 'PLAY_SERVICES_NOT_AVAILABLE',
  },
  GoogleSignin: {
    configure: jest.fn(),
    hasPlayServices: jest.fn().mockResolvedValue(true),
    signIn: jest.fn().mockResolvedValue({ type: 'cancelled', data: null }),
    signOut: jest.fn().mockResolvedValue(null),
  },
  isSuccessResponse: (res: any) => res?.type === 'success',
  isCancelledResponse: (res: any) => res?.type === 'cancelled',
  isErrorWithCode: (err: any) => Boolean(err && typeof err.code === 'string'),
}));

jest.mock('react-native-image-picker', () => ({
  launchCamera: jest.fn().mockResolvedValue({ didCancel: true }),
  launchImageLibrary: jest.fn().mockResolvedValue({ didCancel: true }),
}));


