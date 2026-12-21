import { defineEnvVars } from '@sveltejs/kit/env';
import { siteFaviconUrl } from '../site.config';

export const variables = defineEnvVars({
	PUBLIC_FAVICON_URL: {
		public: true,
		static: true,
		description: 'Browser tab icon URL, used by src/app.html.',
		schema: (value) => value?.trim() || siteFaviconUrl
	}
});
