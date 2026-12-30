import { EventEmitter } from 'node:events';
import type net from 'node:net';
import { describe, expect, it, vi } from 'vitest';
import { connectDestination } from '@/relay/destinations/connectDestination';
import { resolveDestination } from '@/relay/destinations/resolveDestination';

const target = { host: 'www.google.com', port: 443 };

/** A socket stand-in that connects, fails or hangs as a test asks. */
function fakeSocket(behaviour: 'connect' | 'error' | 'hang') {
  const socket = Object.assign(new EventEmitter(), { destroy: vi.fn() }) as unknown as net.Socket & { destroy: ReturnType<typeof vi.fn> };
  setTimeout(() => {
    if (behaviour === 'connect') socket.emit('connect');
    if (behaviour === 'error') socket.emit('error', new Error('ECONNREFUSED'));
  }, 0);
  return socket;
}

describe('resolveDestination', () => {
  it('returns the first address of a public answer', async () => {
    const lookup = vi.fn().mockResolvedValue(['142.250.80.46', '142.250.80.47']);
    expect(await resolveDestination(target, lookup)).toEqual({ ok: true, host: 'www.google.com', address: '142.250.80.46', port: 443 });
    expect(lookup).toHaveBeenCalledWith('www.google.com');
  });

  it('refuses a hostname that resolves to a local address', async () => {
    const lookup = vi.fn().mockResolvedValue(['192.168.1.10']);
    expect(await resolveDestination(target, lookup)).toEqual({ ok: false, host: 'www.google.com', reason: 'private network', address: '192.168.1.10' });
  });

  it('refuses a mixed answer, even when the first address is public', async () => {
    const lookup = vi.fn().mockResolvedValue(['142.250.80.46', '127.0.0.1']);
    expect(await resolveDestination(target, lookup)).toMatchObject({ ok: false, reason: 'loopback', address: '127.0.0.1' });
  });

  it('refuses a failed or empty lookup', async () => {
    expect(await resolveDestination(target, vi.fn().mockRejectedValue(new Error('ENOTFOUND')))).toMatchObject({ ok: false, reason: 'lookup failed' });
    expect(await resolveDestination(target, vi.fn().mockResolvedValue([]))).toMatchObject({ ok: false, reason: 'lookup failed' });
  });

  it('refuses a public IPv6 answer, since the relay connects over IPv4 only', async () => {
    const lookup = vi.fn().mockResolvedValue(['2607:f8b0:4004:800::200e']);
    expect(await resolveDestination(target, lookup)).toMatchObject({ ok: false, reason: 'not an IP address' });
  });

  it('checks an IPv4 target without a lookup', async () => {
    const lookup = vi.fn();
    expect(await resolveDestination({ host: '169.254.169.254', port: 443 }, lookup)).toMatchObject({ ok: false, reason: 'cloud metadata' });
    expect(await resolveDestination({ host: '8.8.8.8', port: 443 }, lookup)).toMatchObject({ ok: true, address: '8.8.8.8' });
    expect(lookup).not.toHaveBeenCalled();
  });

  it('turns odd address forms into blocked addresses through the real lookup', async () => {
    for (const host of ['localhost', '0x7f.1', '2130706433', '127.1']) {
      expect(await resolveDestination({ host, port: 443 })).toMatchObject({ ok: false, reason: 'loopback' });
    }
  });
});

const isSiteAllowed = () => true;

describe('connectDestination', () => {
  it('refuses a site that is not allowed before looking it up', async () => {
    const lookup = vi.fn();
    const connect = vi.fn();
    expect(await connectDestination('example.com:443', { lookup, connect })).toEqual({ ok: false, reason: 'site not allowed', host: 'example.com' });
    expect(await connectDestination('8.8.8.8:443', { lookup, connect })).toMatchObject({ reason: 'site not allowed' });
    expect(lookup).not.toHaveBeenCalled();
    expect(connect).not.toHaveBeenCalled();
  });

  it('connects to the address that was checked, not the hostname', async () => {
    const socket = fakeSocket('connect');
    const connect = vi.fn().mockReturnValue(socket);
    const lookup = vi.fn().mockResolvedValue(['142.250.80.46']);
    const outcome = await connectDestination('www.google.com:443', { lookup, connect });
    expect(outcome).toEqual({ ok: true, socket, host: 'www.google.com', address: '142.250.80.46', port: 443 });
    expect(connect).toHaveBeenCalledWith('142.250.80.46', 443);
    expect(lookup).toHaveBeenCalledTimes(1);
  });

  it('does not connect when the target or destination is refused', async () => {
    const connect = vi.fn();
    expect(await connectDestination('www.google.com:80', { connect })).toEqual({ ok: false, reason: 'port not allowed' });
    expect(await connectDestination('[::1]:443', { connect })).toEqual({ ok: false, reason: 'IPv6 not allowed' });
    expect(await connectDestination('router.example:443', { connect, isSiteAllowed, lookup: vi.fn().mockResolvedValue(['10.0.0.1']) })).toMatchObject({
      ok: false,
      reason: 'private network',
    });
    expect(connect).not.toHaveBeenCalled();
  });

  it('reports a failed connection and destroys the socket', async () => {
    const socket = fakeSocket('error');
    const outcome = await connectDestination('8.8.8.8:443', { connect: () => socket, isSiteAllowed });
    expect(outcome).toEqual({ ok: false, reason: 'connect failed', host: '8.8.8.8', address: '8.8.8.8' });
    expect(socket.destroy).toHaveBeenCalled();
  });

  it('gives up after the timeout and destroys the socket', async () => {
    const socket = fakeSocket('hang');
    const outcome = await connectDestination('8.8.8.8:443', { connect: () => socket, isSiteAllowed, timeoutMs: 20 });
    expect(outcome).toMatchObject({ ok: false, reason: 'connect timed out' });
    expect(socket.destroy).toHaveBeenCalled();
  });
});
