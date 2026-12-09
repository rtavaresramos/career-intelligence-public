import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  DEMO_SECURITY_HEADERS,
  FORBIDDEN_PERSONAL_PATTERNS,
  parseHeadersFile,
  validateSecurityHeaders,
} from '../scripts/check-demo-release.mjs';

describe('check-demo-release gate (SEG-03)', () => {
  it('parses _headers files normalizing header names case-insensitively', () => {
    const raw = [
      '# Demo security headers',
      '/*',
      `  content-security-policy: ${DEMO_SECURITY_HEADERS['Content-Security-Policy']}`,
      '  X-Content-Type-Options: nosniff',
      '  referrer-POLICY: no-referrer',
      '  x-FRAME-options: DENY',
    ].join('\n');

    const parsed = parseHeadersFile(raw);
    assert.deepEqual(Object.keys(parsed).sort(), [
      'content-security-policy',
      'referrer-policy',
      'x-content-type-options',
      'x-frame-options',
    ]);
    assert.equal(parsed['x-content-type-options'], 'nosniff');
    assert.equal(parsed['referrer-policy'], 'no-referrer');
    assert.equal(parsed['x-frame-options'], 'DENY');
    assert.deepEqual(validateSecurityHeaders(parsed), []);
  });

  it('passes for DEMO_SECURITY_HEADERS contract and case-insensitive header maps', () => {
    assert.deepEqual(validateSecurityHeaders(DEMO_SECURITY_HEADERS), []);

    const mixedCaseHeaders = {
      'content-security-policy': DEMO_SECURITY_HEADERS['Content-Security-Policy'],
      'x-content-type-options': 'nosniff',
      'Referrer-Policy': 'no-referrer',
      'X-FRAME-OPTIONS': 'DENY',
    };
    assert.deepEqual(validateSecurityHeaders(mixedCaseHeaders), []);
  });

  it("rejects 'unsafe-inline' inside script-src while keeping style-src 'unsafe-inline' valid", () => {
    const withScriptUnsafeInline = {
      ...DEMO_SECURITY_HEADERS,
      'Content-Security-Policy': DEMO_SECURITY_HEADERS['Content-Security-Policy'].replace(
        "script-src 'self'",
        "script-src 'self' 'unsafe-inline'",
      ),
    };

    const errors = validateSecurityHeaders(withScriptUnsafeInline);
    assert.ok(
      errors.some((err) => err.includes("script-src must not allow 'unsafe-inline'")),
      `Expected script-src unsafe-inline error, got: ${JSON.stringify(errors)}`,
    );
  });

  it("fails when CSP omits script-src 'self'", () => {
    const withoutScriptSrc = {
      ...DEMO_SECURITY_HEADERS,
      'Content-Security-Policy': DEMO_SECURITY_HEADERS['Content-Security-Policy'].replace(
        "script-src 'self'; ",
        '',
      ),
    };

    const errors = validateSecurityHeaders(withoutScriptSrc);
    assert.ok(
      errors.some((err) => err.includes("script-src 'self'")),
      `Expected missing script-src 'self' error, got: ${JSON.stringify(errors)}`,
    );
  });

  it('fails when unsafe-eval is present or nosniff/no-referrer/DENY are missing', () => {
    const badHeaders = {
      'content-security-policy':
        "default-src 'self'; script-src 'self' 'unsafe-eval'; object-src 'none'; frame-ancestors 'none'; connect-src 'none'",
      'x-content-type-options': 'sniff',
      'referrer-policy': 'strict-origin',
      'x-frame-options': 'SAMEORIGIN',
    };

    const errors = validateSecurityHeaders(badHeaders);
    assert.ok(errors.some((err) => err.includes('unsafe-eval')));
    assert.ok(errors.some((err) => err.includes('nosniff')));
    assert.ok(errors.some((err) => err.includes('no-referrer')));
    assert.ok(errors.some((err) => err.includes('DENY')));
  });

  it('blocks both localhost:4190 and 127.0.0.1:4190 in FORBIDDEN_PERSONAL_PATTERNS', () => {
    assert.ok(FORBIDDEN_PERSONAL_PATTERNS.includes('localhost:4190'));
    assert.ok(FORBIDDEN_PERSONAL_PATTERNS.includes('127.0.0.1:4190'));
  });
});
