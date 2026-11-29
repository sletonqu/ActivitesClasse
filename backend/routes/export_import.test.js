const assert = require('node:assert/strict');
const { test } = require('node:test');
const express = require('express');
const bodyParser = require('body-parser');
const db = require('../db');
const exportRouter = require('./export');
const importRouter = require('./import');

function createTestApp() {
  const app = express();
  app.use(bodyParser.json({ limit: '150mb' }));
  app.use('/api/export', exportRouter);
  app.use('/api/import', importRouter);
  return app;
}

test('Export / Import CSV global - Alignement des colonnes et intégrité', async (t) => {
  const app = createTestApp();
  const server = app.listen(0);
  const port = server.address().port;
  const baseUrl = `http://localhost:${port}/api`;

  t.after(() => {
    server.close();
  });

  const testSuffix = Date.now();
  const teacherEmail = `prof_test_${testSuffix}@example.com`;
  const className = `Classe Test ${testSuffix}`;
  const groupName = `Groupe Test ${testSuffix}`;
  const studentName = `NOMTEST${testSuffix}`;
  const studentFirstname = `PrenomTest${testSuffix}`;
  const activityTitle = `Activite Test ${testSuffix}`;

  let createdTeacherId;
  let createdClassId;
  let createdGroupId;
  let createdStudentId;
  let createdActivityId;

  // Nettoyage après test dans le bon ordre de contrainte FK :
  // results -> students -> groups -> classes -> teachers -> activities
  t.after(async () => {
    await new Promise((resolve) => {
      db.serialize(() => {
        // 1. Résultats
        if (createdStudentId) db.run('DELETE FROM results WHERE student_id = ?', [createdStudentId]);
        db.run('DELETE FROM results WHERE student_id IN (SELECT id FROM students WHERE name LIKE ?)', [`%${testSuffix}%`]);

        // 2. Élèves
        if (createdStudentId) db.run('DELETE FROM students WHERE id = ?', [createdStudentId]);
        db.run('DELETE FROM students WHERE name LIKE ?', [`%${testSuffix}%`]);

        // 3. Groupes
        if (createdGroupId) db.run('DELETE FROM groups WHERE id = ?', [createdGroupId]);
        db.run('DELETE FROM groups WHERE name LIKE ?', [`%${testSuffix}%`]);

        // 4. Classes
        if (createdClassId) db.run('DELETE FROM classes WHERE id = ?', [createdClassId]);
        db.run('DELETE FROM classes WHERE name LIKE ?', [`%${testSuffix}%`]);

        // 5. Enseignants
        if (createdTeacherId) db.run('DELETE FROM teachers WHERE id = ?', [createdTeacherId]);
        db.run('DELETE FROM teachers WHERE email LIKE ?', [`%${testSuffix}%`]);

        // 6. Activités
        if (createdActivityId) db.run('DELETE FROM activities WHERE id = ?', [createdActivityId]);
        db.run('DELETE FROM activities WHERE title LIKE ?', [`%${testSuffix}%`], () => resolve());
      });
    });
  });

  await t.test('1. Fonction utilitaire buildGlobalCsvRow garantit 25 colonnes', () => {
    const { GLOBAL_CSV_HEADERS, buildGlobalCsvRow } = exportRouter;
    assert.equal(GLOBAL_CSV_HEADERS.length, 25);

    const emptyRow = buildGlobalCsvRow({});
    assert.equal(emptyRow.split(',').length, 25);

    const teacherRow = buildGlobalCsvRow({
      entity: 'teacher',
      name: 'Dupont',
      email: 'dupont@ecole.fr',
      password: 'secret',
    });
    assert.equal(teacherRow.split(',').length, 25);

    const groupRow = buildGlobalCsvRow({
      entity: 'group',
      name: 'Groupe Rouge',
      class_id: 1,
      group_id: 2,
      group_name: 'Groupe Rouge',
      color: '#ef4444',
    });
    assert.equal(groupRow.split(',').length, 25);
    assert.ok(groupRow.includes('#ef4444'));
  });

  await t.test('2. Insertion des données de test pour le round-trip', async () => {
    // 1. Enseignant
    createdTeacherId = await new Promise((resolve, reject) => {
      db.run(
        'INSERT INTO teachers (name, email, password) VALUES (?, ?, ?)',
        ['Mme Test', teacherEmail, 'pass123'],
        function onInsert(err) {
          if (err) return reject(err);
          resolve(this.lastID);
        }
      );
    });

    // 2. Classe
    createdClassId = await new Promise((resolve, reject) => {
      db.run(
        'INSERT INTO classes (name, teacher_id) VALUES (?, ?)',
        [className, createdTeacherId],
        function onInsert(err) {
          if (err) return reject(err);
          resolve(this.lastID);
        }
      );
    });

    // 3. Groupe avec couleur spécifique
    createdGroupId = await new Promise((resolve, reject) => {
      db.run(
        'INSERT INTO groups (name, class_id, color) VALUES (?, ?, ?)',
        [groupName, createdClassId, '#ef4444'],
        function onInsert(err) {
          if (err) return reject(err);
          resolve(this.lastID);
        }
      );
    });

    // 4. Élève
    createdStudentId = await new Promise((resolve, reject) => {
      db.run(
        'INSERT INTO students (name, firstname, class_id, group_id) VALUES (?, ?, ?, ?)',
        [studentName, studentFirstname, createdClassId, createdGroupId],
        function onInsert(err) {
          if (err) return reject(err);
          resolve(this.lastID);
        }
      );
    });

    // 5. Activité
    createdActivityId = await new Promise((resolve, reject) => {
      db.run(
        'INSERT INTO activities (title, description, content, status, js_file, discipline, category) VALUES (?, ?, ?, ?, ?, ?, ?)',
        [activityTitle, 'Description test', '{"test":true}', 'Active', 'TestActivity', 'Français', 'Grammaire'],
        function onInsert(err) {
          if (err) return reject(err);
          resolve(this.lastID);
        }
      );
    });

    // 6. Résultat
    await new Promise((resolve, reject) => {
      db.run(
        'INSERT INTO results (student_id, activity_id, score, activity_level, activity_level_label, completed_at, game_state, game_state_summary) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
        [createdStudentId, createdActivityId, 18, 'lvl1', 'Niveau 1', '2026-11-19T21:00:00Z', '{"state":1}', 'Parfait'],
        function onInsert(err) {
          if (err) return reject(err);
          resolve(this.lastID);
        }
      );
    });
  });

  let exportedCsv = '';

  await t.test('3. GET /api/export/global-csv génère un CSV valide et strictement aligné', async () => {
    const res = await fetch(`${baseUrl}/export/global-csv`);
    assert.equal(res.status, 200);
    assert.ok(res.headers.get('content-type').includes('text/csv'));

    exportedCsv = await res.text();
    const lines = exportedCsv.split('\n').filter((l) => l.trim().length > 0);
    assert.ok(lines.length >= 7, 'Le CSV doit contenir l\'en-tête et au moins nos 6 entités de test');

    const expectedHeader = exportRouter.GLOBAL_CSV_HEADERS.join(',');
    assert.equal(lines[0], expectedHeader);

    // Vérifier que chaque ligne possède exactement le bon nombre de colonnes via l'import
    const parsed = await fetch(`${baseUrl}/import/global-csv`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ csv: exportedCsv }),
    });

    // L'import doit réussir sans lever d'erreur sur le nombre de colonnes
    assert.equal(parsed.status, 200);
    const data = await parsed.json();
    assert.ok(data.received > 0);
    // Comme les données de test sont déjà en base, elles sont comptées dans skippedDuplicates
    assert.ok(data.skippedDuplicates >= 5);
  });

  await t.test('4. POST /api/import/global-csv importe de nouvelles entités avec conservation de color', async () => {
    const newSuffix = `${testSuffix}_new`;
    const newCsv = [
      exportRouter.GLOBAL_CSV_HEADERS.join(','),
      exportRouter.buildGlobalCsvRow({
        entity: 'teacher',
        name: 'M. Nouveau',
        email: `prof_${newSuffix}@example.com`,
        password: 'hash',
      }),
      exportRouter.buildGlobalCsvRow({
        entity: 'class',
        name: `Classe ${newSuffix}`,
      }),
      exportRouter.buildGlobalCsvRow({
        entity: 'activity',
        title: `Activite ${newSuffix}`,
        description: 'Desc',
        content: JSON.stringify({ test: 42 }),
        status: 'Active',
      }),
    ].join('\n');

    const res = await fetch(`${baseUrl}/import/global-csv`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ csv: newCsv }),
    });

    assert.equal(res.status, 200);
    const data = await res.json();
    assert.equal(data.teachersImported, 1);
    assert.equal(data.classesImported, 1);
    assert.equal(data.activitiesImported, 1);

    // Vérifier en base la classe nouvellement créée
    const classRow = await new Promise((resolve, reject) => {
      db.get('SELECT id FROM classes WHERE name = ?', [`Classe ${newSuffix}`], (err, row) => {
        if (err) return reject(err);
        resolve(row);
      });
    });
    assert.ok(classRow, 'La classe doit exister en base');

    // Importer un groupe avec couleur spécifique pour cette classe
    const groupCsv = [
      exportRouter.GLOBAL_CSV_HEADERS.join(','),
      exportRouter.buildGlobalCsvRow({
        entity: 'group',
        name: `Groupe Jaune ${newSuffix}`,
        class_id: classRow.id,
        color: '#eab308',
      }),
    ].join('\n');

    const resGroup = await fetch(`${baseUrl}/import/global-csv`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ csv: groupCsv }),
    });
    assert.equal(resGroup.status, 200);
    const dataGroup = await resGroup.json();
    assert.equal(dataGroup.groupsImported, 1);

    // Vérifier que la couleur a bien été persistée
    const groupRow = await new Promise((resolve, reject) => {
      db.get('SELECT name, color FROM groups WHERE name = ?', [`Groupe Jaune ${newSuffix}`], (err, row) => {
        if (err) return reject(err);
        resolve(row);
      });
    });
    assert.ok(groupRow);
    assert.equal(groupRow.color, '#eab308');
  });

  await t.test('5. POST /api/import/global-csv avec CSV malformé rejette et annule (transaction)', async () => {
    const invalidColumnCountCsv = 'entity,name\nteacher,Dupont,invalide_colonne_extra\n';
    const res = await fetch(`${baseUrl}/import/global-csv`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ csv: invalidColumnCountCsv }),
    });

    assert.equal(res.status, 500);
    const data = await res.json();
    assert.ok(data.error.includes('nombre de colonnes incorrect'));
  });

  await t.test('6. POST /api/import/global-csv avec anciens IDs discontinus réconcilie sans FOREIGN KEY error', async () => {
    const legacySuffix = `${testSuffix}_legacy`;
    const legacyCsv = [
      exportRouter.GLOBAL_CSV_HEADERS.join(','),
      // Enseignant sans teacher_id sur sa propre ligne
      exportRouter.buildGlobalCsvRow({
        entity: 'teacher',
        name: `Prof Legacy ${legacySuffix}`,
        email: `prof_legacy_${legacySuffix}@test.fr`,
        password: 'pass',
      }),
      // Classe avec un ancien teacher_id = 99999 (qui n'existe pas directement)
      exportRouter.buildGlobalCsvRow({
        entity: 'class',
        name: `Classe Legacy ${legacySuffix}`,
        teacher_id: 99999,
      }),
      // Groupe avec un ancien class_id = 88888 et group_id = 77777
      exportRouter.buildGlobalCsvRow({
        entity: 'group',
        name: `Groupe Legacy ${legacySuffix}`,
        class_id: 88888,
        group_id: 77777,
        color: '#10b981',
      }),
      // Élève avec un ancien class_id = 88888 et group_id = 77777
      exportRouter.buildGlobalCsvRow({
        entity: 'student',
        name: `EleveLegacy${legacySuffix}`,
        firstname: 'Test',
        class_id: 88888,
        group_id: 77777,
        group_name: `Groupe Legacy ${legacySuffix}`,
      }),
      // Activité
      exportRouter.buildGlobalCsvRow({
        entity: 'activity',
        title: `Activite Legacy ${legacySuffix}`,
        description: 'Desc',
        content: '{}',
        status: 'Active',
      }),
      // Résultat référençant un ancien student_id = 66666 et activity_id = 55555
      exportRouter.buildGlobalCsvRow({
        entity: 'result',
        student_id: 66666,
        activity_id: 55555,
        score: 20,
      }),
    ].join('\n');

    const res = await fetch(`${baseUrl}/import/global-csv`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ csv: legacyCsv }),
    });

    assert.equal(res.status, 200);
    const data = await res.json();
    assert.equal(data.teachersImported, 1);
    assert.equal(data.classesImported, 1);
    assert.equal(data.groupsImported, 1);
    assert.equal(data.studentsImported, 1);
    assert.equal(data.activitiesImported, 1);
  });

  await t.test('7. POST /api/import/global-csv autorise les élèves homonymes dans deux classes différentes sans fusion', async () => {
    const homonymSuffix = `${testSuffix}_homonym`;
    const homonymCsv = [
      exportRouter.GLOBAL_CSV_HEADERS.join(','),
      // Classe A
      exportRouter.buildGlobalCsvRow({
        entity: 'class',
        name: `Classe A ${homonymSuffix}`,
        class_id: 11111,
      }),
      // Classe B
      exportRouter.buildGlobalCsvRow({
        entity: 'class',
        name: `Classe B ${homonymSuffix}`,
        class_id: 22222,
      }),
      // Élève Thomas Martin dans Classe A
      exportRouter.buildGlobalCsvRow({
        entity: 'student',
        name: `Dupont_${homonymSuffix}`,
        firstname: 'Thomas',
        class_id: 11111,
        student_id: 33331,
      }),
      // Élève Thomas Martin dans Classe B (même nom et prénom)
      exportRouter.buildGlobalCsvRow({
        entity: 'student',
        name: `Dupont_${homonymSuffix}`,
        firstname: 'Thomas',
        class_id: 22222,
        student_id: 33332,
      }),
    ].join('\n');

    const res = await fetch(`${baseUrl}/import/global-csv`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ csv: homonymCsv }),
    });

    assert.equal(res.status, 200);
    const data = await res.json();
    assert.equal(data.classesImported, 2);
    assert.equal(data.studentsImported, 2, 'Les deux élèves homonymes de classes différentes doivent être importés');

    // Vérifier en base qu'il existe bien 2 élèves avec des IDs et class_id distincts
    const rows = await new Promise((resolve, reject) => {
      db.all(
        'SELECT id, name, firstname, class_id FROM students WHERE name = ?',
        [`Dupont_${homonymSuffix}`],
        (err, results) => (err ? reject(err) : resolve(results))
      );
    });
    assert.equal(rows.length, 2);
    assert.notEqual(rows[0].id, rows[1].id);
    assert.notEqual(rows[0].class_id, rows[1].class_id);
  });
});
