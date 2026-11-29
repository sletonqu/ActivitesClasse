
import React, { Suspense, lazy } from "react";
import { BrowserRouter as Router, Routes, Route } from "react-router-dom";
import RestrictedRouteGuard from "./components/RestrictedRouteGuard";

const AdminView = lazy(() => import("./views/AdminView"));
const TeacherView = lazy(() => import("./views/TeacherView"));
const StudentView = lazy(() => import("./views/StudentView"));
const ResultsView = lazy(() => import("./views/ResultsView"));
const VocabularyEvaluationPage = lazy(() => import("./views/VocabularyEvaluationPage"));

function App() {
  return (
    <Router>
      <Suspense
        fallback={
          <div className="flex h-screen items-center justify-center bg-slate-50 text-slate-500 font-medium">
            <div className="flex flex-col items-center gap-3">
              <div className="h-8 w-8 animate-spin rounded-full border-4 border-emerald-500 border-t-transparent" />
              <span>Chargement...</span>
            </div>
          </div>
        }
      >
        <Routes>
          <Route
            path="/admin"
            element={
              <RestrictedRouteGuard>
                <AdminView />
              </RestrictedRouteGuard>
            }
          />
          <Route
            path="/teacher"
            element={
              <RestrictedRouteGuard>
                <TeacherView />
              </RestrictedRouteGuard>
            }
          />
          <Route
            path="/results"
            element={
              <RestrictedRouteGuard>
                <ResultsView />
              </RestrictedRouteGuard>
            }
          />
          <Route
            path="/vocabulary-evaluation"
            element={
              <RestrictedRouteGuard>
                <VocabularyEvaluationPage />
              </RestrictedRouteGuard>
            }
          />
          <Route path="/" element={<StudentView />} />
        </Routes>
      </Suspense>
    </Router>
  );
}

export default App;
