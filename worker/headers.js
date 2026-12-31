// xterm.js sets the size and the colors of the terminal with inline styles, so `style-src` allows them. Scripts stay strict.
export const PLAYGROUND_HEADERS = {
  "Cross-Origin-Opener-Policy": "same-origin",
  "Cross-Origin-Embedder-Policy": "require-corp",
  "Cross-Origin-Resource-Policy": "same-origin",
  "Content-Security-Policy":
    "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self'; worker-src 'self' blob:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'",
  "Referrer-Policy": "no-referrer",
  "X-Content-Type-Options": "nosniff",
};

export function applyPlaygroundHeaders(headers) {
  for (const [name, value] of Object.entries(PLAYGROUND_HEADERS)) {
    headers.set(name, value);
  }
  return headers;
}
