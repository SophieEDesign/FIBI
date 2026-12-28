import { vi } from 'vitest'

/** Minimal window and document stubs for node tests of client storage helpers. */
export function stubBrowser(hostname = 'www.fibi.world') {
  const storage = new Map<string, string>()
  const cookies = new Map<string, string>()
  const cookieWrites: string[] = []
  const events = new EventTarget()

  const win = {
    location: { hostname },
    localStorage: {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => void storage.set(key, String(value)),
      removeItem: (key: string) => void storage.delete(key),
    },
    addEventListener: events.addEventListener.bind(events),
    removeEventListener: events.removeEventListener.bind(events),
    dispatchEvent: events.dispatchEvent.bind(events),
  }

  const doc = {
    get cookie() {
      return [...cookies].map(([name, value]) => `${name}=${value}`).join('; ')
    },
    set cookie(raw: string) {
      cookieWrites.push(raw)
      const [pair] = raw.split(';')
      const index = pair.indexOf('=')
      const name = pair.slice(0, index).trim()
      const value = pair.slice(index + 1)
      if (/max-age=0/i.test(raw)) cookies.delete(name)
      else cookies.set(name, value)
    },
  }

  vi.stubGlobal('window', win)
  vi.stubGlobal('document', doc)
  return { storage, cookies, cookieWrites }
}
