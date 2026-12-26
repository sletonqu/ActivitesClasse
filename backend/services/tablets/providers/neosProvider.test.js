const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');
const {
  createNeosProvider,
  encryptNeosPassword,
  normalizeNeosDevice,
  NEOS_CAPABILITIES,
} = require('./neosProvider');
const {
  TabletProviderError,
  normalizeUrls,
} = require('../TabletProviderError');

function createTestRsaPair() {
  const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', {
    modulusLength: 1024,
  });
  const jwk = publicKey.export({ format: 'jwk' });
  const m = Buffer.from(jwk.n, 'base64url').toString('hex');
  const e = Buffer.from(jwk.e, 'base64url').toString('hex');
  return { publicKey, privateKey, m, e, id: 'test-key-42' };
}

function makeMockResponse(status, body = '', headers = {}) {
  const normalizedHeaders = {};
  for (const [k, v] of Object.entries(headers)) {
    normalizedHeaders[k.toLowerCase()] = v;
  }
  const setCookies = Array.isArray(headers['set-cookie'])
    ? headers['set-cookie']
    : headers['set-cookie']
      ? [headers['set-cookie']]
      : [];

  return {
    status,
    ok: status >= 200 && status < 300,
    headers: {
      get: (name) => {
        const val = normalizedHeaders[String(name).toLowerCase()];
        return Array.isArray(val) ? val[0] : val ?? null;
      },
      getSetCookie: () => setCookies,
    },
    json: async () => (typeof body === 'string' ? JSON.parse(body) : body),
    text: async () => (typeof body === 'string' ? body : JSON.stringify(body)),
    arrayBuffer: async () => {
      if (Buffer.isBuffer(body)) {
        return body.buffer.slice(body.byteOffset, body.byteOffset + body.byteLength);
      }
      const buf = Buffer.from(typeof body === 'string' ? body : JSON.stringify(body));
      return buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
    },
  };
}

describe('neosProvider', () => {
  it('expose les métadonnées et capacités attendues dans getStatus()', () => {
    const provider = createNeosProvider({
      baseUrl: 'https://neos.local',
      username: 'DD-test',
      password: 'secret',
    });
    const status = provider.getStatus();
    assert.equal(status.configured, true);
    assert.equal(status.provider, 'neos');
    assert.equal(status.label, 'NEOS');
    assert.deepEqual(status.capabilities, NEOS_CAPABILITIES);
  });

  it('chiffre le mot de passe en RSA PKCS#1 v1.5 au format NEOS (<hex>#<id>)', () => {
    const { privateKey, m, e, id } = createTestRsaPair();
    const secret = 'MonMotDePasse!@#éà';
    const encrypted = encryptNeosPassword(secret, { m, e, id });

    const [hexPart, keyId] = encrypted.split('#');
    assert.equal(keyId, id);
    const decrypted = crypto
      .privateDecrypt(
        { key: privateKey, padding: crypto.constants.RSA_PKCS1_PADDING },
        Buffer.from(hexPart, 'hex')
      )
      .toString('utf8');
    assert.equal(decodeURIComponent(decrypted), secret);
  });

  it('découpe les mots de passe longs (> 117 caractères encodés) avec ":"', () => {
    const { privateKey, m, e, id } = createTestRsaPair();
    const longSecret = 'A'.repeat(140);
    const encrypted = encryptNeosPassword(longSecret, { m, e, id });
    const [payload, keyId] = encrypted.split('#');
    assert.equal(keyId, id);

    const parts = payload.split(':');
    assert.equal(parts.length, 2);
    const rebuilt = parts
      .map((hex) =>
        crypto
          .privateDecrypt(
            { key: privateKey, padding: crypto.constants.RSA_PKCS1_PADDING },
            Buffer.from(hex, 'hex')
          )
          .toString('utf8')
      )
      .join('');
    assert.equal(decodeURIComponent(rebuilt), longSecret);
  });

  it('authentifie, récupère et trie naturellement les tablettes avec IDs string et cache', async () => {
    const rsa = createTestRsaPair();
    let devicesCalls = 0;

    const mockFetch = async (url, opts) => {
      if (url.endsWith('/neos/')) {
        return makeMockResponse(200, '<html></html>', {
          'set-cookie': ['JSESSIONID=init-sess; Path=/'],
        });
      }
      if (url.endsWith('/neos/service/login-security-key')) {
        return makeMockResponse(200, { m: rsa.m, e: rsa.e, id: rsa.id });
      }
      if (url.endsWith('/neos/j_security_check')) {
        assert.ok(opts.body.includes('j_username=DD-test'));
        return makeMockResponse(303, '', {
          location: '/neos/',
          'set-cookie': ['JSESSIONID=auth-sess; Path=/', 'JSESSIONIDSSO=sso-123; Path=/'],
        });
      }
      if (url.endsWith('/neos-devices/rest/devices/')) {
        devicesCalls += 1;
        return makeMockResponse(200, [
          {
            id: 965,
            name: 'DD-10',
            type: 'TABLET',
            power: 'ON',
            os: [{ system: 'ANDROID', version: '14' }],
          },
          {
            id: 974,
            name: 'DD-01',
            type: 'TABLET',
            power: 'UNREACHABLE',
            os: [{ system: 'ANDROID', version: '14' }],
          },
          {
            id: 964,
            name: 'DD-02',
            type: 'TABLET',
            power: 'OFF',
            os: [{ system: 'ANDROID', version: '14' }],
          },
        ]);
      }
      throw new Error(`Unexpected URL: ${url}`);
    };

    const provider = createNeosProvider({
      baseUrl: 'https://neos.local',
      username: 'DD-test',
      password: 'secret',
      fetchFn: mockFetch,
      devicesCacheTtlMs: 60000,
    });

    const devices = await provider.getDevices();
    assert.deepEqual(
      devices.map((d) => [d.id, d.name]),
      [
        ['974', 'DD-01'],
        ['964', 'DD-02'],
        ['965', 'DD-10'],
      ]
    );
    assert.equal(devices[0].provider, 'neos');
    assert.equal(devices[0].isOnline, false);
    assert.equal(devices[2].isOnline, true);
    assert.equal(devicesCalls, 1);

    await provider.getDevices();
    assert.equal(devicesCalls, 1);

    await provider.getDevices({ forceRefresh: true });
    assert.equal(devicesCalls, 2);
  });

  it('renouvelle automatiquement la session en cas de 401 lors de pushWebsites', async () => {
    const rsa = createTestRsaPair();
    let loginCount = 0;
    let websitesAttempts = 0;
    let lastWebsitePayload = null;

    const mockFetch = async (url, opts) => {
      if (url.endsWith('/neos/')) {
        return makeMockResponse(200, '', { 'set-cookie': [`JSESSIONID=s${loginCount}; Path=/`] });
      }
      if (url.endsWith('/neos/service/login-security-key')) {
        return makeMockResponse(200, { m: rsa.m, e: rsa.e, id: rsa.id });
      }
      if (url.endsWith('/neos/j_security_check')) {
        loginCount += 1;
        return makeMockResponse(303, '', {
          location: '/neos/',
          'set-cookie': [`JSESSIONIDSSO=sso-${loginCount}; Path=/`],
        });
      }
      if (url.endsWith('/neos-devices/service/oversight/browse-websites')) {
        websitesAttempts += 1;
        if (websitesAttempts === 1) {
          return makeMockResponse(401, { error: 'Session expirée' });
        }
        lastWebsitePayload = JSON.parse(opts.body);
        return makeMockResponse(204, '');
      }
      throw new Error(`Unexpected URL: ${url}`);
    };

    const provider = createNeosProvider({
      baseUrl: 'https://neos.local',
      username: 'DD-test',
      password: 'secret',
      fetchFn: mockFetch,
    });

    const result = await provider.pushWebsites(
      ['974'],
      ['https://mon-tunnel.ngrok-free.app/?focusToken=abc'],
      { secured: true }
    );

    assert.equal(result.ok, true);
    assert.deepEqual(result.target, ['974']);
    assert.equal(loginCount, 2);
    assert.equal(websitesAttempts, 2);
    assert.deepEqual(lastWebsitePayload, {
      target: [974],
      args: {
        websites: ['https://mon-tunnel.ngrok-free.app/?focusToken=abc'],
        secured: true,
        androidDevices: [974],
      },
    });
  });

  it('envoie les commandes alimentation et écran avec le format JSON attendu par NEOS', async () => {
    const rsa = createTestRsaPair();
    const sent = [];

    const mockFetch = async (url, opts) => {
      if (url.endsWith('/neos/')) return makeMockResponse(200, '');
      if (url.endsWith('/neos/service/login-security-key')) {
        return makeMockResponse(200, { m: rsa.m, e: rsa.e, id: rsa.id });
      }
      if (url.endsWith('/neos/j_security_check')) {
        return makeMockResponse(303, '', {
          location: '/neos/',
          'set-cookie': ['JSESSIONIDSSO=sso; Path=/'],
        });
      }
      sent.push({ url, method: opts.method, body: JSON.parse(opts.body) });
      return makeMockResponse(204, '');
    };

    const provider = createNeosProvider({
      baseUrl: 'https://neos.local',
      username: 'DD-test',
      password: 'secret',
      fetchFn: mockFetch,
    });

    await provider.sendPowerCommand(['974', '964'], 'reboot');
    await provider.sendScreenLock(['974'], 'lock');

    assert.equal(sent.length, 2);
    assert.equal(sent[0].url, 'https://neos.local/neos-devices/service/oversight/power');
    assert.deepEqual(sent[0].body, { target: [974, 964], args: 'reboot' });

    assert.equal(
      sent[1].url,
      'https://neos.local/neos-devices/service/oversight/inputs-outputs/lock'
    );
    assert.deepEqual(sent[1].body, { target: [974] });
  });

  it('valide les URLs et rejette les valeurs invalides ou supérieures à 10', () => {
    assert.deepEqual(normalizeUrls(['example.com']), ['https://example.com/']);
    assert.throws(() => normalizeUrls([]), TabletProviderError);
    assert.throws(() => normalizeUrls(['ftp://example.com']), TabletProviderError);
    assert.throws(
      () => normalizeUrls(Array.from({ length: 11 }, (_, i) => `https://site${i}.fr`)),
      TabletProviderError
    );
  });

  it('normalise proprement un appareil NEOS avec id string', () => {
    const dev = normalizeNeosDevice({
      id: 974,
      name: 'DD-01',
      type: 'TABLET',
      power: 'ON',
      manufacturer: 'samsung',
      model: 'SM-X200',
      ipAddresses: ['192.168.1.219'],
      os: [{ system: 'ANDROID', version: '14', agentVersion: '6.55.2' }],
    });
    assert.equal(dev.id, '974');
    assert.equal(dev.provider, 'neos');
    assert.equal(dev.isOnline, true);
    assert.equal(dev.os, 'ANDROID');
    assert.equal(dev.osVersion, '14');
    assert.equal(dev.screenshotSupport, true);
  });

  it('récupère un aperçu binaire image via getDeviceScreenshot et borne size', async () => {
    const rsa = createTestRsaPair();
    const fakeJpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);
    let requestedUrl = '';

    const mockFetch = async (url) => {
      if (url.endsWith('/neos/')) return makeMockResponse(200, '');
      if (url.endsWith('/neos/service/login-security-key')) {
        return makeMockResponse(200, { m: rsa.m, e: rsa.e, id: rsa.id });
      }
      if (url.endsWith('/neos/j_security_check')) {
        return makeMockResponse(303, '', {
          location: '/neos/',
          'set-cookie': ['JSESSIONIDSSO=sso; Path=/'],
        });
      }
      if (url.includes('/neos-devices/service/oversight/screenshot?')) {
        requestedUrl = url;
        return makeMockResponse(200, fakeJpeg, { 'content-type': 'image/jpeg' });
      }
      throw new Error(`Unexpected URL: ${url}`);
    };

    const provider = createNeosProvider({
      baseUrl: 'https://neos.local',
      username: 'DD-test',
      password: 'secret',
      fetchFn: mockFetch,
    });

    const result = await provider.getDeviceScreenshot('974', { size: 5000 });
    assert.equal(result.contentType, 'image/jpeg');
    assert.deepEqual(result.buffer, fakeJpeg);
    assert.ok(requestedUrl.includes('device=974'));
    assert.ok(requestedUrl.includes('size=1600'));
  });
});
