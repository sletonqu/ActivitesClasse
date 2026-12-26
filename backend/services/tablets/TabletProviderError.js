class TabletProviderError extends Error {
  constructor(message, { status = 502, code = 'TABLET_PROVIDER_ERROR', details = null } = {}) {
    super(message);
    this.name = 'TabletProviderError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

const VALID_POWER_ACTIONS = new Set(['wakeup', 'shutdown', 'reboot']);
const VALID_SCREEN_ACTIONS = new Set(['lock', 'unlock']);

function normalizeDeviceIds(deviceIds) {
  if (!Array.isArray(deviceIds) || deviceIds.length === 0) {
    throw new TabletProviderError('Veuillez sélectionner au moins une tablette.', {
      status: 400,
      code: 'MISSING_DEVICE_IDS',
    });
  }

  const normalized = [
    ...new Set(
      deviceIds
        .map((id) => (id === null || id === undefined ? '' : String(id).trim()))
        .filter(Boolean)
    ),
  ];

  if (normalized.length === 0) {
    throw new TabletProviderError('Identifiants de tablettes invalides.', {
      status: 400,
      code: 'INVALID_DEVICE_IDS',
    });
  }

  return normalized;
}

function normalizeUrls(urls, { maxUrls = 10 } = {}) {
  const list = Array.isArray(urls) ? urls : [urls];
  const cleaned = list.map((u) => String(u || '').trim()).filter(Boolean);

  if (cleaned.length === 0) {
    throw new TabletProviderError('Veuillez fournir au moins une adresse web valide.', {
      status: 400,
      code: 'MISSING_URLS',
    });
  }

  if (maxUrls > 0 && cleaned.length > maxUrls) {
    throw new TabletProviderError(
      `Le nombre de sites web envoyés simultanément est limité à ${maxUrls}.`,
      {
        status: 400,
        code: 'TOO_MANY_URLS',
      }
    );
  }

  return cleaned.map((raw) => {
    const hasScheme = /^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(raw);
    const candidate = hasScheme ? raw : `https://${raw}`;
    try {
      const parsed = new URL(candidate);
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
        throw new Error('Protocole non supporté');
      }
      return parsed.toString();
    } catch {
      throw new TabletProviderError(`Adresse web invalide : "${raw}".`, {
        status: 400,
        code: 'INVALID_URL',
      });
    }
  });
}

module.exports = {
  TabletProviderError,
  VALID_POWER_ACTIONS,
  VALID_SCREEN_ACTIONS,
  normalizeDeviceIds,
  normalizeUrls,
};
