const crypto = require('crypto');
const {
  TabletProviderError,
  VALID_POWER_ACTIONS,
  VALID_SCREEN_ACTIONS,
  normalizeDeviceIds,
  normalizeUrls,
} = require('../TabletProviderError');

const DEFAULT_NEOS_BASE_URL = 'https://scratch.novatice.fr';
const DEFAULT_TIMEOUT_MS = 45000;
const DEFAULT_DEVICES_CACHE_TTL_MS = 30000;

const NEOS_CAPABILITIES = Object.freeze({
  power: ['wakeup', 'reboot', 'shutdown'],
  screen: ['lock', 'unlock'],
  websites: {
    enabled: true,
    restrictedMode: true,
    maxUrls: 10,
  },
  screenshots: {
    enabled: true,
    defaultPeriodMs: 10000,
  },
});

function normalizeBaseUrl(rawUrl) {
  const cleaned = String(rawUrl || DEFAULT_NEOS_BASE_URL).trim();
  if (!cleaned) return DEFAULT_NEOS_BASE_URL;
  return cleaned.replace(/\/+$/, '');
}

function hexToBase64Url(hex) {
  let clean = String(hex || '').trim().replace(/^0+/, '');
  if (!clean) clean = '00';
  if (clean.length % 2 === 1) clean = `0${clean}`;
  return Buffer.from(clean, 'hex').toString('base64url');
}

/**
 * Chiffre un mot de passe au format attendu par NEOS (RSA PKCS#1 v1.5 en hex + "#keyId")
 * Miroir exact de novatice/edutice/utils.rsaEncrypt
 */
function encryptNeosPassword(password, keyData) {
  if (!keyData || !keyData.m || !keyData.e || !keyData.id) {
    throw new TabletProviderError('Clé de sécurité RSA NEOS invalide ou incomplète.', {
      status: 502,
      code: 'NEOS_INVALID_KEY',
    });
  }

  const publicKey = crypto.createPublicKey({
    key: {
      kty: 'RSA',
      n: hexToBase64Url(keyData.m),
      e: hexToBase64Url(keyData.e),
    },
    format: 'jwk',
  });

  const encoded = encodeURIComponent(String(password));
  const encryptChunk = (chunk) =>
    crypto
      .publicEncrypt(
        { key: publicKey, padding: crypto.constants.RSA_PKCS1_PADDING },
        Buffer.from(chunk, 'utf8')
      )
      .toString('hex');

  let encrypted;
  if (encoded.length > 117) {
    const chunks = [];
    for (let offset = 0; offset < encoded.length; offset += 100) {
      chunks.push(encryptChunk(encoded.substring(offset, offset + 100)));
    }
    encrypted = chunks.join(':');
  } else {
    encrypted = encryptChunk(encoded);
  }

  return `${encrypted}#${keyData.id}`;
}

function extractSetCookies(headers) {
  if (!headers) return [];
  if (typeof headers.getSetCookie === 'function') {
    return headers.getSetCookie();
  }
  const single = typeof headers.get === 'function' ? headers.get('set-cookie') : null;
  return single ? [single] : [];
}

class SimpleCookieJar {
  constructor() {
    this.cookies = new Map();
  }

  storeFromHeaders(headers) {
    for (const rawCookie of extractSetCookies(headers)) {
      const pair = String(rawCookie).split(';')[0];
      const eqIndex = pair.indexOf('=');
      if (eqIndex > 0) {
        const name = pair.slice(0, eqIndex).trim();
        const value = pair.slice(eqIndex + 1).trim();
        if (name) {
          this.cookies.set(name, value);
        }
      }
    }
  }

  toHeader() {
    return [...this.cookies.entries()].map(([name, value]) => `${name}=${value}`).join('; ');
  }

  clear() {
    this.cookies.clear();
  }

  hasSession() {
    return this.cookies.has('JSESSIONIDSSO') || this.cookies.has('JSESSIONID');
  }
}

function parseNeosNumericIds(deviceIds) {
  const stringIds = normalizeDeviceIds(deviceIds);
  const numericIds = stringIds
    .map((id) => Number(id))
    .filter((id) => Number.isInteger(id) && id > 0);

  if (numericIds.length !== stringIds.length) {
    throw new TabletProviderError('Identifiants de tablettes NEOS invalides.', {
      status: 400,
      code: 'INVALID_DEVICE_IDS',
    });
  }

  return numericIds;
}

function normalizeNeosDevice(device) {
  const primaryOs = Array.isArray(device?.os) && device.os.length > 0 ? device.os[0] : null;
  const power = String(device?.power || 'UNKNOWN').toUpperCase();
  const numericId = Number(device?.id);

  return {
    id: Number.isInteger(numericId) && numericId > 0 ? String(numericId) : '',
    provider: 'neos',
    name: String(device?.name || `Appareil ${device?.id || ''}`).trim(),
    type: String(device?.type || 'TABLET').toUpperCase(),
    power,
    isOnline: power === 'ON',
    os: primaryOs?.system ? String(primaryOs.system).toUpperCase() : null,
    osVersion: primaryOs?.version ? String(primaryOs.version) : null,
    agentVersion: primaryOs?.agentVersion ? String(primaryOs.agentVersion) : null,
    lastServerContact: primaryOs?.lastServerContact || null,
    manufacturer: device?.manufacturer || null,
    model: device?.model || null,
    ipAddresses: Array.isArray(device?.ipAddresses) ? device.ipAddresses : [],
    battery: device?.battery || null,
    screenLocked: Boolean(device?.screenLocked),
    screenshotSupport: primaryOs?.screenshotSupport !== false,
    parentGroupId: device?.parent?.id !== undefined && device?.parent?.id !== null ? String(device.parent.id) : null,
    path: device?.path || '',
  };
}

function formatNeosFailurePayload(payload, fallbackMessage) {
  if (!payload || typeof payload !== 'object') {
    return fallbackMessage;
  }

  if (Array.isArray(payload.devices) && payload.devices.length > 0) {
    const details = payload.devices
      .map((entry) => {
        const label = entry.label || (entry.device ? `Tablette #${entry.device}` : 'Tablette');
        const reason = entry.error || 'Échec de la commande';
        return `${label} : ${reason}`;
      })
      .join(' ; ');
    return `${fallbackMessage} (${details})`;
  }

  if (payload.error && typeof payload.error === 'string') {
    return payload.error;
  }

  if (payload.message && typeof payload.message === 'string') {
    return payload.message;
  }

  return fallbackMessage;
}

function createNeosProvider(options = {}) {
  const getConfig = () => ({
    baseUrl: normalizeBaseUrl(options.baseUrl ?? process.env.NEOS_BASE_URL ?? DEFAULT_NEOS_BASE_URL),
    username: String(options.username ?? process.env.NEOS_ID ?? '').trim(),
    password: String(options.password ?? process.env.NEOS_PASSWORD ?? ''),
    timeoutMs: Number(options.timeoutMs) || DEFAULT_TIMEOUT_MS,
    devicesCacheTtlMs:
      options.devicesCacheTtlMs !== undefined
        ? Number(options.devicesCacheTtlMs)
        : DEFAULT_DEVICES_CACHE_TTL_MS,
  });

  const fetchImpl = options.fetchFn || global.fetch;
  const cookieJar = new SimpleCookieJar();
  let isAuthenticated = false;
  let activeLoginPromise = null;
  let devicesCache = null;
  let activeDevicesPromise = null;

  function isConfigured() {
    const { username, password } = getConfig();
    return Boolean(username && password);
  }

  function getStatus() {
    const { baseUrl } = getConfig();
    return {
      configured: isConfigured(),
      provider: 'neos',
      label: 'NEOS',
      baseUrl,
      capabilities: NEOS_CAPABILITIES,
    };
  }

  async function rawRequest(urlPath, requestOptions = {}) {
    const { baseUrl, timeoutMs } = getConfig();
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    const headers = { ...(requestOptions.headers || {}) };
    const cookieHeader = cookieJar.toHeader();
    if (cookieHeader) {
      headers.Cookie = cookieHeader;
    }

    try {
      const response = await fetchImpl(`${baseUrl}${urlPath}`, {
        ...requestOptions,
        headers,
        redirect: 'manual',
        signal: controller.signal,
      });
      cookieJar.storeFromHeaders(response.headers);
      return response;
    } catch (error) {
      if (error?.name === 'AbortError') {
        throw new TabletProviderError('Le serveur NEOS ne répond pas (délai dépassé).', {
          status: 504,
          code: 'NEOS_TIMEOUT',
        });
      }
      throw new TabletProviderError(
        `Impossible de joindre le serveur NEOS (${error?.message || 'erreur réseau'}).`,
        {
          status: 502,
          code: 'NEOS_NETWORK_ERROR',
        }
      );
    } finally {
      clearTimeout(timer);
    }
  }

  async function performLogin() {
    const { username, password } = getConfig();
    if (!username || !password) {
      throw new TabletProviderError(
        'Identifiants NEOS manquants : veuillez configurer NEOS_ID et NEOS_PASSWORD dans le fichier .env.',
        { status: 503, code: 'NEOS_NOT_CONFIGURED' }
      );
    }

    cookieJar.clear();
    isAuthenticated = false;

    await rawRequest('/neos/', { method: 'GET' });

    const keyResponse = await rawRequest('/neos/service/login-security-key', {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'X-Requested-With': 'XMLHttpRequest',
      },
    });

    if (!keyResponse.ok) {
      throw new TabletProviderError(
        `Impossible d'obtenir la clé de sécurité NEOS (HTTP ${keyResponse.status}).`,
        { status: 502, code: 'NEOS_KEY_FAILED' }
      );
    }

    let keyData;
    try {
      keyData = await keyResponse.json();
    } catch {
      throw new TabletProviderError('Réponse invalide lors de la récupération de la clé NEOS.', {
        status: 502,
        code: 'NEOS_KEY_PARSE_ERROR',
      });
    }

    const encryptedPassword = encryptNeosPassword(password, keyData);

    const formBody = new URLSearchParams({
      j_username: username,
      j_password: encryptedPassword,
    }).toString();

    const authResponse = await rawRequest('/neos/j_security_check', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: formBody,
    });

    const location = authResponse.headers?.get?.('location') || '';
    const hasSsoCookie = cookieJar.cookies.has('JSESSIONIDSSO');

    if (
      (authResponse.status === 302 || authResponse.status === 303) &&
      !location.includes('error') &&
      (hasSsoCookie || location.endsWith('/neos/') || location.endsWith('/neos'))
    ) {
      isAuthenticated = true;
      return true;
    }

    cookieJar.clear();
    throw new TabletProviderError(
      'Échec de la connexion à NEOS : vérifiez les identifiants NEOS_ID et NEOS_PASSWORD.',
      { status: 401, code: 'NEOS_AUTH_FAILED' }
    );
  }

  async function ensureAuthenticated(forceRelogin = false) {
    if (isAuthenticated && !forceRelogin && cookieJar.hasSession()) {
      return;
    }

    if (!activeLoginPromise) {
      activeLoginPromise = performLogin().finally(() => {
        activeLoginPromise = null;
      });
    }

    await activeLoginPromise;
  }

  async function authenticatedRequest(urlPath, requestOptions = {}, retryOnAuthFailure = true) {
    await ensureAuthenticated(false);

    const response = await rawRequest(urlPath, {
      ...requestOptions,
      headers: {
        Accept: 'application/json',
        'X-Requested-With': 'XMLHttpRequest',
        ...(requestOptions.headers || {}),
      },
    });

    const contentType = String(response.headers?.get?.('content-type') || '').toLowerCase();
    const location = String(response.headers?.get?.('location') || '');
    const looksLikeAuthRedirect =
      response.status === 401 ||
      response.status === 403 ||
      ((response.status === 302 || response.status === 303) && location.includes('/neos'));

    if (looksLikeAuthRedirect && retryOnAuthFailure) {
      await ensureAuthenticated(true);
      return authenticatedRequest(urlPath, requestOptions, false);
    }

    if (response.status === 200 && contentType.includes('text/html') && retryOnAuthFailure) {
      const text = await response.text();
      if (text.includes('j_security_check') || text.includes('authForm')) {
        await ensureAuthenticated(true);
        return authenticatedRequest(urlPath, requestOptions, false);
      }
      throw new TabletProviderError('Réponse HTML inattendue du serveur NEOS.', {
        status: 502,
        code: 'NEOS_UNEXPECTED_HTML',
      });
    }

    return response;
  }

  async function parseResponseBody(response) {
    if (response.status === 204) {
      return null;
    }
    const text = await response.text();
    if (!text) return null;
    try {
      return JSON.parse(text);
    } catch {
      return { raw: text };
    }
  }

  async function getDevices({ forceRefresh = false } = {}) {
    const { devicesCacheTtlMs } = getConfig();
    if (
      !forceRefresh &&
      devicesCache &&
      devicesCacheTtlMs > 0 &&
      Date.now() - devicesCache.fetchedAtMs < devicesCacheTtlMs
    ) {
      return devicesCache.devices;
    }

    if (!forceRefresh && activeDevicesPromise) {
      return activeDevicesPromise;
    }

    const fetchOperation = (async () => {
      const response = await authenticatedRequest('/neos-devices/rest/devices/', {
        method: 'GET',
      });

      const body = await parseResponseBody(response);

      if (!response.ok) {
        throw new TabletProviderError(
          formatNeosFailurePayload(
            body,
            `Impossible de récupérer la liste des tablettes NEOS (HTTP ${response.status}).`
          ),
          {
            status: response.status >= 400 && response.status < 600 ? response.status : 502,
            details: body,
          }
        );
      }

      if (!Array.isArray(body)) {
        throw new TabletProviderError('Format inattendu de la liste des équipements NEOS.', {
          status: 502,
          code: 'NEOS_INVALID_DEVICES',
        });
      }

      const normalized = body
        .map(normalizeNeosDevice)
        .filter((device) => Boolean(device.id))
        .sort((a, b) => a.name.localeCompare(b.name, 'fr', { numeric: true, sensitivity: 'base' }));

      devicesCache = {
        devices: normalized,
        fetchedAtMs: Date.now(),
      };

      return normalized;
    })().finally(() => {
      activeDevicesPromise = null;
    });

    activeDevicesPromise = fetchOperation;
    return fetchOperation;
  }

  async function sendPowerCommand(deviceIds, action) {
    if (!VALID_POWER_ACTIONS.has(action)) {
      throw new TabletProviderError(
        "Action d'alimentation invalide. Valeurs autorisées : wakeup, shutdown, reboot.",
        { status: 400, code: 'INVALID_POWER_ACTION' }
      );
    }

    const targets = parseNeosNumericIds(deviceIds);
    const response = await authenticatedRequest('/neos-devices/service/oversight/power', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        target: targets,
        args: action,
      }),
    });

    const body = await parseResponseBody(response);
    if (!response.ok) {
      throw new TabletProviderError(
        formatNeosFailurePayload(body, "Erreur lors de l'envoi de la commande d'alimentation"),
        { status: response.status === 400 ? 400 : 502, details: body }
      );
    }

    return { ok: true, target: targets.map(String), action, response: body };
  }

  async function pushWebsites(deviceIds, urls, { secured = false, androidDeviceIds } = {}) {
    const targets = parseNeosNumericIds(deviceIds);
    const normalizedUrls = normalizeUrls(urls, { maxUrls: NEOS_CAPABILITIES.websites.maxUrls });
    const androidTargets =
      Array.isArray(androidDeviceIds) && androidDeviceIds.length > 0
        ? parseNeosNumericIds(androidDeviceIds)
        : targets;

    const response = await authenticatedRequest('/neos-devices/service/oversight/browse-websites', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        target: targets,
        args: {
          websites: normalizedUrls,
          secured: Boolean(secured),
          androidDevices: androidTargets,
        },
      }),
    });

    const body = await parseResponseBody(response);
    if (!response.ok) {
      throw new TabletProviderError(
        formatNeosFailurePayload(body, "Erreur lors de l'envoi du lien vers la tablette"),
        { status: response.status === 400 ? 400 : 502, details: body }
      );
    }

    return {
      ok: true,
      target: targets.map(String),
      urls: normalizedUrls,
      secured: Boolean(secured),
      response: body,
    };
  }

  async function sendScreenLock(deviceIds, action) {
    if (!VALID_SCREEN_ACTIONS.has(action)) {
      throw new TabletProviderError('Action écran invalide. Valeurs autorisées : lock, unlock.', {
        status: 400,
        code: 'INVALID_SCREEN_ACTION',
      });
    }

    const targets = parseNeosNumericIds(deviceIds);
    const response = await authenticatedRequest(
      `/neos-devices/service/oversight/inputs-outputs/${action}`,
      {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          target: targets,
        }),
      }
    );

    const body = await parseResponseBody(response);
    if (!response.ok) {
      throw new TabletProviderError(
        formatNeosFailurePayload(body, "Erreur lors de la commande d'écran"),
        { status: response.status === 400 ? 400 : 502, details: body }
      );
    }

    return { ok: true, target: targets.map(String), action, response: body };
  }

  async function getDeviceScreenshot(deviceId, { size = 240 } = {}) {
    const [numericId] = parseNeosNumericIds([deviceId]);
    const numericSize = Number(size);
    const clampedSize = Number.isFinite(numericSize)
      ? Math.min(1600, Math.max(60, Math.round(numericSize)))
      : 240;

    const query = new URLSearchParams({
      device: String(numericId),
      size: String(clampedSize),
      r: String(Date.now()),
    }).toString();

    const response = await authenticatedRequest(
      `/neos-devices/service/oversight/screenshot?${query}`,
      {
        method: 'GET',
        headers: {
          Accept: 'image/*,*/*;q=0.8',
        },
      }
    );

    if (!response.ok) {
      const body = await parseResponseBody(response);
      throw new TabletProviderError(
        formatNeosFailurePayload(
          body,
          `Impossible de récupérer l'aperçu écran de la tablette (HTTP ${response.status}).`
        ),
        {
          status: response.status === 404 ? 404 : 502,
          code: 'NEOS_SCREENSHOT_UNAVAILABLE',
          details: body,
        }
      );
    }

    const contentType = String(response.headers?.get?.('content-type') || '').toLowerCase();
    if (!contentType.startsWith('image/')) {
      throw new TabletProviderError(
        "Aperçu d'écran indisponible pour cette tablette (réponse non image).",
        {
          status: 502,
          code: 'NEOS_SCREENSHOT_INVALID_CONTENT',
        }
      );
    }

    const arrayBuffer = await response.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);
    if (buffer.length === 0) {
      throw new TabletProviderError("Aperçu d'écran vide renvoyé par NEOS.", {
        status: 502,
        code: 'NEOS_SCREENSHOT_EMPTY',
      });
    }

    return {
      buffer,
      contentType,
    };
  }

  function resetSession() {
    cookieJar.clear();
    isAuthenticated = false;
    devicesCache = null;
  }

  return {
    provider: 'neos',
    label: 'NEOS',
    capabilities: NEOS_CAPABILITIES,
    isConfigured,
    getStatus,
    login: () => ensureAuthenticated(true),
    resetSession,
    getDevices,
    sendPowerCommand,
    pushWebsites,
    sendScreenLock,
    getDeviceScreenshot,
  };
}

module.exports = {
  NEOS_CAPABILITIES,
  createNeosProvider,
  encryptNeosPassword,
  normalizeNeosDevice,
};
