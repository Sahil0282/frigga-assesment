import dns from 'node:dns/promises';
import net from 'node:net';

/**
 * SSRF protection. PulseCheck makes outbound requests to user-supplied URLs,
 * so without this a user could make the server probe its own network
 * (databases, admin panels, cloud metadata at 169.254.169.254).
 */
const blocked = new net.BlockList();
for (const [subnet, prefix] of [
  ['0.0.0.0', 8], // "this" network
  ['10.0.0.0', 8], // private
  ['100.64.0.0', 10], // carrier-grade NAT
  ['127.0.0.0', 8], // loopback
  ['169.254.0.0', 16], // link-local, incl. cloud metadata
  ['172.16.0.0', 12], // private
  ['192.0.0.0', 24], // IETF protocol assignments
  ['192.168.0.0', 16], // private
  ['198.18.0.0', 15], // benchmarking
  ['224.0.0.0', 4], // multicast
  ['240.0.0.0', 4], // reserved + broadcast
]) {
  blocked.addSubnet(subnet, prefix, 'ipv4');
}
for (const [subnet, prefix] of [
  ['::', 128], // unspecified
  ['::1', 128], // loopback
  ['fc00::', 7], // unique local
  ['fe80::', 10], // link-local
  ['ff00::', 8], // multicast
]) {
  blocked.addSubnet(subnet, prefix, 'ipv6');
}

export function isPrivateAddress(ip) {
  const family = net.isIP(ip);
  if (family === 4) return blocked.check(ip, 'ipv4');
  if (family === 6) {
    // IPv4-mapped IPv6 (::ffff:127.0.0.1) must be judged as the IPv4 address
    const mapped = ip.toLowerCase().match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
    if (mapped) return blocked.check(mapped[1], 'ipv4');
    return blocked.check(ip, 'ipv6');
  }
  return true; // not an IP at all: treat as unsafe
}

/** Indirection so tests can stub DNS without touching the network. */
export const resolver = {
  lookup: (hostname) => dns.lookup(hostname, { all: true, verbatim: true }),
};

/**
 * Checks where a URL would actually connect.
 * Returns { ok: true, addresses } or { ok: false, code, message }.
 */
export async function inspectTarget(rawUrl, { allowPrivate = false } = {}) {
  let hostname;
  try {
    hostname = new URL(rawUrl).hostname.replace(/^\[|\]$/g, '');
  } catch {
    return { ok: false, code: 'INVALID_URL', message: 'URL is not valid' };
  }

  let addresses;
  if (net.isIP(hostname)) {
    addresses = [hostname];
  } else {
    try {
      addresses = (await resolver.lookup(hostname)).map((entry) => entry.address);
    } catch {
      return { ok: false, code: 'DNS_FAILURE', message: `Could not resolve host "${hostname}"` };
    }
  }

  if (!allowPrivate && addresses.some(isPrivateAddress)) {
    return {
      ok: false,
      code: 'PRIVATE_ADDRESS',
      message: 'URLs that point to private, loopback or internal addresses are not allowed',
    };
  }
  return { ok: true, addresses };
}
