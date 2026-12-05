import Link from 'next/link';
import { CoingeckoAttribution } from '@/components/coingecko/attribution';

export function SiteFooter() {
  return (
    <footer className="border-t py-8" style={{ borderColor: 'var(--line)' }}>
      <div className="shell flex flex-col justify-between gap-3 text-xs sm:flex-row sm:items-center">
        <p className="muted">© {new Date().getFullYear()} BountyStacks · Built by GTECH INNOVATION</p>
        <div className="muted flex flex-wrap items-center gap-5">
          <CoingeckoAttribution />
          <Link href="/terms" className="hover:underline">Terms</Link>
          <Link href="/privacy" className="hover:underline">Privacy</Link>
          <span>Running on Solana devnet — demo only, not real money</span>
          <Link href="/verify" className="hover:underline">Verify a receipt</Link>
        </div>
      </div>
    </footer>
  );
}
