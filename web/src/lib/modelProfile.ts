import { useSyncExternalStore } from 'react'

// The profile the user picked for the Tanya tab (a key from models.yaml, e.g. "alt").
// null means "use the server default". Kept in localStorage so a reload keeps the choice.
const KEY = 'otakmini_profile_v1'
const listeners = new Set<() => void>()

function read(): string | null {
  try {
    return window.localStorage.getItem(KEY)
  } catch {
    return null
  }
}

export function setChosenProfile(id: string | null): void {
  try {
    if (id) window.localStorage.setItem(KEY, id)
    else window.localStorage.removeItem(KEY)
  } catch {
    // storage blocked: the choice only lasts until reload
  }
  listeners.forEach((l) => l())
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function useChosenProfile(): string | null {
  return useSyncExternalStore(subscribe, read, () => null)
}
