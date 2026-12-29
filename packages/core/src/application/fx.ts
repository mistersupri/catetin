import type { Deps } from './ports.js';

export function fxUseCases(d: Deps) {
  return {
    /** Exchange rates for the converter and the header ticker. `rates` is null when no source can be reached. */
    async rates() {
      return { rates: (await d.fx?.rates().catch(() => null)) ?? null };
    },
  };
}
