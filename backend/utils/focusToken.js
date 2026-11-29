const crypto = require('crypto');

const DEFAULT_SECRET = process.env.FOCUS_TOKEN_SECRET || 'activites-classe-focus-secret-key-ce1-ce2';

function base64UrlEncode(str) {
  return Buffer.from(str)
    .toString('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
}

function base64UrlDecode(str) {
  let base64 = str.replace(/-/g, '+').replace(/_/g, '/');
  while (base64.length % 4) {
    base64 += '=';
  }
  return Buffer.from(base64, 'base64').toString('utf8');
}

/**
 * Génère un jeton signé HMAC-SHA256 pour une session Focus
 * @param {Object} payload { studentId, activityId, classId, groupId, expiresInHours }
 * @param {string} [secret]
 * @returns {string} Jeton signé au format header.body.signature
 */
function createFocusToken(payload, secret = DEFAULT_SECRET) {
  const expiresInHours = Number(payload.expiresInHours) || 24;
  const now = Math.floor(Date.now() / 1000);
  const exp = now + Math.floor(expiresInHours * 3600);

  const header = {
    alg: 'HS256',
    typ: 'FOCUS',
  };

  const body = {
    studentId: Number(payload.studentId),
    activityId: Number(payload.activityId),
    classId: Number(payload.classId),
    groupId: Number(payload.groupId),
    iat: now,
    exp,
  };

  const encodedHeader = base64UrlEncode(JSON.stringify(header));
  const encodedBody = base64UrlEncode(JSON.stringify(body));
  const data = `${encodedHeader}.${encodedBody}`;

  const signature = crypto
    .createHmac('sha256', secret)
    .update(data)
    .digest('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');

  return `${data}.${signature}`;
}

/**
 * Valide un jeton Focus et renvoie la charge utile si valide
 * @param {string} token
 * @param {string} [secret]
 * @returns {{ valid: boolean, payload?: Object, error?: string }}
 */
function verifyFocusToken(token, secret = DEFAULT_SECRET) {
  if (!token || typeof token !== 'string') {
    return { valid: false, error: 'Jeton manquant ou invalide' };
  }

  const parts = token.trim().split('.');
  if (parts.length !== 3) {
    return { valid: false, error: 'Format de jeton invalide' };
  }

  const [encodedHeader, encodedBody, signature] = parts;
  const data = `${encodedHeader}.${encodedBody}`;

  const expectedSignature = crypto
    .createHmac('sha256', secret)
    .update(data)
    .digest('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');

  // Comparaison en temps constant pour éviter les attaques temporelles
  const sigBuffer = Buffer.from(signature);
  const expectedBuffer = Buffer.from(expectedSignature);

  if (sigBuffer.length !== expectedBuffer.length || !crypto.timingSafeEqual(sigBuffer, expectedBuffer)) {
    return { valid: false, error: 'Signature du jeton invalide' };
  }

  try {
    const body = JSON.parse(base64UrlDecode(encodedBody));
    const now = Math.floor(Date.now() / 1000);

    if (body.exp && now > body.exp) {
      return { valid: false, error: 'Jeton expiré' };
    }

    return { valid: true, payload: body };
  } catch (err) {
    return { valid: false, error: 'Charge utile du jeton corrompue' };
  }
}

module.exports = {
  createFocusToken,
  verifyFocusToken,
};
