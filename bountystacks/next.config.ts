import type { NextConfig } from 'next';

/**
 * Security headers.
 *
 * The app never needs a plugin and never loads a script from a third party, so
 * those are denied outright. `connect-src` names the only endpoints the browser
 * may talk to: our own API, the Solana devnet RPC (HTTP and websocket) and the
 * Coingecko API. The key itself never reaches the browser — the app calls
 * Coingecko server-side — but the origin is allowed so a direct public-tier
 * read still works if one is added later.
 *
 * `'unsafe-inline'` and `'unsafe-eval'` stay in `script-src` because the
 * Next.js runtime and wallet-standard detection need them; remote script
 * injection is still blocked, which is the attack this header is for. Do not
 * add new origins here without checking why.
 *
 * **Framing is deliberately allowed: there is no `frame-ancestors` directive
 * and no `X-Frame-Options`.** Both were present for one day and broke real
 * users: wallet and in-app browsers (Phantom's, Solflare's, chat clients)
 * render the page inside a frame, so Chrome showed "This content is blocked.
 * Contact the site owner to fix the issue." instead of the app. Note that
 * `frame-ancestors *` is *not* a safe substitute — it does not match an opaque
 * origin, so a webview with a non-http parent still gets blocked. Omitting the
 * directive is the only form that always lets the app load.
 *
 * Nothing here is worth clickjacking protection at the cost of the app not
 * loading on a phone: every action that matters (sign-in, posting, accepting)
 * requires a wallet signature the user approves in their own wallet, which a
 * frame cannot fake.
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
  // The Mobile Wallet Adapter (Android, no wallet injected into the page) does
  // not leave the device: it starts a local association and the page talks to
  // the wallet app over `ws://localhost:<random port>/solana-wallet`. Without
  // the loopback entries this WebSocket is refused by CSP, the wallet opens and
  // closes without ever finishing, and the app looks like it ignores the tap.
  // The port is random per attempt, so the wildcard is required. Nothing but
  // this device is reachable through these entries.
  "connect-src 'self' https://api.coingecko.com https://api.devnet.solana.com wss://api.devnet.solana.com https://*.supabase.co http://localhost:* ws://localhost:* http://127.0.0.1:* ws://127.0.0.1:*",
  "worker-src 'self' blob:",
  // Solflare's adapter has no extension-free alternative: when the browser
  // extension is not installed it renders its own connector in a full-screen
  // iframe at connect.solflare.com. `frame-src 'self'` blocked that frame, so
  // the overlay came up empty — Chrome painted its "this content is blocked"
  // icon over a grey screen, which is what users saw after choosing Solflare.
  // These two origins are the wallet's own connector; nothing else may frame.
  "frame-src 'self' https://solflare.com https://*.solflare.com",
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
