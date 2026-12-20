import { describe, expect, it } from 'vitest';
import { inspectTarget, isPrivateAddress } from '../../src/utils/urlSafety.js';

describe('isPrivateAddress', () => {
  it.each([
    '127.0.0.1',
    '10.1.2.3',
    '172.16.0.1',
    '172.31.255.255',
    '192.168.1.10',
    '169.254.169.254',
    '0.0.0.0',
    '100.64.0.1',
    '::1',
    'fd00::1',
    'fe80::1',
    '::ffff:127.0.0.1',
    'not-an-ip',
  ])('blocks %s', (ip) => {
    expect(isPrivateAddress(ip)).toBe(true);
  });

  it.each(['8.8.8.8', '93.184.215.14', '172.32.0.1', '2606:4700:4700::1111'])(
    'allows public %s',
    (ip) => {
      expect(isPrivateAddress(ip)).toBe(false);
    },
  );
});

describe('inspectTarget', () => {
  it('accepts a public hostname', async () => {
    await expect(inspectTarget('https://example.com/health')).resolves.toMatchObject({ ok: true });
  });

  it('rejects hostnames that resolve to private addresses', async () => {
    for (const url of [
      'http://localhost:3000',
      'http://db.internal.test',
      'http://metadata.internal.test/latest/meta-data',
      'http://[::1]:8080',
      'http://127.0.0.1',
    ]) {
      await expect(inspectTarget(url)).resolves.toMatchObject({
        ok: false,
        code: 'PRIVATE_ADDRESS',
      });
    }
  });

  it('allows private targets only when explicitly enabled', async () => {
    await expect(
      inspectTarget('http://localhost:3000', { allowPrivate: true }),
    ).resolves.toMatchObject({
      ok: true,
    });
  });

  it('reports hosts that do not resolve', async () => {
    await expect(inspectTarget('https://nothing.invalid')).resolves.toMatchObject({
      ok: false,
      code: 'DNS_FAILURE',
    });
  });
});
