const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const bodyParser = require('body-parser');
const db = require('../db');
const { createFocusToken } = require('../utils/focusToken');
const { restrictExternalAccess } = require('../middlewares/restrictExternalAccess');
const focusRouter = require('./focus');
const resultsRouter = require('./results');
const teachersRouter = require('./teachers');
const wordsRouter = require('./words');

function createTestApp() {
  const app = express();
  app.use(bodyParser.json());
  app.use(restrictExternalAccess);
  app.use('/api/focus', focusRouter);
  app.use('/api/results', resultsRouter);
  app.use('/api/teachers', teachersRouter);
  app.use('/api/words', wordsRouter);
  return app;
}

describe('Sécurité Focus & Restriction Externe (ngrok)', () => {
  let server;
  let baseUrl;
  let testStudentId;
  let testActivityId;
  let testClassId;
  let testGroupId;
  const testSuffix = Date.now();

  before(async () => {
    const app = createTestApp();
    server = app.listen(0);
    const port = server.address().port;
    baseUrl = `http://localhost:${port}/api`;

    // Créer des données de test
    await new Promise((resolve) => {
      db.run('INSERT INTO classes (name) VALUES (?)', [`Classe_Focus_${testSuffix}`], function () {
        testClassId = this.lastID;
        db.run(
          'INSERT INTO groups (name, class_id, color) VALUES (?, ?, ?)',
          [`Groupe_Focus_${testSuffix}`, testClassId, '#3b82f6'],
          function () {
            testGroupId = this.lastID;
            db.run(
              'INSERT INTO students (name, firstname, class_id, group_id) VALUES (?, ?, ?, ?)',
              ['DUPONT', 'Jean', testClassId, testGroupId],
              function () {
                testStudentId = this.lastID;
                db.run(
                  'INSERT INTO activities (title, description, content, status) VALUES (?, ?, ?, ?)',
                  ['Activite Focus Test', 'Desc', JSON.stringify({ questionCount: 5 }), 'Active'],
                  function () {
                    testActivityId = this.lastID;
                    resolve();
                  }
                );
              }
            );
          }
        );
      });
    });
  });

  after(async () => {
    if (server) server.close();
    await new Promise((resolve) => {
      db.serialize(() => {
        if (testStudentId) db.run('DELETE FROM results WHERE student_id = ?', [testStudentId]);
        if (testStudentId) db.run('DELETE FROM students WHERE id = ?', [testStudentId]);
        if (testGroupId) db.run('DELETE FROM groups WHERE id = ?', [testGroupId]);
        if (testClassId) db.run('DELETE FROM classes WHERE id = ?', [testClassId]);
        if (testActivityId) db.run('DELETE FROM activities WHERE id = ?', [testActivityId]);
        resolve();
      });
    });
  });

  it('Local : permet de générer des jetons Focus via POST /api/focus/tokens', async () => {
    const res = await fetch(`${baseUrl}/focus/tokens`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        classId: testClassId,
        groupId: testGroupId,
        activityId: testActivityId,
        studentIds: [testStudentId],
      }),
    });

    assert.equal(res.status, 200);
    const data = await res.json();
    assert.ok(Array.isArray(data.tokens));
    assert.equal(data.tokens.length, 1);
    assert.equal(data.tokens[0].studentId, testStudentId);
    assert.ok(typeof data.tokens[0].token === 'string');
  });

  it('Local : permet de récupérer la session Focus via GET /api/focus/session', async () => {
    const token = createFocusToken({
      studentId: testStudentId,
      activityId: testActivityId,
      classId: testClassId,
      groupId: testGroupId,
    });

    const res = await fetch(`${baseUrl}/focus/session?token=${token}`);
    assert.equal(res.status, 200);
    const data = await res.json();
    assert.equal(data.student.id, testStudentId);
    assert.equal(data.student.firstname, 'Jean');
    assert.equal(data.activity.id, testActivityId);
    assert.equal(data.activity.content.questionCount, 5);
    assert.equal(data.className, `Classe_Focus_${testSuffix}`);
    assert.equal(data.groupName, `Groupe_Focus_${testSuffix}`);
    assert.equal(data.groupColor, '#3b82f6');
  });

  it('Externe (ngrok) : bloque les routes d administration (/api/teachers) avec 403', async () => {
    const res = await fetch(`${baseUrl}/teachers`, {
      headers: {
        'ngrok-trace-id': 'simulated-trace-id',
        'x-forwarded-host': 'test-tunnel.ngrok-free.app',
      },
    });

    assert.equal(res.status, 403);
    const data = await res.json();
    assert.ok(data.error.includes("Accès refusé depuis l'extérieur"));
  });

  it('Externe (ngrok) : autorise GET /api/focus/session avec un token valide', async () => {
    const token = createFocusToken({
      studentId: testStudentId,
      activityId: testActivityId,
      classId: testClassId,
      groupId: testGroupId,
    });

    const res = await fetch(`${baseUrl}/focus/session?token=${token}`, {
      headers: {
        'ngrok-trace-id': 'simulated-trace-id',
        'x-forwarded-host': 'test-tunnel.ngrok-free.app',
      },
    });

    assert.equal(res.status, 200);
    const data = await res.json();
    assert.equal(data.student.id, testStudentId);
  });

  it('Externe (ngrok) : refuse POST /api/results sans token Focus', async () => {
    const res = await fetch(`${baseUrl}/results`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'ngrok-trace-id': 'simulated-trace-id',
        'x-forwarded-host': 'test-tunnel.ngrok-free.app',
      },
      body: JSON.stringify({
        student_id: testStudentId,
        activity_id: testActivityId,
        score: 10,
      }),
    });

    assert.equal(res.status, 403);
    const data = await res.json();
    assert.ok(data.error.includes('jeton Focus valide est requis'));
  });

  it('Externe (ngrok) : refuse POST /api/results si l élève ou l activité ne correspond pas au jeton', async () => {
    const token = createFocusToken({
      studentId: testStudentId,
      activityId: testActivityId,
      classId: testClassId,
      groupId: testGroupId,
    });

    const res = await fetch(`${baseUrl}/results`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'ngrok-trace-id': 'simulated-trace-id',
        'x-forwarded-host': 'test-tunnel.ngrok-free.app',
      },
      body: JSON.stringify({
        focus_token: token,
        student_id: testStudentId + 999, // altéré
        activity_id: testActivityId,
        score: 10,
      }),
    });

    assert.equal(res.status, 403);
    const data = await res.json();
    assert.ok(data.error.includes('tentative de soumission'));
  });

  it('Externe (ngrok) : autorise POST /api/results avec token valide et données concordantes', async () => {
    const token = createFocusToken({
      studentId: testStudentId,
      activityId: testActivityId,
      classId: testClassId,
      groupId: testGroupId,
    });

    const res = await fetch(`${baseUrl}/results`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'ngrok-trace-id': 'simulated-trace-id',
        'x-forwarded-host': 'test-tunnel.ngrok-free.app',
      },
      body: JSON.stringify({
        focus_token: token,
        student_id: testStudentId,
        activity_id: testActivityId,
        score: 10,
        completed_at: new Date().toISOString(),
      }),
    });

    assert.equal(res.status, 200);
    const data = await res.json();
    assert.ok(data.id);
  });

  it('Externe (ngrok) : autorise la lecture des mots pour les activités (GET /api/words/random)', async () => {
    const res = await fetch(`${baseUrl}/words/random?limit=5`, {
      headers: {
        'ngrok-trace-id': 'simulated-trace-id',
        'x-forwarded-host': 'test-tunnel.ngrok-free.app',
      },
    });

    assert.equal(res.status, 200);
    const data = await res.json();
    assert.ok(Array.isArray(data.words));
  });

  it('Externe (ngrok) : refuse la modification du dictionnaire (POST /api/words)', async () => {
    const res = await fetch(`${baseUrl}/words`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'ngrok-trace-id': 'simulated-trace-id',
        'x-forwarded-host': 'test-tunnel.ngrok-free.app',
      },
      body: JSON.stringify({
        word: 'pirate',
      }),
    });

    assert.equal(res.status, 403);
    const data = await res.json();
    assert.ok(data.error.includes("Accès refusé depuis l'extérieur"));
  });
});
