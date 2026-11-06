import { URL } from 'url';
import * as dns from 'dns';
import { promisify } from 'util';

const lookup = promisify(dns.lookup);

const PRIVATE_RANGES = [
  /^127\./,
  /^10\./,
  /^192\.168\./,
  /^172\.(1[6-9]|2[0-9]|3[01])\./,
  /^169\.254\./,
  /^0\./,
  /^localhost$/i,
  /^::1$/,
  /^fc00:/i,
  /^fe80:/i,
];

export async function assertSafeOutboundUrl(raw: string): Promise<void> {
  let parsed: URL;
  try {
    parsed = new URL(raw);
  } catch {
    throw new Error('Invalid URL');
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('Unsupported protocol');
  }
  const host = parsed.hostname;
  if (PRIVATE_RANGES.some((re) => re.test(host))) {
    throw new Error('Blocked private/loopback host');
  }
  // Resolve DNS and re-check the resolved address (anti-DNS-rebinding / SSRF).
  try {
    const { address } = await lookup(host);
    if (PRIVATE_RANGES.some((re) => re.test(address))) {
      throw new Error('Resolved address is private');
    }
  } catch (err) {
    // If DNS fails, block the request.
    throw new Error('DNS resolution failed');
  }
}
