// SPA shell: never server-render or prerender pages. The static fallback
// serves index.html for every deep link and the client router renders it.
export const ssr = false;
export const prerender = false;
