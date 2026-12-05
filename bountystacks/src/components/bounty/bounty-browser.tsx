'use client';

import { useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import { BountyCard, type BountyCardData, type MoneyContext } from './bounty-card';

const filters = [
  { label: 'All', value: 'ALL' },
  { label: 'Coding', value: 'CODING' },
  { label: 'Design', value: 'DESIGN' },
  { label: 'Docs', value: 'DOCS' },
  { label: 'Bug fix', value: 'BUG_FIX' },
];

export function BountyBrowser({
  bounties,
  money,
  searchable = false,
}: {
  bounties: BountyCardData[];
  money?: MoneyContext;
  searchable?: boolean;
}) {
  const [category, setCategory] = useState('ALL');
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();

    return bounties.filter((bounty) => {
      const inCategory = category === 'ALL' || bounty.category === category;
      const matches =
        !needle ||
        `${bounty.title} ${bounty.summary} ${bounty.category.replace('_', ' ')}`.toLowerCase().includes(needle);

      return inCategory && matches;
    });
  }, [bounties, category, query]);

  const filteredByCategory = category !== 'ALL';
  const filteredByQuery = query.trim().length > 0;

  return (
    <>
      {searchable && (
        <label className="mb-4 block">
          <span className="sr-only">Search bounties</span>
          <span className="relative block">
            <Search
              size={17}
              aria-hidden="true"
              className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2"
              style={{ color: 'var(--muted)' }}
            />
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search by title, skill or keyword"
              className="field"
              style={{ paddingLeft: 42 }}
            />
          </span>
        </label>
      )}

      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2" aria-label="Filter bounties by category">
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
        <p className="muted text-xs" aria-live="polite">
          {filtered.length} {filtered.length === 1 ? 'bounty' : 'bounties'}
        </p>
      </div>

      {filtered.length ? (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {filtered.map((bounty) => (
            <BountyCard key={bounty.id} bounty={bounty} money={money} />
          ))}
        </div>
      ) : (
        <div className="card p-10 text-center">
          <h3 className="text-lg font-bold">
            {filteredByQuery
              ? `No matches for “${query.trim()}”`
              : filteredByCategory
                ? `No ${category.toLowerCase().replace('_', ' ')} bounties yet`
                : 'No open bounties yet'}
          </h3>
          <p className="muted mt-2 text-sm">
            {filteredByQuery || filteredByCategory
              ? 'Try another word or category.'
              : 'Post the first bounty and it will show up here.'}
          </p>
          {(filteredByQuery || filteredByCategory) && (
            <button
              type="button"
              className="btn btn-secondary mt-5"
              onClick={() => {
                setQuery('');
                setCategory('ALL');
              }}
            >
              Clear filters
            </button>
          )}
        </div>
      )}
    </>
  );
}
