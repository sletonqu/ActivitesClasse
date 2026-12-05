// Route CRUD pour les résultats
const express = require('express');
const router = express.Router();
const db = require('../db');

const RESULT_BASE_COLUMNS = [
  'r.id',
  'r.student_id',
  'r.activity_id',
  'r.score',
  'r.activity_level',
  'r.activity_level_label',
  'r.completed_at',
  'r.game_state_summary',
  'r.screenshot_path',
];

const RESULT_FULL_COLUMNS = [
  'r.id',
  'r.student_id',
  'r.activity_id',
  'r.score',
  'r.activity_level',
  'r.activity_level_label',
  'r.completed_at',
  'r.game_state',
  'r.game_state_summary',
  'r.screenshot_path',
];

function parsePositiveIntFilter(rawValue, paramName) {
  if (rawValue === undefined || rawValue === null) {
    return null;
  }

  const normalized = String(rawValue).trim();
  if (!normalized) {
    return null;
  }

  if (!/^\d+$/.test(normalized)) {
    const error = new Error(`Le paramètre ${paramName} doit être un entier positif.`);
    error.statusCode = 400;
    throw error;
  }

  const parsed = Number(normalized);
  if (!Number.isSafeInteger(parsed) || parsed <= 0) {
    const error = new Error(`Le paramètre ${paramName} doit être un entier positif.`);
    error.statusCode = 400;
    throw error;
  }

  return parsed;
}

function parseIncludeGameStateFilter(rawValue) {
  if (rawValue === undefined || rawValue === null) {
    return true;
  }

  const normalized = String(rawValue).trim().toLowerCase();
  if (!normalized || normalized === 'true' || normalized === '1') {
    return true;
  }

  if (normalized === 'false' || normalized === '0') {
    return false;
  }

  const error = new Error('Le paramètre includeGameState doit être "true" ou "false".');
  error.statusCode = 400;
  throw error;
}

function buildResultsListQuery(query = {}) {
  const classId = parsePositiveIntFilter(query.classId ?? query.class_id, 'classId');
  const studentId = parsePositiveIntFilter(query.studentId ?? query.student_id, 'studentId');
  const activityId = parsePositiveIntFilter(query.activityId ?? query.activity_id, 'activityId');
  const groupId = parsePositiveIntFilter(query.groupId ?? query.group_id, 'groupId');
  const includeGameState = parseIncludeGameStateFilter(
    query.includeGameState ?? query.include_game_state
  );

  const columns = includeGameState ? RESULT_FULL_COLUMNS : RESULT_BASE_COLUMNS;
  const needsStudentJoin = classId !== null || groupId !== null;

  const conditions = [];
  const params = [];

  if (studentId !== null) {
    conditions.push('r.student_id = ?');
    params.push(studentId);
  }

  if (activityId !== null) {
    conditions.push('r.activity_id = ?');
    params.push(activityId);
  }

  if (classId !== null) {
    conditions.push('s.class_id = ?');
    params.push(classId);
  }

  if (groupId !== null) {
    conditions.push('s.group_id = ?');
    params.push(groupId);
  }

  let sql = `SELECT ${columns.join(', ')} FROM results r`;
  if (needsStudentJoin) {
    sql += ' INNER JOIN students s ON s.id = r.student_id';
  }
  if (conditions.length > 0) {
    sql += ` WHERE ${conditions.join(' AND ')}`;
  }

  return { sql, params, includeGameState };
}

// CRUD Results (filtrage SQL optionnel : classId, studentId, activityId, groupId, includeGameState)
router.get('/', (req, res) => {
  let querySpec;
  try {
    querySpec = buildResultsListQuery(req.query);
  } catch (err) {
    return res.status(err.statusCode || 400).json({ error: err.message });
  }

  db.all(querySpec.sql, querySpec.params, (err, rows) => {
    if (err) return res.status(500).json({ error: err.message });
    res.json(rows);
  });
});

router.buildResultsListQuery = buildResultsListQuery;

// GET dernier état de jeu pour un élève + activité donnés
router.get('/game-state', (req, res) => {
  const { student_id, activity_id } = req.query;
  if (!student_id || !activity_id) {
    return res.status(400).json({ error: 'Les paramètres student_id et activity_id sont requis.' });
  }
  db.get(
    'SELECT * FROM results WHERE student_id = ? AND activity_id = ? ORDER BY id DESC LIMIT 1',
    [student_id, activity_id],
    (err, row) => {
      if (err) return res.status(500).json({ error: err.message });
      if (!row) return res.status(404).json({ error: 'Aucun résultat trouvé pour cet élève et cette activité.' });
      res.json(row);
    }
  );
});

const {
  saveScreenshot,
  deleteScreenshotFile,
} = require('../utils/screenshotStorage');

router.post('/', (req, res) => {
  const { student_id, activity_id, score, activity_level, activity_level_label, completed_at, game_state, game_state_summary, screenshot } = req.body;
  
  const screenshotPath = saveScreenshot(screenshot);

  db.run(
    'INSERT INTO results (student_id, activity_id, score, activity_level, activity_level_label, completed_at, game_state, game_state_summary, screenshot_path) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
    [student_id, activity_id, score, activity_level || null, activity_level_label || null, completed_at, game_state || null, game_state_summary || null, screenshotPath],
    function(err) {
      if (err) return res.status(500).json({ error: err.message });
      res.json({ id: this.lastID });
    }
  );
});


// GET result by id
router.get('/:id', (req, res) => {
  db.get('SELECT * FROM results WHERE id = ?', [req.params.id], (err, row) => {
    if (err) return res.status(500).json({ error: err.message });
    if (!row) return res.status(404).json({ error: 'Résultat non trouvé' });
    res.json(row);
  });
});

// PUT update result
router.put('/:id', (req, res) => {
  const { student_id, activity_id, score, activity_level, activity_level_label, completed_at, game_state, game_state_summary, screenshot } = req.body;
  
  if (screenshot) {
    db.get('SELECT screenshot_path FROM results WHERE id = ?', [req.params.id], (getErr, row) => {
      const screenshotPath = saveScreenshot(screenshot);
      if (row && row.screenshot_path && row.screenshot_path !== screenshotPath) {
        deleteScreenshotFile(row.screenshot_path);
      }
      const query = 'UPDATE results SET student_id = ?, activity_id = ?, score = ?, activity_level = ?, activity_level_label = ?, completed_at = ?, game_state = ?, game_state_summary = ?, screenshot_path = ? WHERE id = ?';
      const params = [student_id, activity_id, score, activity_level || null, activity_level_label || null, completed_at, game_state || null, game_state_summary || null, screenshotPath, req.params.id];

      db.run(query, params, function(err) {
        if (err) return res.status(500).json({ error: err.message });
        res.json({ updated: this.changes });
      });
    });
    return;
  }

  const query = 'UPDATE results SET student_id = ?, activity_id = ?, score = ?, activity_level = ?, activity_level_label = ?, completed_at = ?, game_state = ?, game_state_summary = ? WHERE id = ?';
  const params = [student_id, activity_id, score, activity_level || null, activity_level_label || null, completed_at, game_state || null, game_state_summary || null, req.params.id];

  db.run(query, params, function(err) {
    if (err) return res.status(500).json({ error: err.message });
    res.json({ updated: this.changes });
  });
});

// DELETE result
router.delete('/:id', (req, res) => {
  db.get('SELECT screenshot_path FROM results WHERE id = ?', [req.params.id], (getErr, row) => {
    if (getErr) return res.status(500).json({ error: getErr.message });
    if (row && row.screenshot_path) {
      deleteScreenshotFile(row.screenshot_path);
    }
    db.run('DELETE FROM results WHERE id = ?', [req.params.id], function(err) {
      if (err) return res.status(500).json({ error: err.message });
      res.json({ deleted: this.changes });
    });
  });
});

module.exports = router;
