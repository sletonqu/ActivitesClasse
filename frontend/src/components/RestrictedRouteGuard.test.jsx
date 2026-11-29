import React from "react";
import { describe, it, expect, afterEach } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import RestrictedRouteGuard from "./RestrictedRouteGuard";

describe("RestrictedRouteGuard", () => {
  const originalWindow = globalThis.window;

  afterEach(() => {
    if (originalWindow !== undefined) {
      globalThis.window = originalWindow;
    } else {
      delete globalThis.window;
    }
  });

  const setHostname = (hostname) => {
    globalThis.window = {
      location: {
        hostname,
      },
    };
  };

  it("affiche les composants enfants si l'hôte est local (localhost)", () => {
    setHostname("localhost");
    const html = renderToStaticMarkup(
      <RestrictedRouteGuard>
        <div id="protected-content">Contenu Enseignant</div>
      </RestrictedRouteGuard>
    );

    expect(html).toContain('id="protected-content"');
    expect(html).toContain("Contenu Enseignant");
    expect(html).not.toContain('id="external-access-denied"');
  });

  it("bloque l'accès et affiche l'écran de restriction si l'hôte est externe (ngrok)", () => {
    setHostname("abc-123.ngrok-free.app");
    const html = renderToStaticMarkup(
      <RestrictedRouteGuard>
        <div id="protected-content">Contenu Enseignant</div>
      </RestrictedRouteGuard>
    );

    expect(html).not.toContain('id="protected-content"');
    expect(html).toContain('id="external-access-denied"');
    expect(html).toMatch(/Accès réservé au réseau de l(&#x27;|')école/);
  });
});
