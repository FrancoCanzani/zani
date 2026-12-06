import { useCallback, useSyncExternalStore } from "react"

function writeStorageKey(siteId: string) {
  return `zani.writeKey.${siteId}`
}

function serverStorageKey(siteId: string) {
  return `zani.serverKey.${siteId}`
}

const listeners = new Set<() => void>()

function emit() {
  for (const listener of listeners) {
    listener()
  }
}

export function rememberWriteKey(siteId: string, writeKey: string) {
  try {
    sessionStorage.setItem(writeStorageKey(siteId), writeKey)
  } catch {
    // Private mode can throw.
  }
  emit()
}

export function readWriteKey(siteId: string) {
  try {
    return sessionStorage.getItem(writeStorageKey(siteId))
  } catch {
    return null
  }
}

export function rememberServerKey(siteId: string, serverKey: string) {
  try {
    sessionStorage.setItem(serverStorageKey(siteId), serverKey)
  } catch {
    // Private mode can throw.
  }
  emit()
}

export function clearServerKey(siteId: string) {
  try {
    sessionStorage.removeItem(serverStorageKey(siteId))
  } catch {
    // Private mode can throw.
  }
  emit()
}

export function readServerKey(siteId: string) {
  try {
    return sessionStorage.getItem(serverStorageKey(siteId))
  } catch {
    return null
  }
}

export function useRememberedWriteKey(siteId: string) {
  const writeKey = useSyncExternalStore(
    (listener) => {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    () => readWriteKey(siteId),
    () => null
  )
  const setWriteKey = useCallback(
    (value: string) => {
      rememberWriteKey(siteId, value)
    },
    [siteId]
  )
  return { writeKey, setWriteKey }
}

export function useRememberedServerKey(siteId: string) {
  const serverKey = useSyncExternalStore(
    (listener) => {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    () => readServerKey(siteId),
    () => null
  )
  const setServerKey = useCallback(
    (value: string | null) => {
      if (value === null) {
        clearServerKey(siteId)
      } else {
        rememberServerKey(siteId, value)
      }
    },
    [siteId]
  )
  return { serverKey, setServerKey }
}
