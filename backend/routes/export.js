// Export de données (CSV)
const express = require('express');
const router = express.Router();
const db = require('../db');

function escapeCsvValue(value) {
  const str = value === null || value === undefined ? '' : String(value);
  if (str.includes(',') || str.includes('"') || str.includes('\n') || str.includes('\r')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

const GLOBAL_CSV_HEADERS = [
  'entity',
  'name',
  'email',
  'password',
  'firstname',
  'teacher_id',
  'class_id',
  'group_id',
  'group_name',
  'color',
  'title',
  'description',
  'content',
  'status',
  'js_file',
  'discipline',
  'category',
  'student_id',
  'activity_id',
  'score',
  'completed_at',
  'activity_level',
  'activity_level_label',
  'game_state',
  'game_state_summary',
];

function buildGlobalCsvRow(data, headers = GLOBAL_CSV_HEADERS) {
  return headers.map((header) => escapeCsvValue(data[header])).join(',');
}

router.get('/csv', (req, res) => {
  const classId = req.query.class_id;
  const hasClassFilter = classId !== undefined && classId !== null && classId !== '';
  if (hasClassFilter && Number.isNaN(Number(classId))) {
    return res.status(400).json({ error: 'class_id invalide' });
  }

  const sql = hasClassFilter
    ? `
        SELECT students.id, students.name, students.firstname, students.class_id, students.group_id, groups.name AS group_name
        FROM students
        LEFT JOIN groups ON groups.id = students.group_id
        WHERE students.class_id = ?
        ORDER BY students.id ASC
      `
    : `
        SELECT students.id, students.name, students.firstname, students.class_id, students.group_id, groups.name AS group_name
        FROM students
        LEFT JOIN groups ON groups.id = students.group_id
        ORDER BY students.id ASC
      `;
  const params = hasClassFilter ? [Number(classId)] : [];

  db.all(sql, params, (err, rows) => {
    if (err) return res.status(500).json({ error: err.message });

    const headers = ['id', 'name', 'firstname', 'class_id', 'group_id', 'group_name'];
    const csvLines = [headers.join(',')];

    rows.forEach((row) => {
      const line = [
        escapeCsvValue(row.id),
        escapeCsvValue(row.name),
        escapeCsvValue(row.firstname),
        escapeCsvValue(row.class_id),
        escapeCsvValue(row.group_id),
        escapeCsvValue(row.group_name),
      ].join(',');
      csvLines.push(line);
    });

    const csv = `${csvLines.join('\n')}\n`;
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    const filename = `students_export_${y}${m}${d}.csv`;

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename=${filename}`);
    res.send(csv);
  });
});

router.get('/global-csv', (req, res) => {
  db.serialize(() => {
    db.all('SELECT id, name, email, password FROM teachers ORDER BY id ASC', [], (errTeachers, teachers) => {
      if (errTeachers) return res.status(500).json({ error: errTeachers.message });

      db.all('SELECT id, name, teacher_id FROM classes ORDER BY id ASC', [], (errClasses, classes) => {
        if (errClasses) return res.status(500).json({ error: errClasses.message });

        db.all('SELECT id, name, class_id, COALESCE(color, \'#6b7280\') AS color FROM groups ORDER BY id ASC', [], (errGroups, groups) => {
          if (errGroups) return res.status(500).json({ error: errGroups.message });

          db.all(
            'SELECT students.id, students.name, students.firstname, students.class_id, students.group_id, groups.name AS group_name FROM students LEFT JOIN groups ON groups.id = students.group_id ORDER BY students.id ASC',
            [],
            (errStudents, students) => {
              if (errStudents) return res.status(500).json({ error: errStudents.message });

              db.all('SELECT id, title, description, content, status, js_file, discipline, category FROM activities ORDER BY id ASC', [], (errActivities, activities) => {
                if (errActivities) return res.status(500).json({ error: errActivities.message });

                db.all('SELECT student_id, activity_id, score, activity_level, activity_level_label, completed_at, game_state, game_state_summary FROM results ORDER BY id ASC', [], (errResults, results) => {
                  if (errResults) return res.status(500).json({ error: errResults.message });

                  const csvLines = [GLOBAL_CSV_HEADERS.join(',')];

                  teachers.forEach((t) => {
                    csvLines.push(buildGlobalCsvRow({
                      entity: 'teacher',
                      teacher_id: t.id,
                      name: t.name,
                      email: t.email,
                      password: t.password,
                    }));
                  });

                  classes.forEach((c) => {
                    csvLines.push(buildGlobalCsvRow({
                      entity: 'class',
                      class_id: c.id,
                      name: c.name,
                      teacher_id: c.teacher_id,
                    }));
                  });

                  groups.forEach((g) => {
                    csvLines.push(buildGlobalCsvRow({
                      entity: 'group',
                      group_id: g.id,
                      name: g.name,
                      class_id: g.class_id,
                      group_name: g.name,
                      color: g.color || '#6b7280',
                    }));
                  });

                  students.forEach((s) => {
                    csvLines.push(buildGlobalCsvRow({
                      entity: 'student',
                      student_id: s.id,
                      name: s.name,
                      firstname: s.firstname,
                      class_id: s.class_id,
                      group_id: s.group_id,
                      group_name: s.group_name,
                    }));
                  });

                  activities.forEach((a) => {
                    csvLines.push(buildGlobalCsvRow({
                      entity: 'activity',
                      activity_id: a.id,
                      title: a.title,
                      description: a.description,
                      content: a.content,
                      status: a.status,
                      js_file: a.js_file,
                      discipline: a.discipline,
                      category: a.category,
                    }));
                  });

                  results.forEach((r) => {
                    csvLines.push(buildGlobalCsvRow({
                      entity: 'result',
                      student_id: r.student_id,
                      activity_id: r.activity_id,
                      score: r.score,
                      completed_at: r.completed_at,
                      activity_level: r.activity_level,
                      activity_level_label: r.activity_level_label,
                      game_state: r.game_state,
                      game_state_summary: r.game_state_summary,
                    }));
                  });

                  const csv = `${csvLines.join('\n')}\n`;
                  const now = new Date();
                  const y = now.getFullYear();
                  const m = String(now.getMonth() + 1).padStart(2, '0');
                  const d = String(now.getDate()).padStart(2, '0');
                  const filename = `global_export_${y}${m}${d}.csv`;

                  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
                  res.setHeader('Content-Disposition', `attachment; filename=${filename}`);
                  res.send(csv);
                });
              });
            }
          );
        });
      });
    });
  });
});

router.GLOBAL_CSV_HEADERS = GLOBAL_CSV_HEADERS;
router.buildGlobalCsvRow = buildGlobalCsvRow;
router.escapeCsvValue = escapeCsvValue;

module.exports = router;
