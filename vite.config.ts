import { sveltekit } from '@sveltejs/kit/vite';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'vite';
import inspect from 'vite-plugin-inspect';
import { visualizer } from 'rollup-plugin-visualizer';

export default defineConfig(({ command, mode }) => ({
	plugins: [
		sveltekit(),
		tailwindcss(),
		// Inspection tool for debugging Vite/Svelte transforms - dev only
		command === 'serve' && inspect(),
		// Bundle analysis tool, active only during 'bun run build:analyze'
		mode === 'analyze' && visualizer({
			emitFile: true,
			filename: 'stats.html'
		})
	],
	server: {
		port: 3000,
		host: true
	}
}));
