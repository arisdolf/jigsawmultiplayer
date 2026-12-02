import { describe, expect, it } from 'vitest'
import { createPersistenceAdapter } from '../src/shared/services/persistenceAdapter.js'

function memoryStorage() {
  const values = new Map()
  return {
    getItem: (key) => values.get(key) ?? null,
    removeItem: (key) => values.delete(key),
    setItem: (key, value) => values.set(key, String(value)),
  }
}

describe('persistence adapter', () => {
  it('selects the configured remote or local persistence operation', async () => {
    const storage = memoryStorage()
    const remote = createPersistenceAdapter({ isRemote: () => true, storage })
    const local = createPersistenceAdapter({ isRemote: () => false, storage })

    expect(remote.run({ remote: () => 'cloud', local: () => 'browser' })).toBe('cloud')
    expect(local.run({ remote: () => 'cloud', local: () => 'browser' })).toBe('browser')
  })

  it('exposes browser storage through the adapter', () => {
    const adapter = createPersistenceAdapter({ isRemote: () => false, storage: memoryStorage() })

    adapter.setItem('level-library', '{"one":1}')
    expect(adapter.getItem('level-library')).toBe('{"one":1}')
    adapter.removeItem('level-library')
    expect(adapter.getItem('level-library')).toBeNull()
  })
})
