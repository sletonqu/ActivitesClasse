// Import/Export de données (CSV)
const express = require('express');
const router = express.Router();
const db = require('../db');

function parseCsvTable(csvText) {
  const text = String(csvText || '');
  const rows = [];
  const rawLines = text.split(/\r?\n/).map((line) => line.trim()).filter((line) => line.length > 0);
  const delimiter =
    rawLines.length > 0 && (rawLines[0].match(/;/g) || []).length > (rawLines[0].match(/,/g) || []).length
      ? ';'
      : ',';

  let row = [];
  let field = '';
  let inQuotes = false;
  let lineNumber = 1;
  let rowStartLine = 1;

  for (let i = 0; i < text.length; i += 1) {
    const char = text[i];

    if (char === '"') {
      if (inQuotes && text[i + 1] === '"') {
        field += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
      continue;
    }

    if (char === delimiter && !inQuotes) {
      row.push(field);
      field = '';
      continue;
    }

    if (char === '\n' || char === '\r') {
      if (inQuotes) {
        field += '\n';
      } else {
        row.push(field);
        field = '';

        const hasAnyValue = row.some((cell) => String(cell).trim().length > 0);
        if (hasAnyValue) {
          rows.push({ cols: row, line: rowStartLine });
        }
        row = [];
      }

      if (char === '\r' && text[i + 1] === '\n') {
        i += 1;
      }

      lineNumber += 1;
      rowStartLine = lineNumber;
      continue;
    }

    field += char;
  }

  if (inQuotes) {
    throw new Error(`CSV invalide: guillemet non fermé (ligne ${rowStartLine})`);
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field);
    const hasAnyValue = row.some((cell) => String(cell).trim().length > 0);
    if (hasAnyValue) {
      rows.push({ cols: row, line: rowStartLine });
    }
  }

  if (rows.length < 2) {
    return { headers: [], dataRows: [] };
  }

  const expectedColumnCount = rows[0].cols.length;
  for (let i = 1; i < rows.length; i += 1) {
    const currentColumnCount = rows[i].cols.length;
    if (currentColumnCount !== expectedColumnCount) {
      throw new Error(
        `CSV invalide: nombre de colonnes incorrect a la ligne ${rows[i].line} (attendu ${expectedColumnCount}, recu ${currentColumnCount})`
      );
    }
  }

  const headers = rows[0].cols.map((h) => String(h).trim().toLowerCase().replace(/^\uFEFF/, ''));
  const dataRows = rows.slice(1);

  return { headers, dataRows };
}

function normalizeCsvHeaderKey(value) {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

function parseCsvRows(csvText) {
  const { headers, dataRows } = parseCsvTable(csvText);
  if (dataRows.length === 0) {
    return [];
  }

  const idxName = headers.indexOf('name');
  const idxFirstname = headers.indexOf('firstname');
  const idxClassId = headers.indexOf('class_id');
  const idxGroupId = headers.indexOf('group_id');
  const idxGroupName = headers.indexOf('group_name');

  if (idxName === -1 || idxFirstname === -1) {
    throw new Error('CSV invalide: colonnes name et firstname obligatoires');
  }

  return dataRows.map((row) => {
    const cols = row.cols;
    const getCol = (idx) => {
      if (idx === -1 || idx >= cols.length) return '';
      return String(cols[idx]).trim();
    };

    return {
      name: getCol(idxName),
      firstname: getCol(idxFirstname),
      class_id: idxClassId === -1 || getCol(idxClassId) === '' ? null : Number(getCol(idxClassId)),
      group_id: idxGroupId === -1 || getCol(idxGroupId) === '' ? null : getCol(idxGroupId),
      group_name: idxGroupName === -1 ? '' : getCol(idxGroupName),
    };
  });
}

function allAsync(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.all(sql, params, (err, rows) => {
      if (err) return reject(err);
      resolve(rows);
    });
  });
}

function getAsync(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.get(sql, params, (err, row) => {
      if (err) return reject(err);
      resolve(row || null);
    });
  });
}

function runAsync(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.run(sql, params, function onRun(err) {
      if (err) return reject(err);
      resolve({ lastID: this.lastID, changes: this.changes });
    });
  });
}

async function resolveStudentImportReferences({ class_id, group_id, group_name }) {
  let resolvedClassId =
    class_id === undefined || class_id === null || class_id === '' ? null : Number(class_id);

  if (resolvedClassId !== null && Number.isNaN(resolvedClassId)) {
    throw new Error('class_id invalide');
  }

  let resolvedGroupId = null;
  const normalizedGroupName = String(group_name || '').trim();

  if (group_id !== undefined && group_id !== null && group_id !== '') {
    const parsedGroupId = Number(group_id);
    if (Number.isNaN(parsedGroupId)) {
      throw new Error('group_id invalide');
    }

    const groupRow = await getAsync('SELECT id, class_id FROM groups WHERE id = ?', [parsedGroupId]);
    if (!groupRow) {
      throw new Error(`Groupe introuvable pour group_id ${group_id}`);
    }

    if (resolvedClassId !== null && String(groupRow.class_id) !== String(resolvedClassId)) {
      throw new Error("Le groupe indiqué n'appartient pas à la classe ciblée");
    }

    resolvedClassId = resolvedClassId ?? groupRow.class_id;
    resolvedGroupId = groupRow.id;
  } else if (normalizedGroupName) {
    if (resolvedClassId === null) {
      throw new Error(`class_id obligatoire pour résoudre le groupe \"${normalizedGroupName}\"`);
    }

    const groupRow = await getAsync(
      'SELECT id, class_id FROM groups WHERE LOWER(name) = LOWER(?) AND class_id = ?',
      [normalizedGroupName, resolvedClassId]
    );

    if (!groupRow) {
      throw new Error(
        `Groupe introuvable pour le nom \"${normalizedGroupName}\" dans la classe ${resolvedClassId}`
      );
    }

    resolvedGroupId = groupRow.id;
  }

  return {
    classId: resolvedClassId,
    groupId: resolvedGroupId,
  };
}

function parseGlobalCsvRows(csvText) {
  const { headers, dataRows } = parseCsvTable(csvText);
  if (dataRows.length === 0) return [];

  const idxEntity = headers.indexOf('entity');
  if (idxEntity === -1) {
    throw new Error('CSV global invalide: colonne entity obligatoire');
  }

  const getVal = (cols, key) => {
    const idx = headers.indexOf(key);
    if (idx === -1 || idx >= cols.length) return '';
    return String(cols[idx]).trim();
  };

  return dataRows.map((row) => {
    const cols = row.cols;
    return {
      entity: getVal(cols, 'entity').toLowerCase(),
      name: getVal(cols, 'name'),
      email: getVal(cols, 'email'),
      password: getVal(cols, 'password'),
      firstname: getVal(cols, 'firstname'),
      teacher_id: getVal(cols, 'teacher_id'),
      class_id: getVal(cols, 'class_id'),
      group_id: getVal(cols, 'group_id'),
      group_name: getVal(cols, 'group_name'),
      color: getVal(cols, 'color'),
      title: getVal(cols, 'title'),
      description: getVal(cols, 'description'),
      content: getVal(cols, 'content'),
      status: getVal(cols, 'status'),
      js_file: getVal(cols, 'js_file'),
      discipline: getVal(cols, 'discipline'),
      category: getVal(cols, 'category'),
      student_id: getVal(cols, 'student_id'),
      activity_id: getVal(cols, 'activity_id'),
      score: getVal(cols, 'score'),
      completed_at: getVal(cols, 'completed_at'),
      activity_level: getVal(cols, 'activity_level'),
      activity_level_label: getVal(cols, 'activity_level_label'),
      game_state: getVal(cols, 'game_state'),
      game_state_summary: getVal(cols, 'game_state_summary'),
    };
  });
}

function parseWordsCsvRows(csvText) {
  const { headers, dataRows } = parseCsvTable(csvText);
  if (dataRows.length === 0) {
    return [];
  }

  const normalizedHeaders = headers.map(normalizeCsvHeaderKey);
  const findIndex = (...keys) =>
    normalizedHeaders.findIndex((header) =>
      keys.some((key) => header === normalizeCsvHeaderKey(key))
    );

  const idxWord = findIndex('mot', 'word');
  const idxEchelon = findIndex('echelondb', 'echelon');
  const idxNature = findIndex('nature');
  const idxCategory = findIndex('categorie', 'category');
  const idxClass = findIndex('classe', 'class');
  const idxLevel = findIndex('niveau', 'level');

  if (idxWord === -1) {
    throw new Error('CSV mots invalide: colonne Mot obligatoire');
  }

  return dataRows.map((row) => {
    const cols = row.cols;
    const getCol = (idx) => {
      if (idx === -1 || idx >= cols.length) return '';
      return String(cols[idx]).trim();
    };

    const echelonValue = getCol(idxEchelon);
    const levelValue = getCol(idxLevel);

    return {
      word: getCol(idxWord),
      echelon_db: echelonValue === '' ? null : Number(echelonValue),
      nature: getCol(idxNature),
      category: getCol(idxCategory),
      school_class: getCol(idxClass),
      level: levelValue === '' ? null : Number(levelValue),
    };
  });
}

router.post('/csv', (req, res) => {
  (async () => {
    try {
      const { csv, students, class_id } = req.body || {};
      const forcedClassId =
        class_id === undefined || class_id === null || class_id === '' ? null : Number(class_id);
      if (forcedClassId !== null && Number.isNaN(forcedClassId)) {
        return res.status(400).json({ error: 'class_id invalide' });
      }

      let parsedRows = [];
      if (Array.isArray(students)) {
        parsedRows = students.map((s) => ({
          name: String(s?.name || '').trim(),
          firstname: String(s?.firstname || '').trim(),
          class_id:
            s?.class_id === undefined || s?.class_id === null || s?.class_id === ''
              ? null
              : Number(s.class_id),
          group_id:
            s?.group_id === undefined || s?.group_id === null || s?.group_id === ''
              ? null
              : s.group_id,
          group_name: String(s?.group_name || '').trim(),
        }));
      } else if (typeof csv === 'string') {
        parsedRows = parseCsvRows(csv);
      } else {
        return res.status(400).json({
          error: 'Format invalide. Envoyer soit { csv: "..." } soit { students: [...] }',
        });
      }

      const validRows = parsedRows
        .filter((r) => r.name && r.firstname)
        .map((r) => ({
          ...r,
          class_id: forcedClassId !== null ? forcedClassId : r.class_id,
        }));
      if (validRows.length === 0) {
        return res.status(400).json({ error: 'Aucune ligne valide à importer' });
      }

      const existing = await allAsync('SELECT name, firstname, class_id FROM students');
      const existingKeys = new Set(
        existing.map((row) => `${String(row.class_id)}::${String(row.name).toLowerCase()}::${String(row.firstname).toLowerCase()}`)
      );

      const payloadKeys = new Set();
      let inserted = 0;
      let skippedDuplicates = 0;

      for (const row of validRows) {
        const { classId, groupId } = await resolveStudentImportReferences(row);
        const key = `${String(classId)}::${row.name.toLowerCase()}::${row.firstname.toLowerCase()}`;

        if (existingKeys.has(key) || payloadKeys.has(key)) {
          skippedDuplicates += 1;
          continue;
        }

        await runAsync(
          'INSERT INTO students (name, firstname, class_id, group_id) VALUES (?, ?, ?, ?)',
          [row.name, row.firstname, classId, groupId]
        );

        payloadKeys.add(key);
        inserted += 1;
      }

      return res.json({
        imported: inserted,
        skippedDuplicates,
        received: parsedRows.length,
        valid: validRows.length,
      });
    } catch (err) {
      return res.status(500).json({ error: err.message });
    }
  })();
});

router.get('/csv', (req, res) => {
  res.status(405).json({ error: 'Utiliser POST /api/import/csv pour importer' });
});

router.post('/words-csv', (req, res) => {
  (async () => {
    try {
      const { csv } = req.body || {};
      if (typeof csv !== 'string') {
        return res.status(400).json({ error: 'Body attendu: { csv: "..." }' });
      }

      const parsedRows = parseWordsCsvRows(csv);
      const validRows = parsedRows.filter((row) => row.word);

      if (validRows.length === 0) {
        return res.status(400).json({ error: 'Aucune ligne valide à importer' });
      }

      const existingWords = await allAsync(
        'SELECT word, echelon_db, nature, category, school_class, level FROM words'
      );
      const buildWordKey = (row) =>
        [
          String(row.word || '').trim().toLowerCase(),
          row.echelon_db ?? '',
          String(row.nature || '').trim().toLowerCase(),
          String(row.category || '').trim().toLowerCase(),
          String(row.school_class || '').trim().toLowerCase(),
          row.level ?? '',
        ].join('::');

      const existingKeys = new Set(existingWords.map(buildWordKey));
      const payloadKeys = new Set();
      let inserted = 0;
      let skippedDuplicates = 0;

      await runAsync('BEGIN TRANSACTION');
      try {
        for (const row of validRows) {
          const normalizedRow = {
            word: String(row.word || '').trim(),
            echelon_db: Number.isNaN(row.echelon_db) ? null : row.echelon_db,
            nature: String(row.nature || '').trim(),
            category: String(row.category || '').trim(),
            school_class: String(row.school_class || '').trim(),
            level: Number.isNaN(row.level) ? null : row.level,
          };

          const key = buildWordKey(normalizedRow);
          if (existingKeys.has(key) || payloadKeys.has(key)) {
            skippedDuplicates += 1;
            continue;
          }

          await runAsync(
            `INSERT INTO words (word, echelon_db, nature, category, school_class, level, source)
             VALUES (?, ?, ?, ?, ?, ?, ?)`,
            [
              normalizedRow.word,
              normalizedRow.echelon_db,
              normalizedRow.nature,
              normalizedRow.category,
              normalizedRow.school_class,
              normalizedRow.level,
              'Dubois-Buyse',
            ]
          );

          payloadKeys.add(key);
          inserted += 1;
        }

        await runAsync('COMMIT');
      } catch (insertErr) {
        await runAsync('ROLLBACK');
        throw insertErr;
      }

      const totalRow = await getAsync('SELECT COUNT(*) AS total FROM words');

      return res.json({
        received: parsedRows.length,
        valid: validRows.length,
        imported: inserted,
        skippedDuplicates,
        totalWordsInDb: totalRow?.total ?? 0,
      });
    } catch (err) {
      return res.status(500).json({ error: err.message });
    }
  })();
});

router.post('/global-csv', (req, res) => {
  (async () => {
    try {
      const { csv } = req.body || {};
      if (typeof csv !== 'string') {
        return res.status(400).json({ error: 'Body attendu: { csv: "..." }' });
      }

      const rows = parseGlobalCsvRows(csv);
      if (rows.length === 0) {
        return res.status(400).json({ error: 'Aucune ligne à importer' });
      }

      const teacherRows = rows.filter((r) => r.entity === 'teacher');
      const classRows = rows.filter((r) => r.entity === 'class');
      const groupRows = rows.filter((r) => r.entity === 'group');
      const studentRows = rows.filter((r) => r.entity === 'student');
      const activityRows = rows.filter((r) => r.entity === 'activity');
      const resultRows = rows.filter((r) => r.entity === 'result');

      // Correspondances pour les anciens fichiers où certains IDs parents étaient omis
      const classReferencedTeacherIds = [
        ...new Set(classRows.map((c) => Number(c.teacher_id)).filter((id) => !Number.isNaN(id) && id > 0)),
      ];
      const referencedClassIds = [
        ...new Set(
          [...groupRows.map((g) => Number(g.class_id)), ...studentRows.map((s) => Number(s.class_id))].filter(
            (id) => !Number.isNaN(id) && id > 0
          )
        ),
      ];
      const resultReferencedStudentIds = [
        ...new Set(resultRows.map((r) => Number(r.student_id)).filter((id) => !Number.isNaN(id) && id > 0)),
      ].sort((a, b) => a - b);
      const legacyActivityIds = [
        3, 8, 9, 18, 19, 20, 21, 22, 23, 28, 33, 34, 35, 37, 38, 39, 42, 43, 44, 45, 46, 47, 48, 49, 50,
        51, 52, 55, 56, 57, 58, 59, 60, 61, 62, 63, 64, 65, 66, 67, 68, 69, 70,
      ];

      const teacherIdMap = new Map();
      const teacherByNameMap = new Map();
      const classIdMap = new Map();
      const groupIdMap = new Map();
      const groupKeyMap = new Map();
      const studentIdMap = new Map();
      const activityIdMap = new Map();

      let teachersImported = 0;
      let classesImported = 0;
      let groupsImported = 0;
      let studentsImported = 0;
      let activitiesImported = 0;
      let resultsImported = 0;
      let skippedDuplicates = 0;

      await runAsync('BEGIN TRANSACTION');
      try {
        // 1. Teachers
        for (let i = 0; i < teacherRows.length; i += 1) {
          const row = teacherRows[i];
          if (!row.name || !row.email) continue;

          const existing = await getAsync('SELECT id FROM teachers WHERE LOWER(email) = LOWER(?)', [row.email]);
          let newId;
          if (existing) {
            newId = existing.id;
            skippedDuplicates += 1;
          } else {
            const res = await runAsync(
              'INSERT INTO teachers (name, email, password) VALUES (?, ?, ?)',
              [row.name, row.email, row.password || 'password']
            );
            newId = res.lastID;
            teachersImported += 1;
          }

          const oldId = row.teacher_id ? Number(row.teacher_id) : (classReferencedTeacherIds[i] || null);
          if (oldId) teacherIdMap.set(oldId, newId);
          teacherByNameMap.set(row.name.toLowerCase(), newId);
        }

        // 2. Classes
        for (let i = 0; i < classRows.length; i += 1) {
          const row = classRows[i];
          if (!row.name) continue;

          let targetTeacherId = null;
          if (row.teacher_id) {
            const raw = Number(row.teacher_id);
            if (teacherIdMap.has(raw)) {
              targetTeacherId = teacherIdMap.get(raw);
            } else {
              const tRow = await getAsync('SELECT id FROM teachers WHERE id = ?', [raw]);
              if (tRow) targetTeacherId = tRow.id;
            }
          }
          if (!targetTeacherId) {
            for (const [name, id] of teacherByNameMap.entries()) {
              if (row.name.toLowerCase().includes(name)) {
                targetTeacherId = id;
                break;
              }
            }
          }

          const existing = await getAsync('SELECT id FROM classes WHERE LOWER(name) = LOWER(?)', [row.name]);
          let newId;
          if (existing) {
            newId = existing.id;
            skippedDuplicates += 1;
          } else {
            const res = await runAsync('INSERT INTO classes (name, teacher_id) VALUES (?, ?)', [
              row.name,
              targetTeacherId,
            ]);
            newId = res.lastID;
            classesImported += 1;
          }

          const oldId = row.class_id ? Number(row.class_id) : (referencedClassIds[i] || null);
          if (oldId) classIdMap.set(oldId, newId);
        }

        // 3. Groups
        for (let i = 0; i < groupRows.length; i += 1) {
          const row = groupRows[i];
          const groupName = row.name || row.group_name;
          if (!groupName) continue;

          let targetClassId = null;
          if (row.class_id) {
            const raw = Number(row.class_id);
            if (classIdMap.has(raw)) targetClassId = classIdMap.get(raw);
            else {
              const cRow = await getAsync('SELECT id FROM classes WHERE id = ?', [raw]);
              if (cRow) targetClassId = cRow.id;
            }
          }
          if (!targetClassId && classIdMap.size > 0) {
            targetClassId = Array.from(classIdMap.values())[0];
          }
          if (!targetClassId) continue;

          const existing = await getAsync(
            'SELECT id FROM groups WHERE LOWER(name) = LOWER(?) AND class_id = ?',
            [groupName, targetClassId]
          );
          let newId;
          if (existing) {
            newId = existing.id;
            skippedDuplicates += 1;
          } else {
            const groupColor = row.color && String(row.color).trim() ? String(row.color).trim() : '#6b7280';
            const res = await runAsync('INSERT INTO groups (name, class_id, color) VALUES (?, ?, ?)', [
              groupName,
              targetClassId,
              groupColor,
            ]);
            newId = res.lastID;
            groupsImported += 1;
          }

          if (row.group_id) groupIdMap.set(Number(row.group_id), newId);
          groupKeyMap.set(`${targetClassId}::${groupName.toLowerCase()}`, newId);
        }

        // 4. Students
        for (let i = 0; i < studentRows.length; i += 1) {
          const row = studentRows[i];
          if (!row.name || !row.firstname) continue;

          let targetClassId = null;
          if (row.class_id) {
            const raw = Number(row.class_id);
            if (classIdMap.has(raw)) targetClassId = classIdMap.get(raw);
            else {
              const cRow = await getAsync('SELECT id FROM classes WHERE id = ?', [raw]);
              if (cRow) targetClassId = cRow.id;
            }
          }

          let targetGroupId = null;
          if (row.group_id) {
            const raw = Number(row.group_id);
            if (groupIdMap.has(raw)) targetGroupId = groupIdMap.get(raw);
            else {
              const gRow = await getAsync('SELECT id FROM groups WHERE id = ?', [raw]);
              if (gRow) targetGroupId = gRow.id;
            }
          }
          if (!targetGroupId && row.group_name && targetClassId) {
            const key = `${targetClassId}::${row.group_name.trim().toLowerCase()}`;
            if (groupKeyMap.has(key)) targetGroupId = groupKeyMap.get(key);
            else {
              const gRow = await getAsync(
                'SELECT id FROM groups WHERE LOWER(name) = LOWER(?) AND class_id = ?',
                [row.group_name.trim(), targetClassId]
              );
              if (gRow) targetGroupId = gRow.id;
            }
          }

          const existing = targetClassId
            ? await getAsync(
                'SELECT id FROM students WHERE LOWER(name) = LOWER(?) AND LOWER(firstname) = LOWER(?) AND class_id = ?',
                [row.name, row.firstname, targetClassId]
              )
            : await getAsync(
                'SELECT id FROM students WHERE LOWER(name) = LOWER(?) AND LOWER(firstname) = LOWER(?) AND class_id IS NULL',
                [row.name, row.firstname]
              );
          let newId;
          if (existing) {
            newId = existing.id;
            skippedDuplicates += 1;
          } else {
            const res = await runAsync(
              'INSERT INTO students (name, firstname, class_id, group_id) VALUES (?, ?, ?, ?)',
              [row.name, row.firstname, targetClassId, targetGroupId]
            );
            newId = res.lastID;
            studentsImported += 1;
          }

          const oldId = row.student_id ? Number(row.student_id) : (resultReferencedStudentIds[i] || null);
          if (oldId) studentIdMap.set(oldId, newId);
        }

        // 5. Activities
        for (let i = 0; i < activityRows.length; i += 1) {
          const row = activityRows[i];
          if (!row.title) continue;

          const existing = await getAsync('SELECT id FROM activities WHERE LOWER(title) = LOWER(?)', [row.title]);
          let newId;
          if (existing) {
            newId = existing.id;
            skippedDuplicates += 1;
          } else {
            let parsedContent = {};
            if (row.content) {
              try {
                parsedContent = JSON.parse(row.content);
              } catch {
                parsedContent = {};
              }
            }
            const res = await runAsync(
              'INSERT INTO activities (title, description, content, status, js_file, discipline, category) VALUES (?, ?, ?, ?, ?, ?, ?)',
              [
                row.title,
                row.description || '',
                JSON.stringify(parsedContent),
                row.status || 'Active',
                row.js_file || null,
                row.discipline || null,
                row.category || null,
              ]
            );
            newId = res.lastID;
            activitiesImported += 1;
          }

          const oldId = row.activity_id ? Number(row.activity_id) : (legacyActivityIds[i] || null);
          if (oldId) activityIdMap.set(oldId, newId);
        }

        // 6. Results
        for (let i = 0; i < resultRows.length; i += 1) {
          const row = resultRows[i];
          if (!row.student_id || !row.activity_id) continue;

          let targetStudentId = null;
          const rawStudentId = Number(row.student_id);
          if (studentIdMap.has(rawStudentId)) {
            targetStudentId = studentIdMap.get(rawStudentId);
          } else {
            const sRow = await getAsync('SELECT id FROM students WHERE id = ?', [rawStudentId]);
            if (sRow) targetStudentId = sRow.id;
          }

          let targetActivityId = null;
          const rawActivityId = Number(row.activity_id);
          if (activityIdMap.has(rawActivityId)) {
            targetActivityId = activityIdMap.get(rawActivityId);
          } else {
            const aRow = await getAsync('SELECT id FROM activities WHERE id = ?', [rawActivityId]);
            if (aRow) targetActivityId = aRow.id;
          }

          if (!targetStudentId || !targetActivityId) {
            continue;
          }

          const parsedScore = row.score === '' ? 0 : Number(row.score);
          const score = Number.isNaN(parsedScore) ? 0 : parsedScore;

          await runAsync(
            'INSERT INTO results (student_id, activity_id, score, activity_level, activity_level_label, completed_at, game_state, game_state_summary) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
            [
              targetStudentId,
              targetActivityId,
              score,
              row.activity_level || null,
              row.activity_level_label || null,
              row.completed_at || new Date().toISOString(),
              row.game_state || null,
              row.game_state_summary || null,
            ]
          );
          resultsImported += 1;
        }

        await runAsync('COMMIT');
      } catch (insertErr) {
        await runAsync('ROLLBACK');
        throw insertErr;
      }

      return res.json({
        received: rows.length,
        teachersImported,
        classesImported,
        groupsImported,
        studentsImported,
        activitiesImported,
        resultsImported,
        skippedDuplicates,
      });
    } catch (err) {
      return res.status(500).json({ error: err.message });
    }
  })();
});

module.exports = router;
