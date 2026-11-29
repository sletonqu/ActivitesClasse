const express = require('express');
const router = express.Router();
const db = require('../db');
const { createFocusToken, verifyFocusToken } = require('../utils/focusToken');

/**
 * POST /api/focus/tokens
 * Génère des jetons Focus pour une liste d'élèves
 */
router.post('/tokens', (req, res) => {
  const { classId, groupId, activityId, studentIds, expiresInHours } = req.body || {};

  if (!classId || !groupId || !activityId || !Array.isArray(studentIds) || studentIds.length === 0) {
    return res.status(400).json({
      error: 'Paramètres manquants : classId, groupId, activityId et studentIds (tableau non vide) sont requis.',
    });
  }

  const tokens = studentIds.map((studentId) => {
    const token = createFocusToken({
      studentId,
      activityId,
      classId,
      groupId,
      expiresInHours: Number(expiresInHours) || 24,
    });
    return {
      studentId: Number(studentId),
      token,
    };
  });

  res.json({ tokens });
});

/**
 * GET /api/focus/session
 * Valide un jeton Focus et renvoie les données nécessaires à l'exercice
 */
router.get('/session', (req, res) => {
  const token = req.query.token || req.headers['x-focus-token'];

  const verification = verifyFocusToken(token);
  if (!verification.valid) {
    return res.status(401).json({
      error: verification.error || 'Jeton de session Focus invalide ou expiré.',
    });
  }

  const { studentId, activityId, classId, groupId } = verification.payload;

  // Récupération de l'élève
  db.get('SELECT id, name, firstname, class_id, group_id FROM students WHERE id = ?', [studentId], (errStudent, student) => {
    if (errStudent) return res.status(500).json({ error: errStudent.message });
    if (!student) return res.status(404).json({ error: 'Élève introuvable.' });

    // Récupération de l'activité
    db.get('SELECT id, title, description, content, status, js_file, discipline, category FROM activities WHERE id = ?', [activityId], (errAct, activity) => {
      if (errAct) return res.status(500).json({ error: errAct.message });
      if (!activity) return res.status(404).json({ error: 'Activité introuvable.' });

      // Récupération de la classe et du groupe pour l'affichage de l'en-tête
      db.get('SELECT name FROM classes WHERE id = ?', [classId], (errClass, classRow) => {
        if (errClass) return res.status(500).json({ error: errClass.message });

        db.get('SELECT name, color FROM groups WHERE id = ?', [groupId], (errGroup, groupRow) => {
          if (errGroup) return res.status(500).json({ error: errGroup.message });

          let parsedContent = {};
          if (activity.content) {
            try {
              parsedContent = typeof activity.content === 'string' ? JSON.parse(activity.content) : activity.content;
            } catch (e) {
              console.error('Erreur parsing JSON content activité:', e);
              parsedContent = {};
            }
          }

          res.json({
            student,
            activity: {
              ...activity,
              content: parsedContent,
            },
            className: classRow ? classRow.name : '',
            groupName: groupRow ? groupRow.name : '',
            groupColor: groupRow ? groupRow.color : null,
            token,
          });
        });
      });
    });
  });
});

module.exports = router;
