import React from "react";
import { describe, it, expect } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import ActivityFeedbackMessage from "./ActivityFeedbackMessage";

describe("ActivityFeedbackMessage", () => {
  it("ne rend rien si show est faux", () => {
    const html = renderToStaticMarkup(
      <ActivityFeedbackMessage id="test-msg" show={false} message="Bravo !" />
    );
    expect(html).toBe("");
  });

  it("ne rend rien si message et children sont vides", () => {
    const html = renderToStaticMarkup(
      <ActivityFeedbackMessage id="test-msg" show={true} message="" />
    );
    expect(html).toBe("");
  });

  it("rend un message de succès correctement", () => {
    const html = renderToStaticMarkup(
      <ActivityFeedbackMessage id="test-msg" show={true} tone="success" message="Bravo ! Bonne réponse." />
    );
    expect(html).toContain('id="test-msg"');
    expect(html).toContain('role="status"');
    expect(html).toContain("Bravo ! Bonne réponse.");
    expect(html).toContain("border-emerald-300");
    expect(html).toContain("opacity-100");
  });

  it("gère le fondu avec fade=true (opacity-0)", () => {
    const html = renderToStaticMarkup(
      <ActivityFeedbackMessage id="test-msg" show={true} fade={true} tone="error" message="Erreur" />
    );
    expect(html).toContain("border-rose-300");
    expect(html).toContain("opacity-0");
  });

  it("supporte un booléen pour tone", () => {
    const htmlSuccess = renderToStaticMarkup(
      <ActivityFeedbackMessage id="test-msg-1" tone={true} message="Gagné" />
    );
    expect(htmlSuccess).toContain("border-emerald-300");

    const htmlError = renderToStaticMarkup(
      <ActivityFeedbackMessage id="test-msg-2" tone={false} message="Perdu" />
    );
    expect(htmlError).toContain("border-rose-300");
  });
});
