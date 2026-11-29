import React from "react";
import { isExternalHost } from "../utils/networkEnvironment";

/**
 * Garde de route bloquant l'accès aux interfaces d'administration/gestion
 * lorsque la requête provient d'un tunnel externe (ex: ngrok).
 */
export default function RestrictedRouteGuard({ children }) {
  if (isExternalHost()) {
    return (
      <main
        id="external-access-denied"
        className="flex min-h-screen items-center justify-center bg-slate-100 p-4"
      >
        <div className="max-w-md w-full rounded-2xl bg-white p-6 sm:p-8 shadow-xl border border-slate-200 text-center space-y-4">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-red-100 text-red-600 text-2xl font-black">
            🔒
          </div>
          <h1 className="text-xl font-extrabold text-slate-800">
            Accès réservé au réseau de l'école
          </h1>
          <p className="text-sm text-slate-600 leading-relaxed">
            Les interfaces d'administration et de gestion des résultats ne sont pas accessibles
            depuis l'extérieur de la classe.
          </p>
          <div className="pt-2">
            <a
              id="back-to-home-link"
              href="/"
              className="inline-flex items-center justify-center rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-bold text-white shadow-md hover:bg-indigo-700 transition-colors"
            >
              Retour à l'accueil
            </a>
          </div>
        </div>
      </main>
    );
  }

  return children;
}
