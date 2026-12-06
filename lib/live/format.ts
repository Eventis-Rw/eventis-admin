/**
 * Formats a priceMinor string (bigint RWF minor units, no subdivision in this
 * task — "500000" means RWF 500,000) into a display amount. String-based
 * digit-grouping, no float math, so it stays exact for values beyond Number
 * precision.
 */
export function formatCoinPrice(priceMinor: string, currency: string): string {
  const trimmed = priceMinor.trim();
  const negative = trimmed.startsWith("-");
  const digits = trimmed.replace(/[^0-9]/g, "") || "0";
  const whole = digits.replace(/^0+(?=\d)/, "");
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return `${currency} ${negative ? "-" : ""}${grouped}`;
}
