const { verifyFocusToken } = require('../utils/focusToken');

/**
 * Détermine si la requête provient d'un tunnel externe (ngrok ou hôte distant)
 * @param {import('express').Request} req
 * @returns {boolean}
 */
function isExternalRequest(req) {
  if (process.env.ENFORCE_EXTERNAL_RESTRICTION === 'true') {
    return true;
  }

  const ngrokTraceId = req.headers['ngrok-trace-id'];
  if (ngrokTraceId) {
    return true;
  }

  const forwardedHost = (req.headers['x-forwarded-host'] || '').toLowerCase();
  const host = (req.headers['host'] || '').toLowerCase();

  const isNgrokDomain = (h) =>
    h.includes('.ngrok-free.app') ||
    h.includes('.ngrok.io') ||
    h.includes('.ngrok-free.dev') ||
    h.includes('ngrok');

  if (isNgrokDomain(forwardedHost) || isNgrokDomain(host)) {
    return true;
  }

  // Vérifier également si l'hôte correspond à VITE_NGROK_PUBLIC_URL si configuré
  const ngrokPublicUrl = (process.env.VITE_NGROK_PUBLIC_URL || '').trim();
  if (ngrokPublicUrl) {
    try {
      const withProto = /^https?:\/\//i.test(ngrokPublicUrl) ? ngrokPublicUrl : `https://${ngrokPublicUrl}`;
      const publicHost = new URL(withProto).host.toLowerCase();
      if ((forwardedHost && forwardedHost.includes(publicHost)) || (host && host.includes(publicHost))) {
        return true;
      }
    } catch (e) {
      // Ignorer si URL invalide
    }
  }

  return false;
}

/**
 * Middleware Express restreignant les requêtes externes uniquement au mode Focus
 */
function restrictExternalAccess(req, res, next) {
  if (!isExternalRequest(req)) {
    return next();
  }

  const path = req.path;
  const method = req.method;

  // 1. Assets statiques autorisés
  if (
    path.startsWith('/screenshots') ||
    path.startsWith('/vocabulary-images') ||
    path.startsWith('/api/vocabulary-images')
  ) {
    return next();
  }

  // 2. Récupération de la session Focus
  if (method === 'GET' && path === '/api/focus/session') {
    return next();
  }

  // 3. Contenu pédagogique d'exercice (lecture seule nécessaire aux activités en mode Focus)
  if (method === 'GET') {
    // Dictionnaire et mots aléatoires pour tri et classification
    if (path === '/api/words' || path === '/api/words/random') {
      return next();
    }

    // Phrases et verbes générés pour l'entraînement
    if (
      path === '/api/ai/generated-sentences/practice' ||
      path === '/api/ai/sentences-by-word' ||
      path === '/api/ai/verbs-by-ending'
    ) {
      return next();
    }

    // Session de découverte/révision du vocabulaire
    if (path === '/api/vocabulary/session') {
      return next();
    }

    // Dernier état de jeu pour les activités interactives (CodeJunior, etc.)
    if (path === '/api/results/game-state') {
      return next();
    }
  }

  // 4. Mise à jour de la progression du vocabulaire pour l'élève en atelier
  if (method === 'POST' && path === '/api/vocabulary/progress/update') {
    return next();
  }

  // 5. Envoi de résultat d'une session Focus
  if (method === 'POST' && path === '/api/results') {
    const token = req.body?.focus_token || req.headers['x-focus-token'] || req.query.token;
    const verification = verifyFocusToken(token);

    if (!verification.valid) {
      return res.status(403).json({
        error: 'Accès externe refusé : un jeton Focus valide est requis pour enregistrer un résultat.',
      });
    }

    const { studentId, activityId } = verification.payload;
    const resultStudentId = Number(req.body?.student_id);
    const resultActivityId = Number(req.body?.activity_id);

    if (resultStudentId !== studentId || resultActivityId !== activityId) {
      return res.status(403).json({
        error: 'Accès externe refusé : tentative de soumission de résultat pour un autre élève ou activité.',
      });
    }

    return next();
  }

  // Tout le reste est strictement interdit depuis l'extérieur
  return res.status(403).json({
    error: "Accès refusé depuis l'extérieur. Seul le mode Atelier (Focus) est autorisé.",
  });
}

module.exports = {
  isExternalRequest,
  restrictExternalAccess,
};
