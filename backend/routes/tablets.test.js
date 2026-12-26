const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const bodyParser = require('body-parser');
const db = require('../db');
const { restrictExternalAccess } = require('../middlewares/restrictExternalAccess');
const { createTabletsRouter } = require('./tablets');
const studentsRouter = require('./students');

describe('Routes /api/tablets (provider agnostique, capacités & attributions élèves)', () => {
  let server;
  let baseUrl;
  let testClassId;
  let studentAliceId;
  let studentBobId;
  const mockCalls = [];
  const testSuffix = Date.now();

  let activeProvider;

  const fullProvider = {
    provider: 'neos',
    label: 'NEOS',
    capabilities: {
      power: ['wakeup', 'reboot', 'shutdown'],
      screen: ['lock', 'unlock'],
      websites: { enabled: true, restrictedMode: true, maxUrls: 10 },
      screenshots: { enabled: true, defaultPeriodMs: 10000 },
    },
    isConfigured: () => true,
    getStatus: () => ({
      configured: true,
      provider: 'neos',
      label: 'NEOS',
      capabilities: fullProvider.capabilities,
    }),
    getDevices: async ({ forceRefresh } = {}) => {
      mockCalls.push({ method: 'getDevices', forceRefresh });
      return [
        {
          id: '974',
          provider: 'neos',
          name: 'DD-01',
          type: 'TABLET',
          power: 'ON',
          isOnline: true,
          os: 'ANDROID',
          osVersion: '14',
        },
        {
          id: '964',
          provider: 'neos',
          name: 'DD-02',
          type: 'TABLET',
          power: 'UNREACHABLE',
          isOnline: false,
          os: 'ANDROID',
          osVersion: '14',
        },
      ];
    },
    sendPowerCommand: async (deviceIds, action) => {
      mockCalls.push({ method: 'sendPowerCommand', deviceIds, action });
      return { ok: true, target: deviceIds.map(String), action };
    },
    pushWebsites: async (deviceIds, urls, options) => {
      mockCalls.push({ method: 'pushWebsites', deviceIds, urls, options });
      return {
        ok: true,
        target: deviceIds.map(String),
        urls,
        secured: Boolean(options?.secured),
      };
    },
    sendScreenLock: async (deviceIds, action) => {
      mockCalls.push({ method: 'sendScreenLock', deviceIds, action });
      return { ok: true, target: deviceIds.map(String), action };
    },
    getDeviceScreenshot: async (deviceId, options) => {
      mockCalls.push({ method: 'getDeviceScreenshot', deviceId, options });
      return {
        buffer: Buffer.from([0x89, 0x50, 0x4e, 0x47]),
        contentType: 'image/png',
      };
    },
  };

  // Exemple d'un futur opérateur local sans contrôle d'alimentation ni écran
  const localProvider = {
    provider: 'local-kiosk',
    label: 'Mode local',
    capabilities: {
      power: [],
      screen: [],
      websites: { enabled: true, restrictedMode: false, maxUrls: 1 },
      screenshots: { enabled: false, defaultPeriodMs: 0 },
    },
    isConfigured: () => true,
    getStatus: () => ({
      configured: true,
      provider: 'local-kiosk',
      label: 'Mode local',
      capabilities: localProvider.capabilities,
    }),
    getDevices: async () => [
      { id: 'tab-uuid-01', provider: 'local-kiosk', name: 'Tablette 01', power: 'ON', isOnline: true },
    ],
    pushWebsites: async (deviceIds, urls, options) => {
      mockCalls.push({ method: 'localPushWebsites', deviceIds, urls, options });
      return { ok: true, target: deviceIds.map(String), urls, secured: false };
    },
  };

  before(async () => {
    activeProvider = fullProvider;
    const app = express();
    app.use(bodyParser.json());
    app.use(restrictExternalAccess);
    app.use('/api/tablets', createTabletsRouter(() => activeProvider));
    app.use('/api/students', studentsRouter);

    server = app.listen(0);
    baseUrl = `http://localhost:${server.address().port}/api`;

    await new Promise((resolve, reject) => {
      db.run('INSERT INTO classes (name) VALUES (?)', [`Classe_Tablettes_${testSuffix}`], function (err) {
        if (err) return reject(err);
        testClassId = this.lastID;
        db.run(
          'INSERT INTO students (name, firstname, class_id) VALUES (?, ?, ?)',
          ['DUPONT', 'Alice', testClassId],
          function (errA) {
            if (errA) return reject(errA);
            studentAliceId = this.lastID;
            db.run(
              'INSERT INTO students (name, firstname, class_id) VALUES (?, ?, ?)',
              ['MARTIN', 'Bob', testClassId],
              function (errB) {
                if (errB) return reject(errB);
                studentBobId = this.lastID;
                resolve();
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
        if (testClassId) {
          db.run(
            'DELETE FROM student_tablets WHERE student_id IN (SELECT id FROM students WHERE class_id = ?)',
            [testClassId]
          );
          db.run('DELETE FROM students WHERE class_id = ?', [testClassId]);
          db.run('DELETE FROM classes WHERE id = ?', [testClassId]);
        }
        resolve();
      });
    });
  });

  it('retourne le statut avec le label et les capacités de l’opérateur actif', async () => {
    activeProvider = fullProvider;
    const res = await fetch(`${baseUrl}/tablets/status`);
    assert.equal(res.status, 200);
    const status = await res.json();
    assert.equal(status.configured, true);
    assert.equal(status.provider, 'neos');
    assert.equal(status.label, 'NEOS');
    assert.deepEqual(status.capabilities.power, ['wakeup', 'reboot', 'shutdown']);
  });

  it('retourne la liste des tablettes via GET /api/tablets', async () => {
    activeProvider = fullProvider;
    const res = await fetch(`${baseUrl}/tablets?refresh=true`);
    assert.equal(res.status, 200);
    const data = await res.json();
    assert.equal(data.configured, true);
    assert.equal(data.provider, 'neos');
    assert.equal(data.devices.length, 2);
    assert.equal(data.devices[0].id, '974');
    assert.equal(mockCalls.at(-1).forceRefresh, true);
  });

  it('renvoie 501 si une capacité (power / screen) n’est pas supportée par l’opérateur actif', async () => {
    activeProvider = localProvider;

    const powerRes = await fetch(`${baseUrl}/tablets/power`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ deviceIds: ['tab-uuid-01'], action: 'reboot' }),
    });
    assert.equal(powerRes.status, 501);
    const powerData = await powerRes.json();
    assert.equal(powerData.code, 'CAPABILITY_NOT_SUPPORTED');

    const screenRes = await fetch(`${baseUrl}/tablets/screen`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ deviceIds: ['tab-uuid-01'], action: 'lock' }),
    });
    assert.equal(screenRes.status, 501);

    // En revanche pushWebsites fonctionne avec ID texte (UUID) et force secured=false
    const webRes = await fetch(`${baseUrl}/tablets/websites`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        deviceIds: ['tab-uuid-01'],
        url: 'http://192.168.1.10:3000/?classId=1',
        secured: true,
      }),
    });
    assert.equal(webRes.status, 200);
    assert.equal(mockCalls.at(-1).options.secured, false);

    activeProvider = fullProvider;
  });

  it('envoie une commande alimentation valide et rejette une action invalide', async () => {
    activeProvider = fullProvider;
    const badRes = await fetch(`${baseUrl}/tablets/power`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ deviceIds: ['974'], action: 'explode' }),
    });
    assert.equal(badRes.status, 400);

    const okRes = await fetch(`${baseUrl}/tablets/power`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ deviceIds: ['974', '964'], action: 'reboot' }),
    });
    assert.equal(okRes.status, 200);
    const data = await okRes.json();
    assert.equal(data.ok, true);
    assert.match(data.message, /redémarrage/i);
  });

  it('gère les attributions élève <-> tablette (IDs texte, isolation par opérateur, exclusivité et cascade)', async () => {
    // 1. Attribuer une tablette à Alice sur un opérateur local avec ID texte alphanumérique
    activeProvider = localProvider;
    const resLocal = await fetch(`${baseUrl}/tablets/assignments/${studentAliceId}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ deviceId: 'tab-uuid-01', deviceName: 'Tablette 01' }),
    });
    assert.equal(resLocal.status, 200);
    const localList = await (await fetch(`${baseUrl}/tablets/assignments?classId=${testClassId}`)).json();
    assert.equal(localList.length, 1);
    assert.equal(localList[0].device_id, 'tab-uuid-01');
    assert.equal(localList[0].provider, 'local-kiosk');

    // 2. Sur NEOS, la liste d'attributions est isolée (ne mélange pas les anciens IDs)
    activeProvider = fullProvider;
    const neosEmptyList = await (await fetch(`${baseUrl}/tablets/assignments?classId=${testClassId}`)).json();
    assert.equal(neosEmptyList.length, 0);

    // 3. Attribuer DD-01 ('974') à Alice puis à Bob -> libère Alice
    await fetch(`${baseUrl}/tablets/assignments/${studentAliceId}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ deviceId: '974', deviceName: 'DD-01' }),
    });
    await fetch(`${baseUrl}/tablets/assignments/${studentBobId}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ deviceId: '974', deviceName: 'DD-01' }),
    });

    const neosList = await (await fetch(`${baseUrl}/tablets/assignments?classId=${testClassId}`)).json();
    assert.equal(neosList.length, 1);
    assert.equal(neosList[0].student_id, studentBobId);
    assert.equal(neosList[0].device_id, '974');

    // 4. Suppression de Bob -> nettoie son attribution en base
    const delStudentRes = await fetch(`${baseUrl}/students/${studentBobId}`, {
      method: 'DELETE',
    });
    assert.equal(delStudentRes.status, 200);

    const afterDel = await (await fetch(`${baseUrl}/tablets/assignments?classId=${testClassId}`)).json();
    assert.equal(afterDel.length, 0);
  });

  it('renvoie un aperçu image via GET /api/tablets/:deviceId/screenshot et 501 si non supporté', async () => {
    activeProvider = fullProvider;
    const okRes = await fetch(`${baseUrl}/tablets/974/screenshot?size=300`);
    assert.equal(okRes.status, 200);
    assert.equal(okRes.headers.get('content-type'), 'image/png');
    assert.match(okRes.headers.get('cache-control') || '', /no-store/);
    const bytes = Buffer.from(await okRes.arrayBuffer());
    assert.deepEqual(bytes, Buffer.from([0x89, 0x50, 0x4e, 0x47]));
    assert.equal(mockCalls.at(-1).options.size, 300);

    activeProvider = localProvider;
    const unsupportedRes = await fetch(`${baseUrl}/tablets/tab-uuid-01/screenshot`);
    assert.equal(unsupportedRes.status, 501);

    activeProvider = fullProvider;
  });

  it('bloque strictement /api/tablets depuis un accès externe (ngrok)', async () => {
    const res = await fetch(`${baseUrl}/tablets`, {
      headers: {
        'ngrok-trace-id': 'external-tablet-request',
        'x-forwarded-host': 'ecole.ngrok-free.app',
      },
    });
    assert.equal(res.status, 403);
  });
});
