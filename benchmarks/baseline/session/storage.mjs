import { decodeTodos } from './state.mjs';

export const storageKind = 'sessionStorage';
export const storageKey = 'standalone-todo-v1';

export function loadTodos(host = globalThis) {
  return decodeTodos(host[storageKind].getItem(storageKey));
}

export function saveTodos(todos, host = globalThis) {
  host[storageKind].setItem(storageKey, JSON.stringify(todos));
}
