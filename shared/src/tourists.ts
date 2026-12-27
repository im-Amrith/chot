import type { Tourist, TouristId } from './types'
import { vi } from './vi'

/**
 * SERVER ONLY. Contains the hidden budgets, so it is exported as
 * `@chot/shared/tourists` and not from the index. Never import it in client/.
 */
export const TOURISTS: Record<TouristId, Tourist> = {
  backpacker: {
    id: 'backpacker',
    name: 'Max',
    personality: `Ludicrously stingy, proud of it. Calculates everything in bowls of ${vi.pho}.`,
    likes: 'Bundles, a clear reason for the price',
    hates: 'Vague prices, pressure',
    budget: 9,
    item: { name: `Conical hat (${vi.conicalHat})`, cost: 2 },
  },
  grandpa: {
    id: 'grandpa',
    name: 'Walter',
    personality: 'Sweet, easily confused, wanders into stories about his late cat, Kevin.',
    likes: 'Patience, simple explanations, kindness',
    hates: 'Being rushed, jargon',
    budget: 16,
    item: { name: 'Lacquer box', cost: 5 },
  },
  influencer: {
    id: 'influencer',
    name: 'Bella',
    personality: 'Wants everything free "for exposure" to her 312 followers.',
    likes: 'Flattery plus a concrete benefit',
    hates: 'Being told no without an alternative',
    budget: 14,
    item: { name: 'Silk scarf', cost: 4 },
  },
}
