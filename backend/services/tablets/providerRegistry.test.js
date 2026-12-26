const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { resolveTabletProvider, createProviderInstances } = require('./providerRegistry');
const { createNeosProvider } = require('./providers/neosProvider');

describe('providerRegistry (sélection dynamique du provider tablettes)', () => {
  it('en mode auto, sélectionne NEOS quand ses identifiants sont renseignés', () => {
    const providers = createProviderInstances({
      neosProvider: createNeosProvider({ username: 'DD-test', password: 'secret' }),
    });
    const active = resolveTabletProvider({ mode: 'auto', providers });
    assert.equal(active.provider, 'neos');
    assert.equal(active.isConfigured(), true);
  });

  it('en mode auto, bascule sur nullProvider quand aucun opérateur n’est configuré', () => {
    const providers = createProviderInstances({
      neosProvider: createNeosProvider({ username: '', password: '' }),
    });
    const active = resolveTabletProvider({ mode: 'auto', providers });
    assert.equal(active.provider, 'none');
    assert.equal(active.isConfigured(), false);
  });

  it('en mode none, désactive le parc même si NEOS est configuré', () => {
    const providers = createProviderInstances({
      neosProvider: createNeosProvider({ username: 'DD-test', password: 'secret' }),
    });
    const active = resolveTabletProvider({ mode: 'none', providers });
    assert.equal(active.provider, 'none');
    assert.equal(active.isConfigured(), false);
  });

  it('gère proprement un nom de provider inconnu', () => {
    const providers = createProviderInstances({
      neosProvider: createNeosProvider({ username: 'DD-test', password: 'secret' }),
    });
    const active = resolveTabletProvider({ mode: 'inexistant', providers });
    assert.equal(active.provider, 'none');
    assert.equal(active.isConfigured(), false);
  });
});
