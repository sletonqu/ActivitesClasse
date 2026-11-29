import React from "react";
import { describe, expect, it, afterEach } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import StudentView from "./StudentView";

describe("StudentView - Mode Focus & Badge de Groupe", () => {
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

  it("affiche le badge de groupe avec sa structure et ses styles dans student-focused-student-meta en mode focus", () => {
    setHostname("localhost");
    const html = renderToStaticMarkup(
      <MemoryRouter initialEntries={["/?classId=1&groupId=20&activityId=100&studentId=10"]}>
        <StudentView />
      </MemoryRouter>
    );

    expect(html).toContain('id="student-focused-student-meta"');
    expect(html).toContain('id="student-focused-group"');
    expect(html).toContain("rounded-full");
    expect(html).toContain("background-color:");
    expect(html).toContain("border-color:");
  });

  it("affiche l'écran d'attente d'atelier si connexion externe ngrok sans focusToken", () => {
    setHostname("mon-tunnel.ngrok-free.app");
    const html = renderToStaticMarkup(
      <MemoryRouter initialEntries={["/"]}>
        <StudentView />
      </MemoryRouter>
    );

    expect(html).toContain('id="external-focus-required"');
    expect(html).toContain("Mode Atelier - Tablette");
    expect(html).not.toContain('id="student-header"');
  });

  it("ne bloque pas l'écran si un focusToken est fourni lors d'une connexion externe ngrok", () => {
    setHostname("mon-tunnel.ngrok-free.app");
    const html = renderToStaticMarkup(
      <MemoryRouter initialEntries={["/?focusToken=simulated-token"]}>
        <StudentView />
      </MemoryRouter>
    );

    expect(html).not.toContain('id="external-focus-required"');
  });
});
