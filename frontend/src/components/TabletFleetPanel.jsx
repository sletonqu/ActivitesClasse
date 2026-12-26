import React, { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import {
  EyeIcon,
  LockIcon,
  PowerIcon,
  RefreshIcon,
  SendIcon,
  TabletIcon,
  UnlockIcon,
} from "./ActionIcons";
import { API_URL } from "../config/api";

export const DEFAULT_TABLET_CAPABILITIES = {
  power: ["wakeup", "reboot", "shutdown"],
  screen: ["lock", "unlock"],
  websites: {
    enabled: true,
    restrictedMode: true,
    maxUrls: 10,
  },
  screenshots: {
    enabled: true,
    defaultPeriodMs: 10000,
  },
};

function buildTabletScreenshotUrl(deviceId, size, tick) {
  return `${API_URL}/tablets/${encodeURIComponent(String(deviceId))}/screenshot?size=${size}&t=${tick}`;
}

function formatLastContact(isoDate) {
  if (!isoDate) return "";
  const parsed = new Date(isoDate);
  if (Number.isNaN(parsed.getTime())) return "";
  return parsed.toLocaleString("fr-FR", {
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function getPowerBadge(device) {
  const power = String(device?.power || "UNKNOWN").toUpperCase();
  if (power === "ON") {
    return {
      label: "Allumée",
      dotClass: "bg-emerald-500",
      badgeClass: "border-emerald-200 bg-emerald-50 text-emerald-700",
    };
  }
  if (power === "OFF") {
    return {
      label: "Éteinte",
      dotClass: "bg-slate-400",
      badgeClass: "border-slate-200 bg-slate-100 text-slate-600",
    };
  }
  return {
    label: "Hors ligne",
    dotClass: "bg-slate-400",
    badgeClass: "border-slate-200 bg-slate-100 text-slate-500",
  };
}

const TabletFleetPanel = ({
  devices = [],
  loadingDevices = false,
  devicesError = "",
  isConfigured = true,
  providerLabel = "",
  capabilities = DEFAULT_TABLET_CAPABILITIES,
  lastFetchedAt = null,
  assignmentsByStudentId = {},
  students = [],
  securedBrowsing = false,
  onToggleSecuredBrowsing = () => {},
  onRefreshDevices = () => {},
  onSendPower = async () => {},
  onSendScreen = async () => {},
  onPushWebsites = async () => {},
  onClearAssignments = null,
  actionBusy = false,
  confirmAction = undefined,
  defaultExpanded = true,
  defaultShowScreenshots = false,
}) => {
  const [isExpanded, setIsExpanded] = useState(defaultExpanded);
  const [selectedDeviceIds, setSelectedDeviceIds] = useState([]);
  const [customUrl, setCustomUrl] = useState("");
  const [showScreenshots, setShowScreenshots] = useState(defaultShowScreenshots);
  const [screenshotTick, setScreenshotTick] = useState(1);
  const [screenshotErrors, setScreenshotErrors] = useState({});
  const [zoomedDeviceId, setZoomedDeviceId] = useState(null);
  const [zoomedError, setZoomedError] = useState(false);

  const effectiveCapabilities = capabilities || DEFAULT_TABLET_CAPABILITIES;
  const powerActions = Array.isArray(effectiveCapabilities.power)
    ? effectiveCapabilities.power
    : [];
  const screenActions = Array.isArray(effectiveCapabilities.screen)
    ? effectiveCapabilities.screen
    : [];
  const websitesEnabled = Boolean(effectiveCapabilities.websites?.enabled);
  const restrictedModeSupported = Boolean(effectiveCapabilities.websites?.restrictedMode);
  const screenshotsEnabled = Boolean(effectiveCapabilities.screenshots?.enabled);
  const screenshotPeriodMs =
    Number(effectiveCapabilities.screenshots?.defaultPeriodMs) > 0
      ? Number(effectiveCapabilities.screenshots.defaultPeriodMs)
      : 10000;
  const hasPowerControls = powerActions.length > 0;
  const hasScreenControls = screenActions.length > 0;

  useEffect(() => {
    const validIds = new Set(devices.map((d) => String(d.id)));
    setSelectedDeviceIds((prev) => prev.filter((id) => validIds.has(String(id))));
    setZoomedDeviceId((prev) => (prev && validIds.has(String(prev)) ? prev : null));
  }, [devices]);

  const studentByDeviceId = useMemo(() => {
    const studentsMap = new Map(students.map((s) => [String(s.id), s]));
    const result = new Map();
    Object.entries(assignmentsByStudentId || {}).forEach(([studentId, assignment]) => {
      if (!assignment?.deviceId) return;
      const student = studentsMap.get(String(studentId));
      if (student) {
        const label = student.firstname || student.name || `Élève #${studentId}`;
        result.set(String(assignment.deviceId), label);
      }
    });
    return result;
  }, [assignmentsByStudentId, students]);

  const onlineDevices = useMemo(
    () => devices.filter((d) => d.isOnline || d.power === "ON"),
    [devices]
  );

  // Rafraîchissement périodique des aperçus d'écrans (uniquement si actif, visible et tablettes en ligne)
  useEffect(() => {
    const needsPolling =
      screenshotsEnabled &&
      ((isExpanded && showScreenshots && onlineDevices.length > 0) || Boolean(zoomedDeviceId));

    if (!needsPolling) {
      return undefined;
    }

    const intervalId = setInterval(() => {
      if (typeof document !== "undefined" && document.visibilityState === "hidden") {
        return;
      }
      setScreenshotErrors({});
      setZoomedError(false);
      setScreenshotTick((prev) => prev + 1);
    }, screenshotPeriodMs);

    return () => clearInterval(intervalId);
  }, [screenshotsEnabled, isExpanded, showScreenshots, onlineDevices.length, zoomedDeviceId, screenshotPeriodMs]);

  // Fermeture de la modale de zoom via la touche Échap
  useEffect(() => {
    if (!zoomedDeviceId || typeof window === "undefined") {
      return undefined;
    }
    const handleKeyDown = (event) => {
      if (event.key === "Escape") {
        setZoomedDeviceId(null);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [zoomedDeviceId]);

  const zoomedDevice = useMemo(
    () => (zoomedDeviceId ? devices.find((d) => String(d.id) === String(zoomedDeviceId)) || null : null),
    [devices, zoomedDeviceId]
  );

  const handleToggleScreenshots = () => {
    setShowScreenshots((prev) => {
      const next = !prev;
      if (next) {
        setScreenshotErrors({});
        setScreenshotTick((tick) => tick + 1);
      }
      return next;
    });
  };

  const handleRefreshScreenshotsNow = () => {
    setScreenshotErrors({});
    setZoomedError(false);
    setScreenshotTick((tick) => tick + 1);
  };

  const assignedCount = useMemo(
    () => Object.values(assignmentsByStudentId || {}).filter((a) => Boolean(a?.deviceId)).length,
    [assignmentsByStudentId]
  );

  const selectedSet = useMemo(() => new Set(selectedDeviceIds.map(String)), [selectedDeviceIds]);
  const selectedCount = selectedDeviceIds.length;

  const toggleSelectDevice = (deviceId) => {
    const key = String(deviceId);
    setSelectedDeviceIds((prev) =>
      prev.includes(key) ? prev.filter((id) => id !== key) : [...prev, key]
    );
  };

  const handleSelectAll = () => {
    setSelectedDeviceIds(devices.map((d) => String(d.id)));
  };

  const handleSelectOnline = () => {
    setSelectedDeviceIds(onlineDevices.map((d) => String(d.id)));
  };

  const handleSelectNone = () => {
    setSelectedDeviceIds([]);
  };

  const runWithOptionalConfirm = async ({ title, message, action }) => {
    if (typeof confirmAction === "function") {
      const confirmed = await confirmAction(title, message);
      if (!confirmed) return;
    }
    await action();
  };

  const handlePowerClick = async (powerAction) => {
    if (selectedCount === 0 || actionBusy) return;

    if (powerAction === "shutdown" || powerAction === "reboot") {
      const verb = powerAction === "shutdown" ? "éteindre" : "redémarrer";
      await runWithOptionalConfirm({
        title: powerAction === "shutdown" ? "Éteindre les tablettes" : "Redémarrer les tablettes",
        message: `Voulez-vous vraiment ${verb} ${selectedCount} ${
          selectedCount > 1 ? "tablettes sélectionnées" : "tablette sélectionnée"
        } ?`,
        action: () => onSendPower(selectedDeviceIds, powerAction),
      });
      return;
    }

    await onSendPower(selectedDeviceIds, powerAction);
  };

  const handleScreenClick = async (screenAction) => {
    if (selectedCount === 0 || actionBusy) return;
    await onSendScreen(selectedDeviceIds, screenAction);
  };

  const handlePushCustomUrl = async (event) => {
    event.preventDefault();
    const trimmed = customUrl.trim();
    if (!trimmed || selectedCount === 0 || actionBusy || !websitesEnabled) return;

    const androidDeviceIds = devices
      .filter((d) => selectedSet.has(String(d.id)) && (!d.os || d.os === "ANDROID"))
      .map((d) => String(d.id));

    const success = await onPushWebsites(selectedDeviceIds, [trimmed], {
      secured: restrictedModeSupported && securedBrowsing,
      androidDeviceIds,
    });
    if (success) {
      setCustomUrl("");
    }
  };

  const handleClearAllAssignments = async () => {
    if (!onClearAssignments || assignedCount === 0 || actionBusy) return;
    await runWithOptionalConfirm({
      title: "Dissocier toutes les tablettes",
      message: "Retirer toutes les attributions élève ↔ tablette pour cette classe ?",
      action: () => onClearAssignments(),
    });
  };

  const lastFetchedLabel = lastFetchedAt
    ? new Date(lastFetchedAt).toLocaleTimeString("fr-FR", {
        hour: "2-digit",
        minute: "2-digit",
      })
    : "";

  if (!isConfigured) {
    return null;
  }

  const normalizedLabel = String(providerLabel || "").trim();
  const titleText = normalizedLabel
    ? `Parc de tablettes (${normalizedLabel})`
    : "Parc de tablettes";
  const providerDisplay = normalizedLabel || "le gestionnaire de tablettes";

  return (
    <div
      id="workshop-tablets-panel"
      className="mt-3 rounded-xl border border-sky-200/80 bg-white/85 p-3 space-y-2.5"
    >
      {/* En-tête du sous-bloc */}
      <div
        id="workshop-tablets-header"
        className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between"
      >
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-sky-100 text-sky-700">
            <TabletIcon className="h-4 w-4" />
          </span>
          <h3
            id="workshop-tablets-title"
            className="text-xs sm:text-sm font-extrabold text-slate-800"
          >
            {titleText}
          </h3>

          {loadingDevices && devices.length === 0 ? (
            <span
              id="workshop-tablets-status-loading"
              className="text-[11px] italic text-slate-500 animate-pulse"
            >
              Connexion à {providerDisplay}...
            </span>
          ) : (
            <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
              <span
                id="workshop-tablets-count-badge"
                className="inline-flex items-center rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 font-semibold text-slate-700"
              >
                {devices.length} {devices.length > 1 ? "tablettes" : "tablette"}
              </span>
              <span
                id="workshop-tablets-online-badge"
                className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-semibold ${
                  onlineDevices.length > 0
                    ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                    : "border-slate-200 bg-slate-50 text-slate-500"
                }`}
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    onlineDevices.length > 0 ? "bg-emerald-500" : "bg-slate-400"
                  }`}
                />
                {onlineDevices.length} {onlineDevices.length > 1 ? "allumées" : "allumée"}
              </span>
              {assignedCount > 0 && (
                <span
                  id="workshop-tablets-assigned-badge"
                  className="inline-flex items-center rounded-full border border-indigo-200 bg-indigo-50 px-2 py-0.5 font-semibold text-indigo-700"
                >
                  {assignedCount} {assignedCount > 1 ? "attribuées" : "attribuée"}
                </span>
              )}
            </div>
          )}
        </div>

        <div className="flex items-center gap-1.5 text-[11px]">
          {lastFetchedLabel && (
            <span id="workshop-tablets-last-updated" className="text-slate-500 font-medium">
              MAJ {lastFetchedLabel}
            </span>
          )}
          {screenshotsEnabled && devices.length > 0 && (
            <button
              id="workshop-tablets-screenshots-toggle"
              type="button"
              aria-pressed={showScreenshots}
              onClick={handleToggleScreenshots}
              className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 font-semibold transition-colors ${
                showScreenshots
                  ? "border-indigo-300 bg-indigo-50 text-indigo-700 hover:bg-indigo-100"
                  : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
              }`}
              title={
                showScreenshots
                  ? "Masquer les aperçus d'écrans en direct"
                  : "Afficher l'aperçu des écrans des tablettes allumées (actualisation toutes les 10 s)"
              }
            >
              <EyeIcon className="h-3.5 w-3.5" />
              Aperçu écrans
            </button>
          )}
          <button
            id="workshop-tablets-refresh-button"
            type="button"
            onClick={() => onRefreshDevices(true)}
            disabled={loadingDevices}
            className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            title={`Actualiser la liste et l'état des tablettes depuis ${providerDisplay}`}
          >
            <RefreshIcon className={`h-3.5 w-3.5 ${loadingDevices ? "animate-spin" : ""}`} />
            Actualiser
          </button>
          <button
            id="workshop-tablets-toggle-button"
            type="button"
            onClick={() => setIsExpanded((prev) => !prev)}
            aria-expanded={isExpanded}
            aria-controls="workshop-tablets-body"
            className="rounded-md border border-sky-200 bg-sky-50 px-2 py-1 font-semibold text-sky-700 hover:bg-sky-100"
          >
            {isExpanded ? "Masquer" : "Gérer le parc"}
          </button>
        </div>
      </div>

      {isExpanded && (
        <div id="workshop-tablets-body" className="space-y-2.5 border-t border-slate-100 pt-2.5">
          {devicesError ? (
            <div
              id="workshop-tablets-error"
              className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700"
            >
              <span>{devicesError}</span>
              <button
                id="workshop-tablets-retry-button"
                type="button"
                onClick={() => onRefreshDevices(true)}
                className="rounded-md border border-rose-300 bg-white px-2 py-0.5 font-semibold text-rose-700 hover:bg-rose-100"
              >
                Réessayer
              </button>
            </div>
          ) : loadingDevices && devices.length === 0 ? (
            <p
              id="workshop-tablets-loading-placeholder"
              className="rounded-lg border border-dashed border-slate-200 bg-slate-50/70 px-3 py-2 text-xs text-slate-500 animate-pulse"
            >
              Récupération du parc de tablettes depuis {providerDisplay} (cela peut prendre
              quelques secondes)...
            </p>
          ) : devices.length === 0 ? (
            <p
              id="workshop-tablets-empty"
              className="rounded-lg border border-dashed border-slate-200 bg-slate-50/70 px-3 py-2 text-xs text-slate-600"
            >
              Aucune tablette trouvée dans {providerDisplay}.
            </p>
          ) : (
            <>
              {/* Barre de sélection */}
              <div
                id="workshop-tablets-selection-bar"
                className="flex flex-wrap items-center justify-between gap-2 text-[11px]"
              >
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    id="workshop-tablets-select-all"
                    type="button"
                    onClick={handleSelectAll}
                    className="rounded-md border border-slate-200 bg-white px-2 py-1 font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    Tout sélectionner
                  </button>
                  <button
                    id="workshop-tablets-select-online"
                    type="button"
                    onClick={handleSelectOnline}
                    disabled={onlineDevices.length === 0}
                    className="rounded-md border border-emerald-200 bg-emerald-50 px-2 py-1 font-semibold text-emerald-700 hover:bg-emerald-100 disabled:opacity-50"
                  >
                    Allumées ({onlineDevices.length})
                  </button>
                  <button
                    id="workshop-tablets-select-none"
                    type="button"
                    onClick={handleSelectNone}
                    disabled={selectedCount === 0}
                    className="rounded-md border border-slate-200 bg-white px-2 py-1 font-semibold text-slate-600 hover:bg-slate-50 disabled:opacity-50"
                  >
                    Aucune
                  </button>
                  <span
                    id="workshop-tablets-selected-count"
                    className="ml-1 font-bold text-sky-700"
                  >
                    {selectedCount} / {devices.length} sélectionnée{selectedCount > 1 ? "s" : ""}
                  </span>
                </div>

                {onClearAssignments && assignedCount > 0 && (
                  <button
                    id="workshop-tablets-clear-assignments"
                    type="button"
                    onClick={handleClearAllAssignments}
                    disabled={actionBusy}
                    className="rounded-md border border-slate-200 bg-white px-2 py-1 font-semibold text-slate-600 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700 disabled:opacity-50"
                  >
                    Dissocier tous les élèves
                  </button>
                )}
              </div>

              {/* Grille des tablettes */}
              <div
                id="workshop-tablets-grid"
                className={
                  showScreenshots && screenshotsEnabled
                    ? "grid grid-cols-1 gap-2 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4"
                    : "grid grid-cols-2 gap-1.5 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6"
                }
              >
                {devices.map((device) => {
                  const deviceKey = String(device.id);
                  const isSelected = selectedSet.has(deviceKey);
                  const powerInfo = getPowerBadge(device);
                  const isDeviceOnline = Boolean(device.isOnline || device.power === "ON");
                  const canShowScreen =
                    showScreenshots &&
                    screenshotsEnabled &&
                    isDeviceOnline &&
                    device.screenshotSupport !== false;
                  const hasScreenError = Boolean(screenshotErrors[deviceKey]);
                  const assignedStudent = studentByDeviceId.get(deviceKey);
                  const lastContact = formatLastContact(device.lastServerContact);
                  const tooltipParts = [
                    device.name,
                    device.manufacturer && device.model
                      ? `${device.manufacturer} ${device.model}`
                      : device.model || null,
                    device.os
                      ? `${device.os}${device.osVersion ? ` ${device.osVersion}` : ""}`
                      : null,
                    device.ipAddresses?.[0] ? `IP : ${device.ipAddresses[0]}` : null,
                    lastContact ? `Dernier contact : ${lastContact}` : null,
                  ].filter(Boolean);

                  const handleCardKeyDown = (event) => {
                    if (event.target !== event.currentTarget) return;
                    if (event.key === "Enter" || event.key === " ") {
                      event.preventDefault();
                      toggleSelectDevice(deviceKey);
                    }
                  };

                  return (
                    <div
                      key={deviceKey}
                      id={`workshop-tablet-card-${deviceKey}`}
                      role="button"
                      tabIndex={0}
                      aria-pressed={isSelected}
                      onClick={() => toggleSelectDevice(deviceKey)}
                      onKeyDown={handleCardKeyDown}
                      title={tooltipParts.join(" · ")}
                      className={`flex cursor-pointer flex-col items-start gap-1 rounded-lg border px-2 py-1.5 text-left transition-all focus:outline-hidden focus:ring-2 focus:ring-sky-400 ${
                        isSelected
                          ? "border-sky-500 bg-sky-50/90 ring-2 ring-sky-200"
                          : "border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50"
                      }`}
                    >
                      <div className="flex w-full items-center justify-between gap-1">
                        <span className="truncate text-xs font-extrabold text-slate-800">
                          {device.name}
                        </span>
                        <span
                          className={`h-2 w-2 shrink-0 rounded-full ${powerInfo.dotClass}`}
                          title={powerInfo.label}
                        />
                      </div>

                      {showScreenshots && screenshotsEnabled && (
                        <div
                          id={`workshop-tablet-screen-${deviceKey}`}
                          className="relative mt-0.5 flex aspect-16/10 w-full items-center justify-center overflow-hidden rounded-md border border-slate-200 bg-slate-900/5"
                        >
                          {canShowScreen ? (
                            hasScreenError ? (
                              <span className="px-2 text-center text-[10px] font-medium text-slate-500">
                                Aperçu indisponible
                              </span>
                            ) : (
                              <button
                                id={`workshop-tablet-zoom-${deviceKey}`}
                                type="button"
                                onClick={(event) => {
                                  event.stopPropagation();
                                  setZoomedError(false);
                                  setZoomedDeviceId(deviceKey);
                                }}
                                title={`Agrandir l'écran de ${device.name}`}
                                className="group relative flex h-full w-full items-center justify-center bg-slate-950/90 focus:outline-hidden"
                              >
                                <img
                                  src={buildTabletScreenshotUrl(deviceKey, 240, screenshotTick)}
                                  alt={`Écran de la tablette ${device.name}`}
                                  loading="lazy"
                                  onError={() =>
                                    setScreenshotErrors((prev) => ({ ...prev, [deviceKey]: true }))
                                  }
                                  className="h-full w-full object-contain transition-transform duration-200 group-hover:scale-[1.02]"
                                />
                                <span className="pointer-events-none absolute right-1 bottom-1 rounded bg-slate-900/75 px-1.5 py-0.5 text-[9px] font-semibold text-white opacity-0 transition-opacity group-hover:opacity-100">
                                  Agrandir
                                </span>
                              </button>
                            )
                          ) : (
                            <span className="px-2 text-center text-[10px] font-medium text-slate-400">
                              {isDeviceOnline ? "Capture non supportée" : "Hors ligne"}
                            </span>
                          )}
                        </div>
                      )}

                      <div className="flex w-full flex-wrap items-center justify-between gap-1">
                        <span
                          className={`inline-flex items-center rounded border px-1 py-0.2 text-[10px] font-semibold ${powerInfo.badgeClass}`}
                        >
                          {powerInfo.label}
                        </span>
                        {device.battery && typeof device.battery.capacity === "number" && (
                          <span className="text-[10px] font-semibold text-slate-500">
                            {device.battery.capacity}%
                          </span>
                        )}
                      </div>

                      {assignedStudent && (
                        <span className="w-full truncate rounded bg-indigo-50 px-1 py-0.5 text-[10px] font-semibold text-indigo-700">
                          {assignedStudent}
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Barre Alimentation & Écran (pilotée par les capacités du provider) */}
              {(hasPowerControls || hasScreenControls) && (
                <div
                  id="workshop-tablets-power-bar"
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-100 bg-slate-50/80 px-2.5 py-2 text-[11px]"
                >
                  {hasPowerControls && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="inline-flex items-center gap-1 font-bold text-slate-700">
                        <PowerIcon className="h-3.5 w-3.5 text-amber-600" />
                        Alimentation :
                      </span>
                      {powerActions.includes("wakeup") && (
                        <button
                          id="workshop-tablets-power-wakeup"
                          type="button"
                          disabled={selectedCount === 0 || actionBusy}
                          onClick={() => handlePowerClick("wakeup")}
                          className="rounded-md border border-emerald-200 bg-white px-2 py-1 font-semibold text-emerald-700 hover:bg-emerald-50 disabled:opacity-45"
                          title="Envoyer une commande de démarrage (si compatible)"
                        >
                          Démarrer
                        </button>
                      )}
                      {powerActions.includes("reboot") && (
                        <button
                          id="workshop-tablets-power-reboot"
                          type="button"
                          disabled={selectedCount === 0 || actionBusy}
                          onClick={() => handlePowerClick("reboot")}
                          className="rounded-md border border-amber-200 bg-white px-2 py-1 font-semibold text-amber-700 hover:bg-amber-50 disabled:opacity-45"
                          title="Redémarrer les tablettes sélectionnées"
                        >
                          Redémarrer
                        </button>
                      )}
                      {powerActions.includes("shutdown") && (
                        <button
                          id="workshop-tablets-power-shutdown"
                          type="button"
                          disabled={selectedCount === 0 || actionBusy}
                          onClick={() => handlePowerClick("shutdown")}
                          className="rounded-md border border-rose-200 bg-white px-2 py-1 font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-45"
                          title="Éteindre les appareils sélectionnés (si compatible)"
                        >
                          Éteindre
                        </button>
                      )}
                    </div>
                  )}

                  {hasScreenControls && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-bold text-slate-700">Écran :</span>
                      {screenActions.includes("lock") && (
                        <button
                          id="workshop-tablets-screen-lock"
                          type="button"
                          disabled={selectedCount === 0 || actionBusy}
                          onClick={() => handleScreenClick("lock")}
                          className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-45"
                          title="Bloquer l'écran des tablettes sélectionnées"
                        >
                          <LockIcon className="h-3.5 w-3.5" />
                          Bloquer
                        </button>
                      )}
                      {screenActions.includes("unlock") && (
                        <button
                          id="workshop-tablets-screen-unlock"
                          type="button"
                          disabled={selectedCount === 0 || actionBusy}
                          onClick={() => handleScreenClick("unlock")}
                          className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-45"
                          title="Débloquer l'écran des tablettes sélectionnées"
                        >
                          <UnlockIcon className="h-3.5 w-3.5" />
                          Débloquer
                        </button>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* Barre Sites web (envoi libre + option navigation restreinte si supportée) */}
              {websitesEnabled && (
                <form
                  id="workshop-tablets-websites-bar"
                  onSubmit={handlePushCustomUrl}
                  className="flex flex-col gap-2 rounded-lg border border-slate-100 bg-slate-50/80 px-2.5 py-2 sm:flex-row sm:items-center"
                >
                  <div className="flex-1 min-w-0">
                    <label htmlFor="workshop-tablets-custom-url-input" className="sr-only">
                      Adresse web à ouvrir sur les tablettes sélectionnées
                    </label>
                    <input
                      id="workshop-tablets-custom-url-input"
                      type="text"
                      value={customUrl}
                      onChange={(event) => setCustomUrl(event.target.value)}
                      placeholder="https://... (pousser un site web vers les tablettes sélectionnées)"
                      className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-700 placeholder:text-slate-400 focus:outline-hidden focus:ring-2 focus:ring-sky-400"
                    />
                  </div>

                  {restrictedModeSupported && (
                    <label
                      htmlFor="workshop-tablets-secured-checkbox"
                      className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 text-[11px] font-semibold text-slate-700"
                      title="Ouvre le lien dans un navigateur qui limite la navigation à ce site (appliqué aussi lors de l'envoi par élève)."
                    >
                      <input
                        id="workshop-tablets-secured-checkbox"
                        type="checkbox"
                        checked={securedBrowsing}
                        onChange={(event) => onToggleSecuredBrowsing(event.target.checked)}
                        className="h-3.5 w-3.5 rounded border-slate-300 text-sky-600 focus:ring-sky-400"
                      />
                      Navigation restreinte
                    </label>
                  )}

                  <button
                    id="workshop-tablets-push-custom-url-button"
                    type="submit"
                    disabled={selectedCount === 0 || !customUrl.trim() || actionBusy}
                    className="inline-flex shrink-0 items-center justify-center gap-1 rounded-md border border-sky-600 bg-sky-600 px-2.5 py-1.5 text-[11px] font-bold text-white hover:bg-sky-700 disabled:opacity-45"
                  >
                    <SendIcon className="h-3.5 w-3.5" />
                    Ouvrir ({selectedCount})
                  </button>
                </form>
              )}
            </>
          )}
        </div>
      )}
      {zoomedDevice &&
        (() => {
          const zoomedKey = String(zoomedDevice.id);
          const zoomedStudent = studentByDeviceId.get(zoomedKey);
          const modalContent = (
            <div
              id="workshop-tablet-screenshot-modal"
              role="dialog"
              aria-modal="true"
              aria-label={`Aperçu de l'écran ${zoomedDevice.name}`}
              onClick={() => setZoomedDeviceId(null)}
              className="fixed inset-0 z-1000 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-xs"
            >
              <div
                onClick={(event) => event.stopPropagation()}
                className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-4 py-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <h4 className="text-sm font-extrabold text-slate-800">
                      Écran : {zoomedDevice.name}
                    </h4>
                    {zoomedStudent && (
                      <span className="rounded-full border border-indigo-200 bg-indigo-50 px-2 py-0.5 text-xs font-semibold text-indigo-700">
                        {zoomedStudent}
                      </span>
                    )}
                    <span className="text-[11px] text-slate-500">
                      Actualisation auto ({Math.round(screenshotPeriodMs / 1000)} s)
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      id="workshop-tablet-screenshot-modal-refresh"
                      type="button"
                      onClick={handleRefreshScreenshotsNow}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                    >
                      <RefreshIcon className="h-3.5 w-3.5" />
                      Actualiser
                    </button>
                    <button
                      id="workshop-tablet-screenshot-modal-close"
                      type="button"
                      onClick={() => setZoomedDeviceId(null)}
                      className="rounded-lg border border-slate-300 bg-white px-3 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                    >
                      Fermer
                    </button>
                  </div>
                </div>

                <div className="flex min-h-[320px] flex-1 items-center justify-center bg-slate-950 p-3">
                  {zoomedError ? (
                    <p className="text-sm font-medium text-slate-300">
                      Impossible de charger l'aperçu de l'écran (tablette en veille ou hors ligne).
                    </p>
                  ) : (
                    <img
                      id="workshop-tablet-screenshot-modal-image"
                      src={buildTabletScreenshotUrl(zoomedKey, 900, screenshotTick)}
                      alt={`Écran agrandi de ${zoomedDevice.name}`}
                      onError={() => setZoomedError(true)}
                      className="max-h-[75vh] max-w-full rounded object-contain"
                    />
                  )}
                </div>
              </div>
            </div>
          );

          if (typeof document !== "undefined" && document.body) {
            return createPortal(modalContent, document.body);
          }
          return modalContent;
        })()}
    </div>
  );
};

export default TabletFleetPanel;
