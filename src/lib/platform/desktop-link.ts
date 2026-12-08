const ALPHABET = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
const HOST = /^([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\.frame\.claudeusercontent\.com$/;

// The base58 id and the /desktop/artifact route are observed behavior, not a documented API.
export function desktopLink(hostname: string): string | null {
  const uuid = HOST.exec(hostname)?.[1];
  if (!uuid) return null;
  let n = BigInt(`0x${uuid.replaceAll("-", "")}`);
  let id = "";
  for (; n; n /= 58n) id = ALPHABET[Number(n % 58n)] + id;
  return `https://claude.ai/desktop/artifact/${id.padStart(22, "1")}`;
}
