import { describe, it, expect, afterEach } from "vitest";
import { isExternalHost } from "./networkEnvironment";

describe("isExternalHost", () => {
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

  it("renvoie false si window n'est pas défini", () => {
    delete globalThis.window;
    expect(isExternalHost()).toBe(false);
  });

  it("considère localhost et 127.0.0.1 comme locaux", () => {
    setHostname("localhost");
    expect(isExternalHost()).toBe(false);

    setHostname("127.0.0.1");
    expect(isExternalHost()).toBe(false);
  });

  it("considère les IPs privées de classe comme locales", () => {
    setHostname("192.168.1.50");
    expect(isExternalHost()).toBe(false);

    setHostname("10.0.0.12");
    expect(isExternalHost()).toBe(false);

    setHostname("172.20.10.2");
    expect(isExternalHost()).toBe(false);
  });

  it("considère les domaines ngrok et externes comme distants", () => {
    setHostname("abc-123.ngrok-free.app");
    expect(isExternalHost()).toBe(true);

    setHostname("test.ngrok.io");
    expect(isExternalHost()).toBe(true);

    setHostname("mon-ecole.fr");
    expect(isExternalHost()).toBe(true);
  });
});
