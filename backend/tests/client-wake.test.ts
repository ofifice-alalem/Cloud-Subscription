import { describe, expect, it } from 'vitest';
import {
  normalizeWakeDomain,
  shouldSkipWakeDomain,
  wakeLocalClient,
} from '../src/services/client-wake.service';

describe('client-wake.service', () => {
  it('allows valid public FQDNs and normalizes casing/whitespace', () => {
    expect(normalizeWakeDomain('  U1.Jree.Com.Ly  ')).toBe('u1.jree.com.ly');
    expect(shouldSkipWakeDomain('u1.jree.com.ly')).toBe(false);
    expect(shouldSkipWakeDomain('shop-1.example.org')).toBe(false);
  });

  it('rejects empty, malformed, IP literals, localhost, and reserved/test domains', () => {
    expect(shouldSkipWakeDomain(null)).toBe(true);
    expect(shouldSkipWakeDomain('')).toBe(true);
    expect(shouldSkipWakeDomain('localhost')).toBe(true);
    expect(shouldSkipWakeDomain('sub.localhost')).toBe(true);
    expect(shouldSkipWakeDomain('127.0.0.1')).toBe(true);
    expect(shouldSkipWakeDomain('169.254.169.254')).toBe(true);
    expect(shouldSkipWakeDomain('192.168.1.10')).toBe(true);
    expect(shouldSkipWakeDomain('shop.example.test')).toBe(true);
    expect(shouldSkipWakeDomain('shop.local')).toBe(true);
    expect(shouldSkipWakeDomain('https://u1.jree.com.ly')).toBe(true);
    expect(shouldSkipWakeDomain('u1.jree.com.ly:8000')).toBe(true);
    expect(shouldSkipWakeDomain('u1.jree.com.ly/path')).toBe(true);
  });

  it('skips outbound HTTP calls during test runs', async () => {
    const result = await wakeLocalClient('u1.jree.com.ly', { bindingStatus: 'bound' });
    expect(result.attempted).toBe(false);
    expect(result.skippedReason).toBe('disabled');
  });
});
