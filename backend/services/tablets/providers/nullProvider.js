const { TabletProviderError } = require('../TabletProviderError');

const EMPTY_CAPABILITIES = Object.freeze({
  power: [],
  screen: [],
  websites: {
    enabled: false,
    restrictedMode: false,
    maxUrls: 0,
  },
  screenshots: {
    enabled: false,
    defaultPeriodMs: 0,
  },
});

function createNullProvider(reason) {
  const notConfiguredError = () =>
    new TabletProviderError(
      reason || 'Aucun système de gestion de tablettes n\'est configuré sur ce serveur.',
      { status: 503, code: 'TABLETS_NOT_CONFIGURED' }
    );

  return {
    provider: 'none',
    label: 'Aucun',
    capabilities: EMPTY_CAPABILITIES,
    isConfigured: () => false,
    getStatus: () => ({
      configured: false,
      provider: 'none',
      label: 'Aucun',
      capabilities: EMPTY_CAPABILITIES,
    }),
    getDevices: async () => {
      throw notConfiguredError();
    },
    sendPowerCommand: async () => {
      throw notConfiguredError();
    },
    pushWebsites: async () => {
      throw notConfiguredError();
    },
    sendScreenLock: async () => {
      throw notConfiguredError();
    },
    getDeviceScreenshot: async () => {
      throw notConfiguredError();
    },
    resetSession: () => {},
  };
}

module.exports = {
  EMPTY_CAPABILITIES,
  createNullProvider,
};
