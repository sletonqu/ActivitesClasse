const assert = require('node:assert/strict');
const { test } = require('node:test');
const fs = require('fs');
const os = require('os');
const path = require('path');

const tempDbPath = path.join(
  os.tmpdir(),
  `activitesclasse-results-test-${process.pid}-${Date.now()}.sqlite`
);
process.env.DB_PATH = tempDbPath;

const express = require('express');
const bodyParser = require('body-parser');
const db = require('../db');
const resultsRouter = require('./results');

function runSql(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.run(sql, params, function (err) {
      if (err) return reject(err);
      resolve({ lastID: this.lastID, changes: this.changes });
    });
  });
}

function waitForSchemaReady() {
  return new Promise((resolve, reject) => {
    const startedAt = Date.now();
    const check = () => {
      db.get(
        "SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'results'",
        [],
        (err, row) => {
          if (!err && row) return resolve();
          if (Date.now() - startedAt > 3000) {
            return reject(err || new Error('Timeout lors de l’initialisation du schéma SQLite'));
          }
          setTimeout(check, 20);
        }
      );
    };
    check();
  });
}

function createTestApp() {
  const app = express();
  app.use(bodyParser.json());
  app.use('/api/results', resultsRouter);
  return app;
}

test('GET /api/results - Filtrage SQL et option includeGameState (Point 3.4)', async (t) => {
  await waitForSchemaReady();

  const app = createTestApp();
  const server = app.listen(0);
  const { port } = server.address();
  const baseUrl = `http://localhost:${port}/api`;

  t.after(async () => {
    server.close();
    await new Promise((resolve) => db.close(() => resolve()));
    for (const file of [tempDbPath, `${tempDbPath}-wal`, `${tempDbPath}-shm`]) {
      try {
        if (fs.existsSync(file)) fs.unlinkSync(file);
      } catch {
        // Ignorer les verrous temporaires sous Windows
      }
    }
  });

  // 2 classes, 2 groupes dans classe 1, 3 élèves, 2 activités, 3 résultats
  const class1 = (await runSql('INSERT INTO classes (name) VALUES (?)', ['CE1 A'])).lastID;
  const class2 = (await runSql('INSERT INTO classes (name) VALUES (?)', ['CE2 B'])).lastID;

  const groupA = (
    await runSql('INSERT INTO groups (name, class_id) VALUES (?, ?)', ['Bleu', class1])
  ).lastID;
  const groupB = (
    await runSql('INSERT INTO groups (name, class_id) VALUES (?, ?)', ['Rouge', class1])
  ).lastID;

  const student1 = (
    await runSql(
      'INSERT INTO students (name, firstname, class_id, group_id) VALUES (?, ?, ?, ?)',
      ['Dupont', 'Alice', class1, groupA]
    )
  ).lastID;
  const student2 = (
    await runSql(
      'INSERT INTO students (name, firstname, class_id, group_id) VALUES (?, ?, ?, ?)',
      ['Martin', 'Léo', class1, groupB]
    )
  ).lastID;
  const student3 = (
    await runSql(
      'INSERT INTO students (name, firstname, class_id, group_id) VALUES (?, ?, ?, ?)',
      ['Durand', 'Emma', class2, null]
    )
  ).lastID;

  const act1 = (
    await runSql('INSERT INTO activities (title, content) VALUES (?, ?)', ['Calcul', '{}'])
  ).lastID;
  const act2 = (
    await runSql('INSERT INTO activities (title, content) VALUES (?, ?)', ['Grammaire', '{}'])
  ).lastID;

  const res1 = (
    await runSql(
      'INSERT INTO results (student_id, activity_id, score, completed_at, game_state, game_state_summary) VALUES (?, ?, ?, ?, ?, ?)',
      [student1, act1, 18, '2026-12-01T10:00:00Z', '{"big":"payload1"}', 'Résumé 1']
    )
  ).lastID;
  const res2 = (
    await runSql(
      'INSERT INTO results (student_id, activity_id, score, completed_at, game_state, game_state_summary) VALUES (?, ?, ?, ?, ?, ?)',
      [student2, act2, 14, '2026-12-01T11:00:00Z', '{"big":"payload2"}', 'Résumé 2']
    )
  ).lastID;
  const res3 = (
    await runSql(
      'INSERT INTO results (student_id, activity_id, score, completed_at, game_state, game_state_summary) VALUES (?, ?, ?, ?, ?, ?)',
      [student3, act1, 20, '2026-12-01T12:00:00Z', '{"big":"payload3"}', 'Résumé 3']
    )
  ).lastID;

  await t.test('sans filtre renvoie tous les résultats avec game_state par défaut', async () => {
    const response = await fetch(`${baseUrl}/results`);
    assert.equal(response.status, 200);
    const rows = await response.json();
    assert.deepEqual(rows.map((r) => r.id).sort((a, b) => a - b), [res1, res2, res3]);
    assert.equal(rows.find((r) => r.id === res1).game_state, '{"big":"payload1"}');
  });

  await t.test('filtre par classId et inclut game_state par défaut', async () => {
    const response = await fetch(`${baseUrl}/results?classId=${class1}`);
    assert.equal(response.status, 200);
    const rows = await response.json();
    assert.deepEqual(rows.map((r) => r.id).sort((a, b) => a - b), [res1, res2]);
    assert.equal(rows.find((r) => r.id === res1).game_state, '{"big":"payload1"}');
  });

  await t.test('omet game_state quand includeGameState=false tout en gardant game_state_summary', async () => {
    const response = await fetch(`${baseUrl}/results?studentId=${student1}&includeGameState=false`);
    assert.equal(response.status, 200);
    const rows = await response.json();
    assert.equal(rows.length, 1);
    assert.equal(rows[0].id, res1);
    assert.equal('game_state' in rows[0], false);
    assert.equal(rows[0].game_state_summary, 'Résumé 1');
  });

  await t.test('filtre par groupId et activityId combinés', async () => {
    const groupResp = await fetch(`${baseUrl}/results?groupId=${groupB}`);
    assert.equal(groupResp.status, 200);
    const groupRows = await groupResp.json();
    assert.deepEqual(groupRows.map((r) => r.id), [res2]);

    const actResp = await fetch(`${baseUrl}/results?activityId=${act1}`);
    assert.equal(actResp.status, 200);
    const actRows = await actResp.json();
    assert.deepEqual(actRows.map((r) => r.id).sort((a, b) => a - b), [res1, res3]);

    const comboResp = await fetch(
      `${baseUrl}/results?classId=${class1}&groupId=${groupA}&activityId=${act1}&includeGameState=false`
    );
    assert.equal(comboResp.status, 200);
    const comboRows = await comboResp.json();
    assert.deepEqual(comboRows.map((r) => r.id), [res1]);
    assert.equal('game_state' in comboRows[0], false);
  });

  await t.test('accepte également les alias snake_case', async () => {
    const response = await fetch(
      `${baseUrl}/results?class_id=${class2}&include_game_state=false`
    );
    assert.equal(response.status, 200);
    const rows = await response.json();
    assert.deepEqual(rows.map((r) => r.id), [res3]);
    assert.equal('game_state' in rows[0], false);
  });

  await t.test('renvoie 400 en français pour des paramètres invalides', async () => {
    const badClass = await fetch(`${baseUrl}/results?classId=abc`);
    assert.equal(badClass.status, 400);
    const badClassBody = await badClass.json();
    assert.match(badClassBody.error, /classId.*entier positif/i);

    const badStudent = await fetch(`${baseUrl}/results?studentId=0`);
    assert.equal(badStudent.status, 400);

    const badFlag = await fetch(`${baseUrl}/results?includeGameState=peut-etre`);
    assert.equal(badFlag.status, 400);
    const badFlagBody = await badFlag.json();
    assert.match(badFlagBody.error, /includeGameState/i);
  });
});
