/**
 * Détermine si le frontend est exécuté depuis un hôte externe (tunnel ngrok ou domaine externe)
 * plutôt que depuis le réseau local de la classe (localhost ou IP privée de LAN).
 * @returns {boolean}
 */
export function isExternalHost() {
  if (typeof window === "undefined" || !window.location) {
    return false;
  }

  const hostname = window.location.hostname.toLowerCase();

  // Localhost
  if (hostname === "localhost" || hostname === "127.0.0.1" || hostname === "::1") {
    return false;
  }

  // Sous-domaine local mDNS
  if (hostname.endsWith(".local")) {
    return false;
  }

  // Réseaux privés IPv4 (RFC 1918)
  if (hostname.startsWith("192.168.")) {
    return false;
  }
  if (hostname.startsWith("10.")) {
    return false;
  }
  if (/^172\.(1[6-9]|2[0-9]|3[0-1])\./.test(hostname)) {
    return false;
  }

  // Tout autre hôte (notamment .ngrok-free.app, .ngrok.io, domaines externes) est considéré comme externe
  return true;
}
