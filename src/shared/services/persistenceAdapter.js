import { firebaseReady } from './firebase'

export function createPersistenceAdapter({ isRemote = () => firebaseReady, storage = () => globalThis.localStorage } = {}) {
  const getStorage = () => (typeof storage === 'function' ? storage() : storage)

  return {
    get isRemote() {
      return Boolean(isRemote())
    },
    run({ remote, local }) {
      return isRemote() ? remote() : local()
    },
    getItem(key) {
      return getStorage().getItem(key)
    },
    setItem(key, value) {
      return getStorage().setItem(key, value)
    },
    removeItem(key) {
      return getStorage().removeItem(key)
    },
  }
}

export const persistence = createPersistenceAdapter()
