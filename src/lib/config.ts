// Build-time flag. True only in dev when VITE_USE_MOCKS=true; always false in builds.
export const useMocks: boolean = __USE_MOCKS__;

// Inline literal so the production build folds the notice away together with the mock flag.
export const mockNotice: string = __USE_MOCKS__
	? 'Mock mode is active. Nothing is sent to the real API; changes stay in this browser session.'
	: '';
