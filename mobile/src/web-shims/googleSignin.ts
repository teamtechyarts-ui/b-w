export const statusCodes = {
  SIGN_IN_CANCELLED: 'SIGN_IN_CANCELLED',
  IN_PROGRESS: 'IN_PROGRESS',
  PLAY_SERVICES_NOT_AVAILABLE: 'PLAY_SERVICES_NOT_AVAILABLE',
};

export const GoogleSignin = {
  configure: () => {},
  hasPlayServices: async () => true,
  signIn: async () => ({type: 'cancelled' as const, data: null}),
  signOut: async () => null,
};

export const isSuccessResponse = (response: any) => response?.type === 'success';
export const isCancelledResponse = (response: any) => response?.type === 'cancelled';
export const isErrorWithCode = (err: any) => Boolean(err && typeof err.code === 'string');
