// Everything the visitor saves stays in this browser's storage. Returns false when the browser refuses to save.
const KEY = 'fingerspell-';
export function load(name, fallback) { try { return JSON.parse(localStorage.getItem(KEY + name)) ?? fallback; } catch { return fallback; } }
export function save(name, value) { try { localStorage.setItem(KEY + name, JSON.stringify(value)); return true; } catch { return false; } }
export function download(name, text, type = 'text/csv') {
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
