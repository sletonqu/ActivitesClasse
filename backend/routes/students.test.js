const assert = require('node:assert/strict');
const { test } = require('node:test');
const express = require('express');
const bodyParser = require('body-parser');
const db = require('../db');
const studentsRouter = require('./students');
const importRouter = require('./import');

function createTestApp() {
  const app = express();
  app.use(bodyParser.json());
  app.use('/api/students', studentsRouter);
  app.use('/api/import', importRouter);
  return app;
}

test('API Students - Unicité inter-classes et intra-classe', async (t) => {
  const app = createTestApp();
  const server = app.listen(0);
  const port = server.address().port;
  const baseUrl = `http://localhost:${port}/api/students`;
  const baseImportUrl = `http://localhost:${port}/api/import`;

  t.after(() => {
    server.close();
  });

  const classId1 = 9888;
  const classId2 = 9889;
  const testSuffix = `test_${Date.now()}`;
  const studentName = `Martin_${testSuffix}`;
  const studentFirstname = 'Thomas';

  // 1. Initialiser 2 classes de test
  await new Promise((resolve, reject) => {
    db.run(
      'INSERT OR IGNORE INTO classes (id, name) VALUES (?, ?), (?, ?)',
      [classId1, 'Classe Test 1', classId2, 'Classe Test 2'],
      (err) => (err ? reject(err) : resolve())
    );
  });

  t.after(async () => {
    await new Promise((resolve) => {
      db.run('DELETE FROM students WHERE class_id IN (?, ?)', [classId1, classId2], () => {
        db.run('DELETE FROM classes WHERE id IN (?, ?)', [classId1, classId2], () => resolve());
      });
    });
  });

  let studentIdClass1;
  let studentIdClass2;

  // 2. Création de Thomas Martin dans Classe 1 -> Succès
  await t.test('POST /api/students crée un premier élève dans Classe 1', async () => {
    const res = await fetch(baseUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: studentName,
        firstname: studentFirstname,
        class_id: classId1,
      }),
    });

    assert.equal(res.status, 200);
    const data = await res.json();
    assert.ok(data.id);
    studentIdClass1 = data.id;
  });

  // 3. Création d'un homonyme Thomas Martin dans Classe 2 -> Doit réussir (inter-classes)
  await t.test('POST /api/students autorise un homonyme dans une autre classe (Classe 2)', async () => {
    const res = await fetch(baseUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: studentName,
        firstname: studentFirstname,
        class_id: classId2,
      }),
    });

    assert.equal(res.status, 200);
    const data = await res.json();
    assert.ok(data.id);
    assert.notEqual(data.id, studentIdClass1, 'Les deux élèves doivent avoir des IDs distincts');
    studentIdClass2 = data.id;
  });

  // 4. Tentative de créer à nouveau Thomas Martin dans Classe 1 -> Doit échouer avec code 400
  await t.test('POST /api/students refuse un doublon dans la même classe (Classe 1)', async () => {
    const res = await fetch(baseUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: studentName,
        firstname: studentFirstname,
        class_id: classId1,
      }),
    });

    assert.equal(res.status, 400);
    const data = await res.json();
    assert.match(data.error, /Un élève avec ce nom et prénom existe déjà dans cette classe/);
  });

  // 5. Test import /api/import/csv avec homonyme inter-classes
  await t.test('POST /api/import/csv importe un homonyme si dans une classe différente', async () => {
    const homonymeClass2Name = `Durand_${testSuffix}`;
    // Créer un premier Durand dans Classe 1
    await fetch(baseUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: homonymeClass2Name,
        firstname: 'Sophie',
        class_id: classId1,
      }),
    });

    // Importer un Durand Sophie dans Classe 2 : ne doit PAS être ignoré
    const res = await fetch(`${baseImportUrl}/csv`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        class_id: classId2,
        students: [
          { name: homonymeClass2Name, firstname: 'Sophie', class_id: classId2 },
        ],
      }),
    });

    assert.equal(res.status, 200);
    const data = await res.json();
    assert.equal(data.imported, 1, "L'élève doit être importé dans Classe 2");
    assert.equal(data.skippedDuplicates, 0);
  });

  // 6. Test import /api/import/csv avec doublon dans la même classe
  await t.test('POST /api/import/csv ignore les doublons au sein de la même classe', async () => {
    const res = await fetch(`${baseImportUrl}/csv`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        class_id: classId1,
        students: [
          { name: studentName, firstname: studentFirstname, class_id: classId1 },
        ],
      }),
    });

    assert.equal(res.status, 200);
    const data = await res.json();
    assert.equal(data.imported, 0);
    assert.equal(data.skippedDuplicates, 1, "Le doublon dans la même classe doit être compté en skippedDuplicates");
  });
});
