import adapter from '@sveltejs/adapter-static';
import { sveltekit } from '@sveltejs/kit/vite';
import { vitePreprocess } from '@sveltejs/vite-plugin-svelte';
import { defineConfig, loadEnv } from 'vite';
import { fileURLToPath } from 'node:url';

const stylesDir = fileURLToPath(new URL('./src/lib/styles', import.meta.url));
const defaultApiTarget = 'https://pizzason.stumburs.id.lv';

export default defineConfig(({ mode }) => {
	const env = loadEnv(mode, process.cwd(), '');
	const apiTarget = env.API_TARGET?.trim() || defaultApiTarget;
	// Mocks are development-only so production builds never contain fixtures.
	const useMocks = mode === 'development' && env.VITE_USE_MOCKS === 'true';

	const proxy = {
		'/api': {
			target: apiTarget,
			changeOrigin: true,
			secure: true,
			ws: false,
			// Keep long-lived SSE streams open while the bot sends keepalives.
			timeout: 0,
			proxyTimeout: 0
		}
	};

	return {
		plugins: [
			sveltekit({
				adapter: adapter({ fallback: 'index.html' }),
				preprocess: vitePreprocess(),
				compilerOptions: {
					// Force runes mode for the project, except for libraries.
					runes: ({ filename }) =>
						filename.split(/[/\\]/).includes('node_modules') ? undefined : true
				}
			})
		],
		define: {
			__USE_MOCKS__: JSON.stringify(useMocks)
		},
		css: {
			preprocessorOptions: {
				scss: {
					loadPaths: [stylesDir]
				}
			}
		},
		server: {
			proxy
		},
		preview: {
			proxy
		}
	};
});
