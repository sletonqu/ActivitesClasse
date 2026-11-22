const assert = require('node:assert/strict');
const { test } = require('node:test');
const fs = require('fs');
const path = require('path');
const express = require('express');
const bodyParser = require('body-parser');
const db = require('../db');
const teachersRouter = require('./teachers');
const classesRouter = require('./classes');
const studentsRouter = require('./students');
const resultsRouter = require('./results');
const { screenshotsDir, saveScreenshot } = require('../utils/screenshotStorage');

function createTestApp() {
  const app = express();
  app.use(bodyParser.json({ limit: '10mb' }));
  app.use('/api/teachers', teachersRouter);
  app.use('/api/classes', classesRouter);
  app.use('/api/students', studentsRouter);
  app.use('/api/results', resultsRouter);
  return app;
}

test('Cascade & Nettoyage Disque (Point 4)', async (t) => {
  const app = createTestApp();
  const server = app.listen(0);
  const port = server.address().port;
  const baseUrl = `http://localhost:${port}/api`;

  t.after(() => {
    server.close();
  });

  const testSuffix = `cascade_${Date.now()}`;
  let teacherId;
  let classId;
  let groupId;
  let studentId;
  let activityId;

  // Création d'une image test pour les captures d'écran
  const dummyBase64 = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

  // 1. Initialiser une chaîne complète : Enseignant -> Classe -> Groupe -> Élève -> Activité
  await new Promise((resolve, reject) => {
    db.run(
      'INSERT INTO teachers (name, email, password) VALUES (?, ?, ?)',
      [`Prof Cascade ${testSuffix}`, `prof_cascade_${testSuffix}@test.fr`, 'secret'],
      function (tErr) {
        if (tErr) return reject(tErr);
        teacherId = this.lastID;

        db.run(
          'INSERT INTO classes (name, teacher_id) VALUES (?, ?)',
          [`Classe Cascade ${testSuffix}`, teacherId],
          function (cErr) {
            if (cErr) return reject(cErr);
            classId = this.lastID;

            db.run(
              'INSERT INTO groups (name, class_id) VALUES (?, ?)',
              [`Groupe Cascade ${testSuffix}`, classId],
              function (gErr) {
                if (gErr) return reject(gErr);
                groupId = this.lastID;

                db.run(
                  'INSERT INTO students (name, firstname, class_id, group_id) VALUES (?, ?, ?, ?)',
                  [`Nom_${testSuffix}`, 'Prenom', classId, groupId],
                  function (sErr) {
                    if (sErr) return reject(sErr);
                    studentId = this.lastID;

                    db.run(
                      'INSERT INTO activities (title, content) VALUES (?, ?)',
                      [`Activité ${testSuffix}`, '{}'],
                      function (aErr) {
                        if (aErr) return reject(aErr);
                        activityId = this.lastID;
                        resolve();
                      }
                    );
                  }
                );
              }
            );
          }
        );
      }
    );
  });

  t.after(async () => {
    await new Promise((resolve) => {
      db.serialize(() => {
        if (studentId) db.run('DELETE FROM results WHERE student_id = ?', [studentId]);
        if (classId) {
          db.run('DELETE FROM results WHERE student_id IN (SELECT id FROM students WHERE class_id = ?)', [classId]);
          db.run('DELETE FROM students WHERE class_id = ?', [classId]);
          db.run('DELETE FROM groups WHERE class_id = ?', [classId]);
          db.run('DELETE FROM classes WHERE id = ?', [classId]);
        }
        if (teacherId) db.run('DELETE FROM teachers WHERE id = ?', [teacherId]);
        if (activityId) db.run('DELETE FROM activities WHERE id = ?', [activityId]);
        resolve();
      });
    });
  });

  // Test A : DELETE /api/results/:id supprime le fichier de capture sur le disque
  await t.test('DELETE /api/results/:id supprime le fichier PNG/SVG du disque', async () => {
    const savedPath = saveScreenshot(dummyBase64);
    assert.ok(savedPath);
    const fileName = path.basename(savedPath);
    const fullDiskPath = path.join(screenshotsDir, fileName);
    assert.ok(fs.existsSync(fullDiskPath), 'Le fichier screenshot doit exister avant suppression');

    let createdResultId;
    await new Promise((resolve, reject) => {
      db.run(
        'INSERT INTO results (student_id, activity_id, score, screenshot_path) VALUES (?, ?, ?, ?)',
        [studentId, activityId, 10, savedPath],
        function (err) {
          if (err) return reject(err);
          createdResultId = this.lastID;
          resolve();
        }
      );
    });

    const res = await fetch(`${baseUrl}/results/${createdResultId}`, { method: 'DELETE' });
    assert.equal(res.status, 200);

    // Vérifier que le fichier n'existe plus sur le disque
    assert.equal(fs.existsSync(fullDiskPath), false, 'Le fichier screenshot doit avoir été supprimé du disque');

    // Vérifier que la ligne n'existe plus en base
    const row = await new Promise((resolve) => {
      db.get('SELECT id FROM results WHERE id = ?', [createdResultId], (err, r) => resolve(r));
    });
    assert.ok(!row);
  });

  // Test B : DELETE /api/teachers/:id détache classes.teacher_id sans FOREIGN KEY error
  await t.test('DELETE /api/teachers/:id détache la classe (teacher_id = NULL) et supprime l\'enseignant', async () => {
    const res = await fetch(`${baseUrl}/teachers/${teacherId}`, { method: 'DELETE' });
    assert.equal(res.status, 200);

    // L'enseignant doit être supprimé
    const teacherRow = await new Promise((resolve) => {
      db.get('SELECT id FROM teachers WHERE id = ?', [teacherId], (err, r) => resolve(r));
    });
    assert.ok(!teacherRow);

    // La classe doit toujours exister avec teacher_id = NULL
    const classRow = await new Promise((resolve) => {
      db.get('SELECT id, teacher_id FROM classes WHERE id = ?', [classId], (err, r) => resolve(r));
    });
    assert.ok(classRow);
    assert.equal(classRow.teacher_id, null);
  });

  // Test C : DELETE /api/students/:id supprime ses résultats et leurs captures sur disque
  await t.test('DELETE /api/students/:id supprime l\'élève et nettoie les captures de ses résultats', async () => {
    const studentSavedPath = saveScreenshot(dummyBase64);
    const studentDiskFile = path.join(screenshotsDir, path.basename(studentSavedPath));
    assert.ok(fs.existsSync(studentDiskFile));

    let studentResultId;
    await new Promise((resolve, reject) => {
      db.run(
        'INSERT INTO results (student_id, activity_id, score, screenshot_path) VALUES (?, ?, ?, ?)',
        [studentId, activityId, 15, studentSavedPath],
        function (err) {
          if (err) return reject(err);
          studentResultId = this.lastID;
          resolve();
        }
      );
    });

    const res = await fetch(`${baseUrl}/students/${studentId}`, { method: 'DELETE' });
    assert.equal(res.status, 200);

    // Fichier screenshot supprimé du disque
    assert.equal(fs.existsSync(studentDiskFile), false, 'La capture liée à l\'élève doit être supprimée du disque');

    // Élève et résultat supprimés en base
    const sRow = await new Promise((resolve) => {
      db.get('SELECT id FROM students WHERE id = ?', [studentId], (err, r) => resolve(r));
    });
    assert.ok(!sRow);

    const rRow = await new Promise((resolve) => {
      db.get('SELECT id FROM results WHERE id = ?', [studentResultId], (err, r) => resolve(r));
    });
    assert.ok(!rRow);
  });

  // Test D : DELETE /api/classes/:id cascade proprement et supprime les groupes, élèves et résultats
  await t.test('DELETE /api/classes/:id cascade proprement et supprime les groupes, élèves et résultats', async () => {
    let classStudentId;
    let classResultId;
    const classSavedPath = saveScreenshot(dummyBase64);
    const classDiskFile = path.join(screenshotsDir, path.basename(classSavedPath));

    await new Promise((resolve, reject) => {
      db.run(
        'INSERT INTO students (name, firstname, class_id) VALUES (?, ?, ?)',
        [`ClassStudent_${testSuffix}`, 'Test', classId],
        function (sErr) {
          if (sErr) return reject(sErr);
          classStudentId = this.lastID;

          db.run(
            'INSERT INTO results (student_id, activity_id, score, screenshot_path) VALUES (?, ?, ?, ?)',
            [classStudentId, activityId, 18, classSavedPath],
            function (rErr) {
              if (rErr) return reject(rErr);
              classResultId = this.lastID;
              resolve();
            }
          );
        }
      );
    });

    assert.ok(fs.existsSync(classDiskFile));

    const res = await fetch(`${baseUrl}/classes/${classId}`, { method: 'DELETE' });
    assert.equal(res.status, 200);

    // Screenshot supprimé
    assert.equal(fs.existsSync(classDiskFile), false, 'La capture liée à la classe doit être supprimée du disque');

    // Classe, groupes, élèves et résultats supprimés
    const cRow = await new Promise((resolve) => db.get('SELECT id FROM classes WHERE id = ?', [classId], (err, r) => resolve(r)));
    const gRow = await new Promise((resolve) => db.get('SELECT id FROM groups WHERE class_id = ?', [classId], (err, r) => resolve(r)));
    const stRow = await new Promise((resolve) => db.get('SELECT id FROM students WHERE class_id = ?', [classId], (err, r) => resolve(r)));
    const resRow = await new Promise((resolve) => db.get('SELECT id FROM results WHERE id = ?', [classResultId], (err, r) => resolve(r)));

    assert.ok(!cRow, 'Classe supprimée');
    assert.ok(!gRow, 'Groupes associés supprimés');
    assert.ok(!stRow, 'Élèves associés supprimés');
    assert.ok(!resRow, 'Résultats associés supprimés');
  });
});
