import type { NextConfig } from 'next';

/**
 * Security headers.
 *
 * The app never needs to be framed, never needs a plugin, and never loads a
 * script from a third party, so those are denied outright. `connect-src`
 * names the only endpoints the browser may talk to: our own API, the Solana
 * devnet RPC (HTTP and websocket) and the Coingecko API. The key itself never
 * reaches the browser — the app calls Coingecko server-side — but the origin
 * is allowed so a direct public-tier read still works if one is added later.
 *
 * `'unsafe-inline'` and `'unsafe-eval'` stay in `script-src` because the
 * Next.js runtime and wallet-standard detection need them; remote script
 * injection is still blocked, which is the attack this header is for. Do not
 * add new origins here without checking why.
 */
const ContentSecurityPolicy = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline' 'unsafe-eval' 'wasm-unsafe-eval'",
  // The wallet adapter's stylesheet @imports DM Sans; the app itself uses a
  // system font stack. Allowing only these two origins keeps the wallet modal
  // looking right without opening the policy to arbitrary styles.
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' data: https://fonts.gstatic.com",
  "img-src 'self' data: blob: https:",
  "connect-src 'self' https://api.coingecko.com https://api.devnet.solana.com wss://api.devnet.solana.com https://*.supabase.co",
  "worker-src 'self' blob:",
  "frame-src 'self'",
  "frame-ancestors 'none'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
].join('; ');

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // Do not advertise the framework version in every response.
  poweredByHeader: false,
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'Content-Security-Policy', value: ContentSecurityPolicy },
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          {
            key: 'Permissions-Policy',
            value: 'camera=(), microphone=(), geolocation=(), payment=()',
          },
          { key: 'Cross-Origin-Opener-Policy', value: 'same-origin-allow-popups' },
          {
            key: 'Strict-Transport-Security',
            value: 'max-age=63072000; includeSubDomains; preload',
          },
        ],
      },
    ];
  },
};

export default nextConfig;
