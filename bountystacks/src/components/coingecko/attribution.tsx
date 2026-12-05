/**
 * Attribution required by the Coingecko API Terms of Service.
 *
 * Clause 4.3 requires the message "Powered by Coingecko" in a legible font no
 * smaller than 10px. The attribution guide also asks for a hyperlink to
 * Coingecko. Keep this as the single source of truth so the wording can never
 * drift, and never attach it to a number that did not come from Coingecko.
 */
export function CoingeckoAttribution({
  className = '',
  prefix,
}: {
  className?: string;
  prefix?: string;
}) {
  return (
    <span className={className}>
      {prefix ? `${prefix} ` : null}
      <a
        href="https://www.coingecko.com/en/api"
        target="_blank"
        rel="noopener noreferrer"
        className="font-semibold underline-offset-2 hover:underline"
        style={{ fontSize: 11, lineHeight: 1.5 }}
      >
        Powered by Coingecko
      </a>
    </span>
  );
}
