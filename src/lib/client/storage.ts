/** Sorteos que este dispositivo recuerda (el código sirve para abrirlos). */
const KEY = 'ai:sorteos';
const CURRENT = 'ai:actual';

export interface SavedSorteo {
  code: string; // normalizado, sin guiones
  nombre: string;
}

export function listSaved(): SavedSorteo[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    return Array.isArray(v)
      ? v.filter((s): s is SavedSorteo => typeof s?.code === 'string' && typeof s?.nombre === 'string')
      : [];
  } catch {
    return [];
  }
}

export function remember(code: string, nombre: string) {
  const rest = listSaved().filter((s) => s.code !== code);
  localStorage.setItem(KEY, JSON.stringify([{ code, nombre }, ...rest].slice(0, 20)));
}

export function forget(code: string) {
  localStorage.setItem(KEY, JSON.stringify(listSaved().filter((s) => s.code !== code)));
}

/** Sorteo abierto en esta pestaña (sobrevive a recargar, no a cerrar la pestaña). */
export const setCurrent = (code: string) => sessionStorage.setItem(CURRENT, code);
export const getCurrent = () => sessionStorage.getItem(CURRENT);
export const clearCurrent = () => sessionStorage.removeItem(CURRENT);
