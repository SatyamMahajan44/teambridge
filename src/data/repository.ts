import type { DemoState } from '../types'
import { createSeedState } from './seed'
import { clearState, loadState, saveState } from './storage'

/**
 * The only way the UI loads and persists application data.
 *
 * The prototype implements this with localStorage. A real pilot can provide an
 * implementation that talks to an API (the methods may become async then)
 * without changes to pages or components, which only use the state provider.
 */
export interface DemoRepository {
  /** Loads saved data, falling back to fresh demo data if nothing valid is saved. */
  load(): DemoState
  /** Persists the data. Returns false if persistence is unavailable. */
  save(state: DemoState): boolean
  /** Deletes saved data and returns fresh demo data. */
  reset(): DemoState
}

export const localRepository: DemoRepository = {
  load: () => loadState(),
  save: (state) => saveState(state),
  reset: () => {
    clearState()
    return createSeedState()
  },
}
