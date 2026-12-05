'use client';

import { useMemo, useState } from 'react';
import { BountyCard, type BountyCardData, type MoneyContext } from './bounty-card';

const filters = [
  { label: 'All', value: 'ALL' },
  { label: 'Coding', value: 'CODING' },
  { label: 'Design', value: 'DESIGN' },
  { label: 'Docs', value: 'DOCS' },
  { label: 'Bug fix', value: 'BUG_FIX' },
];

export function BountyBrowser({ bounties, money }: { bounties: BountyCardData[]; money?: MoneyContext }) {
  const [category, setCategory] = useState('ALL');
  const filtered = useMemo(
    () => (category === 'ALL' ? bounties : bounties.filter((bounty) => bounty.category === category)),
    [bounties, category],
  );

  return (
    <>
      <div className="mb-6 flex flex-wrap gap-2" aria-label="Filter bounties by category">
        {filters.map((filter) => (
          <button
            key={filter.value}
            type="button"
            onClick={() => setCategory(filter.value)}
            aria-pressed={category === filter.value}
            className="rounded-full border px-4 py-2 text-sm"
            style={{
              borderColor: category === filter.value ? 'var(--text)' : 'var(--line)',
              background: category === filter.value ? 'var(--text)' : 'var(--surface)',
              color: category === filter.value ? 'var(--bg)' : 'var(--muted)',
            }}
          >
            {filter.label}
          </button>
        ))}
      </div>

      {filtered.length ? (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {filtered.map((bounty) => (
            <BountyCard key={bounty.id} bounty={bounty} money={money} />
          ))}
        </div>
      ) : (
        <div className="card p-10 text-center">
          <h3 className="text-lg font-bold">No {category === 'ALL' ? 'open' : category.toLowerCase().replace('_', ' ')} bounties yet</h3>
          <p className="muted mt-2 text-sm">Try another category or create the first bounty.</p>
        </div>
      )}
    </>
  );
}
