import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import WorkshopManagementPanel, {
  computeWorkshopGroupStudents,
} from "./WorkshopManagementPanel";

describe("WorkshopManagementPanel", () => {
  const dummyClass = { id: 1, name: "Classe CP" };
  const dummyGroups = [
    { id: 10, name: "Groupe Bleu" },
    { id: 20, name: "Groupe Rouge" },
  ];
  const dummyActivities = [
    {
      id: 100,
      title: "Conjugaison",
      status: "Active",
      content: JSON.stringify({
        levels: {
          level1: { label: "Niveau 1" },
          level2: { label: "Niveau 2" },
        },
      }),
    },
    { id: 101, title: "Fractions", status: "Active" },
  ];
  const dummyStudents = [
    { id: 1, firstname: "Alice", name: "Dupont", group_id: 10, group_name: "Groupe Bleu" },
    { id: 2, firstname: "Bob", name: "Martin", group_id: 20, group_name: "Groupe Rouge" },
  ];

  it("affiche l'option 'Tous les groupes' dans le sélecteur lorsque des groupes sont présents", () => {
    const html = renderToStaticMarkup(
      <WorkshopManagementPanel
        selectedClass={dummyClass}
        groups={dummyGroups}
        activities={dummyActivities}
        selectedGroupId=""
        selectedActivityId=""
        onSelectGroupId={() => {}}
        onSelectActivityId={() => {}}
      />
    );

    expect(html).toContain('id="workshop-management-group-selector"');
    expect(html).toContain('<option value="ALL">Tous les groupes</option>');
    expect(html).toContain('<option value="10">Groupe Bleu</option>');
    expect(html).toContain('<option value="20">Groupe Rouge</option>');
  });

  it("supprime le bloc URL brute, conserve les actions et affiche les badges de groupe avec 'Tous les groupes'", () => {
    const selectedGroupAll = { id: "ALL", name: "Tous les groupes" };
    const html = renderToStaticMarkup(
      <WorkshopManagementPanel
        selectedClass={dummyClass}
        selectedGroup={selectedGroupAll}
        selectedActivity={dummyActivities[0]}
        groupStudents={dummyStudents}
        groups={dummyGroups}
        activities={dummyActivities}
        selectedGroupId="ALL"
        selectedActivityId="100"
        onSelectGroupId={() => {}}
        onSelectActivityId={() => {}}
        defaultNetworkMode="local"
        initialResults={[]}
      />
    );

    expect(html).toContain("Tous les groupes - Conjugaison");
    expect(html).not.toContain('id="workshop-management-url-1"');
    expect(html).not.toContain('id="workshop-management-url-2"');
    expect(html).toContain('id="workshop-management-actions-1"');
    expect(html).toContain('id="workshop-management-actions-2"');
    expect(html).toContain('id="workshop-management-progress-1"');
    expect(html).toContain('id="workshop-management-progress-2"');
    expect(html).toContain("groupId=10");
    expect(html).toContain("groupId=20");
    expect(html).toContain('id="workshop-management-group-badge-1"');
    expect(html).toContain("Groupe Bleu");
    expect(html).toContain('id="workshop-management-group-badge-2"');
    expect(html).toContain("Groupe Rouge");
  });

  it("affiche le bandeau de synthèse et l'évolution chronologique des essais par élève", () => {
    const nowIso1 = new Date().toISOString();
    const nowIso2 = new Date(Date.now() + 60000).toISOString();
    const sampleResults = [
      {
        id: 501,
        student_id: 1,
        activity_id: 100,
        score: 12,
        activity_level: "level1",
        activity_level_label: "Niveau 1",
        completed_at: nowIso1,
      },
      {
        id: 502,
        student_id: 1,
        activity_id: 100,
        score: 18,
        activity_level: "level2",
        activity_level_label: "Niveau 2",
        completed_at: nowIso2,
      },
    ];

    const html = renderToStaticMarkup(
      <WorkshopManagementPanel
        selectedClass={dummyClass}
        selectedGroup={{ id: "ALL", name: "Tous les groupes" }}
        selectedActivity={dummyActivities[0]}
        groupStudents={dummyStudents}
        groups={dummyGroups}
        activities={dummyActivities}
        selectedGroupId="ALL"
        selectedActivityId="100"
        onSelectGroupId={() => {}}
        onSelectActivityId={() => {}}
        defaultNetworkMode="local"
        initialResults={sampleResults}
        initialPeriodFilter="all"
      />
    );

    expect(html).toContain('id="workshop-management-summary"');
    expect(html).toContain("Terminés : 1/2");
    expect(html).toContain("En attente : 1");
    expect(html).toContain("2 essais");
    expect(html).toContain("Moy. actuelle : 18/20");

    // Élève 1 : Terminé, frise N1 12/20 -> N2 18/20 et tendance +6
    expect(html).toContain('id="workshop-management-timeline-1"');
    expect(html).toContain("N1 ·");
    expect(html).toContain("12/20");
    expect(html).toContain("N2 ·");
    expect(html).toContain("18/20");
    expect(html).toContain('id="workshop-management-trend-1"');
    expect(html).toContain("↗ +6");

    // Élève 2 : En attente
    expect(html).toContain('id="workshop-management-status-badge-2"');
    expect(html).toContain("Aucun essai sur la période");
  });

  it("n'affiche pas les badges de groupe lorsqu'un groupe individuel est sélectionné", () => {
    const selectedGroupSingle = dummyGroups[0];
    const singleGroupStudents = [dummyStudents[0]];
    const html = renderToStaticMarkup(
      <WorkshopManagementPanel
        selectedClass={dummyClass}
        selectedGroup={selectedGroupSingle}
        selectedActivity={dummyActivities[0]}
        groupStudents={singleGroupStudents}
        groups={dummyGroups}
        activities={dummyActivities}
        selectedGroupId="10"
        selectedActivityId="100"
        onSelectGroupId={() => {}}
        onSelectActivityId={() => {}}
        defaultNetworkMode="local"
        initialResults={[]}
      />
    );

    expect(html).toContain("Groupe Bleu - Conjugaison");
    expect(html).toContain("groupId=10");
    expect(html).not.toContain('id="workshop-management-group-badge-1"');
  });

  it("affiche le message adapté lorsque aucun élève n'est trouvé avec 'Tous les groupes'", () => {
    const selectedGroupAll = { id: "ALL", name: "Tous les groupes" };
    const html = renderToStaticMarkup(
      <WorkshopManagementPanel
        selectedClass={dummyClass}
        selectedGroup={selectedGroupAll}
        selectedActivity={dummyActivities[0]}
        groupStudents={[]}
        groups={dummyGroups}
        activities={dummyActivities}
        selectedGroupId="ALL"
        selectedActivityId="100"
        onSelectGroupId={() => {}}
        onSelectActivityId={() => {}}
        initialResults={[]}
      />
    );

    expect(html).toContain("Aucun élève trouvé dans les groupes de cette classe.");
  });

  it("affiche la bascule de mode réseau avec 'Tablettes Internet (ngrok)' sélectionné par défaut", () => {
    const html = renderToStaticMarkup(
      <WorkshopManagementPanel
        selectedClass={dummyClass}
        groups={dummyGroups}
        activities={dummyActivities}
        selectedGroupId=""
        selectedActivityId=""
        onSelectGroupId={() => {}}
        onSelectActivityId={() => {}}
      />
    );

    expect(html).toContain('id="workshop-management-mode-toggle"');
    expect(html).toContain('id="workshop-mode-local-button"');
    expect(html).toContain('id="workshop-mode-ngrok-button"');
    expect(html).toContain("Réseau local (TBI / Wi-Fi)");
    expect(html).toContain("Tablettes Internet (ngrok)");
    // Le bouton ngrok possède la classe active bg-white text-indigo-700
    expect(html).toMatch(/id="workshop-mode-ngrok-button"[^>]*bg-white text-indigo-700/);
  });

  it("fonctionne en mode autonome à partir de students, groups et activities et trie les élèves par groupe puis prénom", () => {
    const unsortedStudents = [
      { id: 3, firstname: "Zoé", name: "Bernard", group_id: 10, group_name: "Groupe Bleu" },
      { id: 2, firstname: "Bob", name: "Martin", group_id: 20, group_name: "Groupe Rouge" },
      { id: 1, firstname: "Alice", name: "Dupont", group_id: 10, group_name: "Groupe Bleu" },
      { id: 4, firstname: "SansGroupe", name: "Test", group_id: null },
    ];

    const sortedAll = computeWorkshopGroupStudents(unsortedStudents, dummyGroups, "ALL");
    expect(sortedAll.map((s) => s.id)).toEqual([1, 3, 2]);

    const html = renderToStaticMarkup(
      <WorkshopManagementPanel
        selectedClass={dummyClass}
        students={unsortedStudents}
        groups={dummyGroups}
        activities={dummyActivities}
        initialGroupId="10"
        initialActivityId="100"
        defaultNetworkMode="local"
        initialResults={[]}
      />
    );

    expect(html).toContain("Groupe Bleu - Conjugaison");
    expect(html).toContain("Alice Dupont");
    expect(html).toContain("Zoé Bernard");
    expect(html).not.toContain("Bob Martin");
  });

  it("affiche le sous-bloc parc de tablettes, le sélecteur par élève et les boutons d'envoi direct selon le provider", () => {
    const dummyTablets = [
      { id: "974", name: "DD-01", type: "TABLET", power: "ON", isOnline: true, os: "ANDROID" },
      { id: "964", name: "DD-02", type: "TABLET", power: "UNREACHABLE", isOnline: false, os: "ANDROID" },
    ];
    const dummyAssignments = {
      "1": { deviceId: "974", deviceName: "DD-01" },
    };

    const html = renderToStaticMarkup(
      <WorkshopManagementPanel
        selectedClass={dummyClass}
        selectedGroup={{ id: "ALL", name: "Tous les groupes" }}
        selectedActivity={dummyActivities[0]}
        groupStudents={dummyStudents}
        students={dummyStudents}
        groups={dummyGroups}
        activities={dummyActivities}
        selectedGroupId="ALL"
        selectedActivityId="100"
        onSelectGroupId={() => {}}
        onSelectActivityId={() => {}}
        defaultNetworkMode="local"
        initialResults={[]}
        initialTablets={dummyTablets}
        initialTabletAssignments={dummyAssignments}
        initialTabletsProviderLabel="NEOS"
      />
    );

    // Sous-bloc parc de tablettes
    expect(html).toContain('id="workshop-tablets-panel"');
    expect(html).toContain("Parc de tablettes (NEOS)");
    expect(html).toContain('id="workshop-tablet-card-974"');
    expect(html).toContain('id="workshop-tablet-card-964"');
    expect(html).toContain("DD-01");
    expect(html).toContain("DD-02");
    expect(html).toContain('id="workshop-tablets-power-wakeup"');
    expect(html).toContain('id="workshop-tablets-power-reboot"');
    expect(html).toContain('id="workshop-tablets-power-shutdown"');
    expect(html).toContain('id="workshop-tablets-screen-lock"');
    expect(html).toContain('id="workshop-tablets-custom-url-input"');
    expect(html).toContain('id="workshop-tablets-secured-checkbox"');

    // Sélecteur tablette et bouton d'envoi par élève dans workshop-management-links-list
    expect(html).toContain('id="workshop-management-links-list"');
    expect(html).toContain('id="workshop-management-tablet-select-1"');
    expect(html).toContain('id="workshop-management-tablet-select-2"');
    expect(html).toContain('id="workshop-management-push-tablet-1"');
    expect(html).toContain('id="workshop-management-push-tablet-2"');

    // Bouton d'envoi groupé vers les tablettes attribuées
    expect(html).toContain('id="workshop-management-push-all-tablets-button"');
    expect(html).toContain("Pousser aux tablettes (1)");
  });

  it("adapte dynamiquement les contrôles du parc tablettes aux capacités déclarées par l'opérateur", () => {
    const localTablets = [
      { id: "tab-uuid-01", name: "Tab-01", type: "TABLET", power: "ON", isOnline: true },
    ];
    const localCapabilities = {
      power: [],
      screen: [],
      websites: { enabled: true, restrictedMode: false, maxUrls: 1 },
    };

    const html = renderToStaticMarkup(
      <WorkshopManagementPanel
        selectedClass={dummyClass}
        selectedGroup={{ id: "ALL", name: "Tous les groupes" }}
        selectedActivity={dummyActivities[0]}
        groupStudents={dummyStudents}
        students={dummyStudents}
        groups={dummyGroups}
        activities={dummyActivities}
        selectedGroupId="ALL"
        selectedActivityId="100"
        onSelectGroupId={() => {}}
        onSelectActivityId={() => {}}
        defaultNetworkMode="local"
        initialResults={[]}
        initialTablets={localTablets}
        initialTabletAssignments={{ "1": { deviceId: "tab-uuid-01", deviceName: "Tab-01" } }}
        initialTabletsProviderLabel="Mode local"
        initialTabletsCapabilities={localCapabilities}
      />
    );

    expect(html).toContain("Parc de tablettes (Mode local)");
    expect(html).toContain('id="workshop-tablet-card-tab-uuid-01"');
    expect(html).not.toContain('id="workshop-tablets-power-bar"');
    expect(html).not.toContain('id="workshop-tablets-secured-checkbox"');
    expect(html).not.toContain('id="workshop-tablets-screenshots-toggle"');
    expect(html).toContain('id="workshop-tablets-websites-bar"');
    expect(html).toContain('id="workshop-management-push-tablet-1"');
  });

  it("affiche le bouton Aperçu écrans et les miniatures des tablettes allumées lorsque activé", () => {
    const dummyTablets = [
      { id: "974", name: "DD-01", type: "TABLET", power: "ON", isOnline: true, os: "ANDROID" },
      { id: "964", name: "DD-02", type: "TABLET", power: "UNREACHABLE", isOnline: false, os: "ANDROID" },
    ];

    const html = renderToStaticMarkup(
      <WorkshopManagementPanel
        selectedClass={dummyClass}
        selectedGroup={{ id: "ALL", name: "Tous les groupes" }}
        selectedActivity={dummyActivities[0]}
        groupStudents={dummyStudents}
        students={dummyStudents}
        groups={dummyGroups}
        activities={dummyActivities}
        selectedGroupId="ALL"
        selectedActivityId="100"
        onSelectGroupId={() => {}}
        onSelectActivityId={() => {}}
        defaultNetworkMode="local"
        initialResults={[]}
        initialTablets={dummyTablets}
        initialTabletsProviderLabel="NEOS"
        initialShowTabletScreenshots
      />
    );

    expect(html).toContain('id="workshop-tablets-screenshots-toggle"');
    expect(html).toContain('id="workshop-tablet-screen-974"');
    expect(html).toContain('id="workshop-tablet-zoom-974"');
    expect(html).toContain('/tablets/974/screenshot?size=240');
    expect(html).toContain('id="workshop-tablet-screen-964"');
    expect(html).not.toContain('id="workshop-tablet-zoom-964"');
    expect(html).toContain("Hors ligne");
  });

  it("masque totalement le bloc tablettes et tous les contrôles NEOS lorsque NEOS n'est pas configuré", () => {
    const html = renderToStaticMarkup(
      <WorkshopManagementPanel
        selectedClass={dummyClass}
        selectedGroup={{ id: "ALL", name: "Tous les groupes" }}
        selectedActivity={dummyActivities[0]}
        groupStudents={dummyStudents}
        students={dummyStudents}
        groups={dummyGroups}
        activities={dummyActivities}
        selectedGroupId="ALL"
        selectedActivityId="100"
        onSelectGroupId={() => {}}
        onSelectActivityId={() => {}}
        defaultNetworkMode="local"
        initialResults={[]}
        initialTabletsConfigured={false}
        initialTabletAssignments={{ "1": { deviceId: 974, deviceName: "DD-01" } }}
      />
    );

    expect(html).not.toContain('id="workshop-tablets-panel"');
    expect(html).not.toContain('id="workshop-management-push-all-tablets-button"');
    expect(html).not.toContain('id="workshop-management-tablet-select-1"');
    expect(html).not.toContain('id="workshop-management-tablet-select-2"');
    expect(html).not.toContain('id="workshop-management-push-tablet-1"');
    expect(html).not.toContain('id="workshop-management-push-tablet-2"');

    // Les boutons standards Copier / Ouvrir l'URL restent bien présents
    expect(html).toContain('id="workshop-management-copy-1"');
    expect(html).toContain('id="workshop-management-open-1"');
  });
});
