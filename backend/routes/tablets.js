const express = require('express');
const db = require('../db');
const {
  TabletProviderError,
  VALID_POWER_ACTIONS,
  VALID_SCREEN_ACTIONS,
} = require('../services/tablets/TabletProviderError');
const { getDefaultTabletProvider } = require('../services/tablets/providerRegistry');

const POWER_ACTION_LABELS = {
  wakeup: 'démarrage',
  shutdown: 'extinction',
  reboot: 'redémarrage',
};

const SCREEN_ACTION_LABELS = {
  lock: 'verrouillage',
  unlock: 'déverrouillage',
};

function handleProviderError(res, error, fallbackMessage) {
  if (error instanceof TabletProviderError) {
    return res.status(error.status || 502).json({
      error: error.message,
      code: error.code,
      details: error.details || undefined,
    });
  }

  return res.status(500).json({
    error: error?.message || fallbackMessage,
  });
}

function getProviderCapabilities(provider) {
  const status = typeof provider?.getStatus === 'function' ? provider.getStatus() : {};
  return status.capabilities || provider?.capabilities || {};
}

function createTabletsRouter(providerOrResolver = getDefaultTabletProvider) {
  const router = express.Router();

  const resolveProvider = () =>
    typeof providerOrResolver === 'function' ? providerOrResolver() : providerOrResolver;

  // Statut et capacités de l'opérateur de tablettes actif (sans jamais exposer de secrets)
  router.get('/status', (req, res) => {
    const provider = resolveProvider();
    res.json(provider.getStatus());
  });

  // Liste des tablettes depuis l'opérateur configuré
  router.get('/', async (req, res) => {
    const provider = resolveProvider();
    const status = provider.getStatus();

    if (!provider.isConfigured()) {
      return res.status(503).json({
        ...status,
        configured: false,
        devices: [],
        error:
          "Gestion du parc de tablettes non configurée sur ce serveur.",
      });
    }

    try {
      const forceRefresh = req.query.refresh === 'true' || req.query.refresh === '1';
      const devices = await provider.getDevices({ forceRefresh });
      return res.json({
        configured: true,
        provider: status.provider,
        label: status.label,
        capabilities: status.capabilities,
        devices,
        fetchedAt: new Date().toISOString(),
      });
    } catch (error) {
      return handleProviderError(
        res,
        error,
        'Impossible de récupérer la liste des tablettes.'
      );
    }
  });

  // Commande d'alimentation (Démarrer / Redémarrer / Éteindre)
  router.post('/power', async (req, res) => {
    const { deviceIds, action } = req.body || {};

    if (!Array.isArray(deviceIds) || deviceIds.length === 0) {
      return res.status(400).json({
        error: 'Veuillez sélectionner au moins une tablette.',
      });
    }

    if (!VALID_POWER_ACTIONS.has(action)) {
      return res.status(400).json({
        error: "Action d'alimentation invalide (wakeup, shutdown ou reboot attendu).",
      });
    }

    const provider = resolveProvider();
    const capabilities = getProviderCapabilities(provider);
    if (!Array.isArray(capabilities.power) || !capabilities.power.includes(action)) {
      return res.status(501).json({
        error: "Cette commande d'alimentation n'est pas prise en charge par l'opérateur configuré.",
        code: 'CAPABILITY_NOT_SUPPORTED',
      });
    }

    try {
      const result = await provider.sendPowerCommand(deviceIds, action);
      const count = Array.isArray(result.target) ? result.target.length : deviceIds.length;
      const actionLabel = POWER_ACTION_LABELS[action] || action;
      return res.json({
        ...result,
        message: `Commande de ${actionLabel} envoyée à ${count} ${count > 1 ? 'tablettes' : 'tablette'}.`,
      });
    } catch (error) {
      return handleProviderError(
        res,
        error,
        "Erreur lors de l'envoi de la commande d'alimentation."
      );
    }
  });

  // Pousser une ou plusieurs URLs sur le navigateur des tablettes
  router.post('/websites', async (req, res) => {
    const { deviceIds, url, urls, secured = false, androidDeviceIds } = req.body || {};
    const targetUrls = Array.isArray(urls) ? urls : url ? [url] : [];

    if (!Array.isArray(deviceIds) || deviceIds.length === 0) {
      return res.status(400).json({
        error: 'Veuillez sélectionner au moins une tablette.',
      });
    }

    if (targetUrls.length === 0) {
      return res.status(400).json({
        error: 'Veuillez indiquer une adresse web à ouvrir sur la tablette.',
      });
    }

    const provider = resolveProvider();
    const capabilities = getProviderCapabilities(provider);
    if (!capabilities.websites?.enabled) {
      return res.status(501).json({
        error: "L'ouverture de liens web n'est pas prise en charge par l'opérateur configuré.",
        code: 'CAPABILITY_NOT_SUPPORTED',
      });
    }

    try {
      const effectiveSecured = Boolean(secured) && Boolean(capabilities.websites?.restrictedMode);
      const result = await provider.pushWebsites(deviceIds, targetUrls, {
        secured: effectiveSecured,
        androidDeviceIds,
      });
      const count = Array.isArray(result.target) ? result.target.length : deviceIds.length;
      return res.json({
        ...result,
        message: `Lien envoyé vers ${count} ${count > 1 ? 'tablettes' : 'tablette'}.`,
      });
    } catch (error) {
      return handleProviderError(
        res,
        error,
        "Erreur lors de l'envoi du lien vers la tablette."
      );
    }
  });

  // Verrouiller / Déverrouiller l'écran des tablettes
  router.post('/screen', async (req, res) => {
    const { deviceIds, action } = req.body || {};

    if (!Array.isArray(deviceIds) || deviceIds.length === 0) {
      return res.status(400).json({
        error: 'Veuillez sélectionner au moins une tablette.',
      });
    }

    if (!VALID_SCREEN_ACTIONS.has(action)) {
      return res.status(400).json({
        error: "Action d'écran invalide (lock ou unlock attendu).",
      });
    }

    const provider = resolveProvider();
    const capabilities = getProviderCapabilities(provider);
    if (!Array.isArray(capabilities.screen) || !capabilities.screen.includes(action)) {
      return res.status(501).json({
        error: "Le contrôle de l'écran n'est pas pris en charge par l'opérateur configuré.",
        code: 'CAPABILITY_NOT_SUPPORTED',
      });
    }

    try {
      const result = await provider.sendScreenLock(deviceIds, action);
      const count = Array.isArray(result.target) ? result.target.length : deviceIds.length;
      const actionLabel = SCREEN_ACTION_LABELS[action] || action;
      return res.json({
        ...result,
        message: `Commande de ${actionLabel} de l'écran envoyée à ${count} ${count > 1 ? 'tablettes' : 'tablette'}.`,
      });
    } catch (error) {
      return handleProviderError(
        res,
        error,
        "Erreur lors de l'envoi de la commande d'écran."
      );
    }
  });

  // Aperçu d'écran en direct d'une tablette (proxy binaire image authentifié)
  router.get('/:deviceId/screenshot', async (req, res) => {
    const deviceId = String(req.params.deviceId || '').trim();
    if (!deviceId) {
      return res.status(400).json({ error: 'Identifiant tablette invalide.' });
    }

    const provider = resolveProvider();
    if (!provider.isConfigured()) {
      return res.status(503).json({
        error: 'Gestion du parc de tablettes non configurée sur ce serveur.',
        code: 'TABLETS_NOT_CONFIGURED',
      });
    }

    const capabilities = getProviderCapabilities(provider);
    if (!capabilities.screenshots?.enabled || typeof provider.getDeviceScreenshot !== 'function') {
      return res.status(501).json({
        error: "L'aperçu d'écran n'est pas pris en charge par l'opérateur configuré.",
        code: 'CAPABILITY_NOT_SUPPORTED',
      });
    }

    const parsedSize = Number(req.query.size);
    const size = Number.isFinite(parsedSize)
      ? Math.min(1600, Math.max(60, Math.round(parsedSize)))
      : 240;

    try {
      const result = await provider.getDeviceScreenshot(deviceId, { size });
      res.setHeader('Content-Type', result.contentType || 'image/jpeg');
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
      return res.status(200).send(result.buffer);
    } catch (error) {
      return handleProviderError(
        res,
        error,
        "Impossible de récupérer l'aperçu d'écran de la tablette."
      );
    }
  });

  // Récupérer les associations élève <-> tablette (filtrées par opérateur actif et optionnellement par classId)
  router.get('/assignments', (req, res) => {
    const provider = resolveProvider();
    const activeProviderName = String(
      req.query.provider || provider.provider || 'neos'
    ).trim();

    const rawClassId = req.query.classId;
    if (rawClassId !== undefined && rawClassId !== '') {
      const classId = Number(rawClassId);
      if (!Number.isInteger(classId) || classId <= 0) {
        return res.status(400).json({ error: 'classId invalide.' });
      }

      return db.all(
        `
          SELECT st.student_id, CAST(st.device_id AS TEXT) AS device_id, st.device_name, st.provider, st.updated_at
          FROM student_tablets st
          INNER JOIN students s ON s.id = st.student_id
          WHERE s.class_id = ? AND st.provider = ?
          ORDER BY st.student_id ASC
        `,
        [classId, activeProviderName],
        (err, rows) => {
          if (err) return res.status(500).json({ error: err.message });
          return res.json(rows || []);
        }
      );
    }

    return db.all(
      `
        SELECT student_id, CAST(device_id AS TEXT) AS device_id, device_name, provider, updated_at
        FROM student_tablets
        WHERE provider = ?
        ORDER BY student_id ASC
      `,
      [activeProviderName],
      (err, rows) => {
        if (err) return res.status(500).json({ error: err.message });
        return res.json(rows || []);
      }
    );
  });

  // Associer ou dissocier une tablette (identifiant texte agnostique) pour un élève
  router.put('/assignments/:studentId', (req, res) => {
    const studentId = Number(req.params.studentId);
    if (!Number.isInteger(studentId) || studentId <= 0) {
      return res.status(400).json({ error: 'Identifiant élève invalide.' });
    }

    const provider = resolveProvider();
    const activeProviderName = String(
      req.body?.provider || provider.provider || 'neos'
    ).trim();

    const rawDeviceId = req.body?.deviceId;
    const deviceId =
      rawDeviceId === null || rawDeviceId === undefined ? '' : String(rawDeviceId).trim();
    const deviceName = String(req.body?.deviceName || '').trim();

    // Dissociation
    if (!deviceId) {
      return db.run(
        'DELETE FROM student_tablets WHERE student_id = ?',
        [studentId],
        (deleteErr) => {
          if (deleteErr) return res.status(500).json({ error: deleteErr.message });
          return res.json({
            student_id: studentId,
            device_id: null,
            device_name: '',
            provider: activeProviderName,
            unassigned: true,
          });
        }
      );
    }

    db.get('SELECT id, class_id FROM students WHERE id = ?', [studentId], (studentErr, student) => {
      if (studentErr) return res.status(500).json({ error: studentErr.message });
      if (!student) return res.status(404).json({ error: 'Élève introuvable.' });

      const updatedAt = new Date().toISOString();

      db.serialize(() => {
        // Libérer la tablette si un autre élève de la même classe l'utilisait déjà sur le même opérateur
        if (student.class_id) {
          db.run(
            `
              DELETE FROM student_tablets
              WHERE CAST(device_id AS TEXT) = ?
                AND provider = ?
                AND student_id != ?
                AND student_id IN (SELECT id FROM students WHERE class_id = ?)
            `,
            [deviceId, activeProviderName, studentId, student.class_id],
            () => {}
          );
        }

        db.run(
          `
            INSERT INTO student_tablets (student_id, device_id, device_name, provider, updated_at)
            VALUES (?, ?, ?, ?, ?)
            ON CONFLICT(student_id) DO UPDATE SET
              device_id = excluded.device_id,
              device_name = excluded.device_name,
              provider = excluded.provider,
              updated_at = excluded.updated_at
          `,
          [studentId, deviceId, deviceName, activeProviderName, updatedAt],
          (upsertErr) => {
            if (upsertErr) return res.status(500).json({ error: upsertErr.message });
            return res.json({
              student_id: studentId,
              device_id: deviceId,
              device_name: deviceName,
              provider: activeProviderName,
              updated_at: updatedAt,
            });
          }
        );
      });
    });
  });

  // Réinitialiser toutes les associations tablettes d'une classe
  router.delete('/assignments', (req, res) => {
    const rawClassId = req.query.classId;
    if (!rawClassId) {
      return res.status(400).json({ error: 'Le paramètre classId est requis.' });
    }

    const classId = Number(rawClassId);
    if (!Number.isInteger(classId) || classId <= 0) {
      return res.status(400).json({ error: 'classId invalide.' });
    }

    return db.run(
      'DELETE FROM student_tablets WHERE student_id IN (SELECT id FROM students WHERE class_id = ?)',
      [classId],
      function onDelete(err) {
        if (err) return res.status(500).json({ error: err.message });
        return res.json({ deleted: this.changes });
      }
    );
  });

  return router;
}

const defaultRouter = createTabletsRouter();
defaultRouter.createTabletsRouter = createTabletsRouter;

module.exports = defaultRouter;
