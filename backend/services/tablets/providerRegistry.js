const { createNeosProvider } = require('./providers/neosProvider');
const { createNullProvider } = require('./providers/nullProvider');

function createProviderInstances(options = {}) {
  return {
    neos: options.neosProvider || createNeosProvider(options.neosOptions),
    none: createNullProvider(),
  };
}

/**
 * Résout le provider de parc de tablettes actif selon TABLET_PROVIDER :
 * - "none" / "disabled" : désactive complètement la gestion de tablettes
 * - "<nom>" (ex: "neos") : force le provider nommé (même non configuré -> configured: false)
 * - "auto" (défaut) : sélectionne le premier provider configuré disponible, sinon nullProvider
 */
function resolveTabletProvider({
  mode = process.env.TABLET_PROVIDER || 'auto',
  providers = null,
} = {}) {
  const registry = providers || createProviderInstances();
  const normalizedMode = String(mode || 'auto').trim().toLowerCase();

  if (normalizedMode === 'none' || normalizedMode === 'disabled' || normalizedMode === 'off') {
    return registry.none || createNullProvider();
  }

  if (normalizedMode !== 'auto') {
    if (registry[normalizedMode]) {
      return registry[normalizedMode];
    }
    return createNullProvider(
      `Opérateur de tablettes inconnu : "${normalizedMode}". Vérifiez TABLET_PROVIDER dans le fichier .env.`
    );
  }

  // Mode auto : premier provider configuré dans l'ordre de priorité
  for (const [key, provider] of Object.entries(registry)) {
    if (key === 'none' || !provider) continue;
    if (typeof provider.isConfigured === 'function' && provider.isConfigured()) {
      return provider;
    }
  }

  return registry.none || createNullProvider();
}

const singletonProviders = createProviderInstances();

function getDefaultTabletProvider() {
  return resolveTabletProvider({
    mode: process.env.TABLET_PROVIDER || 'auto',
    providers: singletonProviders,
  });
}

module.exports = {
  createProviderInstances,
  resolveTabletProvider,
  getDefaultTabletProvider,
};
