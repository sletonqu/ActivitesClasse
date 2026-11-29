const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { createFocusToken, verifyFocusToken } = require('./focusToken');

describe('backend/utils/focusToken', () => {
  it('crée et valide un jeton focus valide', () => {
    const payload = {
      studentId: 10,
      activityId: 2,
      classId: 1,
      groupId: 3,
      expiresInHours: 1,
    };

    const token = createFocusToken(payload);
    assert.equal(typeof token, 'string');
    assert.equal(token.split('.').length, 3);

    const result = verifyFocusToken(token);
    assert.equal(result.valid, true);
    assert.equal(result.payload.studentId, 10);
    assert.equal(result.payload.activityId, 2);
    assert.equal(result.payload.classId, 1);
    assert.equal(result.payload.groupId, 3);
    assert.ok(result.payload.exp > Math.floor(Date.now() / 1000));
  });

  it('rejette un jeton avec une signature altérée', () => {
    const token = createFocusToken({
      studentId: 5,
      activityId: 1,
      classId: 1,
      groupId: 1,
    });

    const parts = token.split('.');
    const corruptedSignature = parts[2].slice(0, -2) + 'aa';
    const tamperedToken = `${parts[0]}.${parts[1]}.${corruptedSignature}`;

    const result = verifyFocusToken(tamperedToken);
    assert.equal(result.valid, false);
    assert.equal(result.error, 'Signature du jeton invalide');
  });

  it('rejette un jeton avec une charge utile modifiée', () => {
    const token = createFocusToken({
      studentId: 5,
      activityId: 1,
      classId: 1,
      groupId: 1,
    });

    const parts = token.split('.');
    const maliciousBody = Buffer.from(JSON.stringify({ studentId: 99 })).toString('base64');
    const tamperedToken = `${parts[0]}.${maliciousBody}.${parts[2]}`;

    const result = verifyFocusToken(tamperedToken);
    assert.equal(result.valid, false);
  });

  it('rejette un jeton expiré', () => {
    const token = createFocusToken({
      studentId: 5,
      activityId: 1,
      classId: 1,
      groupId: 1,
      expiresInHours: -1,
    });

    const result = verifyFocusToken(token);
    assert.equal(result.valid, false);
    assert.equal(result.error, 'Jeton expiré');
  });

  it('gère les entrées invalides ou nulles', () => {
    assert.equal(verifyFocusToken(null).valid, false);
    assert.equal(verifyFocusToken('').valid, false);
    assert.equal(verifyFocusToken('invalide').valid, false);
    assert.equal(verifyFocusToken('a.b').valid, false);
  });
});
