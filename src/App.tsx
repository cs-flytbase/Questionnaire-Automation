import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { AuthProvider, useAuth } from "@/hooks/useAuth";
import { Toaster } from "@/components/ui/toaster";
import Layout from "@/components/Layout";
import Login from "@/pages/Login";
import Questionnaires from "@/pages/Questionnaires";
import ReviewAnswers from "@/pages/ReviewAnswers";
import KnowledgeHub from "@/pages/KnowledgeHub";
import KnowledgeGaps from "@/pages/KnowledgeGaps";
import GapsDashboard from "@/pages/GapsDashboard";

function ProtectedRoute({ children, adminOnly = false }: { children: React.ReactNode; adminOnly?: boolean }) {
  const { user, loading } = useAuth();
  if (loading) return <div className="flex items-center justify-center h-screen text-muted-foreground">Loading…</div>;
  if (!user) return <Navigate to="/login" replace />;
  if (adminOnly && user.role !== "admin") return <Navigate to="/" replace />;
  return <>{children}</>;
}

function AppRoutes() {
  const { user, loading } = useAuth();
  if (loading) return <div className="flex items-center justify-center h-screen text-muted-foreground">Loading…</div>;

  return (
    <Routes>
      <Route path="/login" element={user ? <Navigate to="/" replace /> : <Login />} />
      <Route
        path="/"
        element={
          <ProtectedRoute>
            <Layout />
          </ProtectedRoute>
        }
      >
        <Route index element={<Questionnaires />} />
        <Route path="questionnaires/:id/review" element={<ReviewAnswers />} />
        <Route
          path="knowledge-hub"
          element={
            <ProtectedRoute adminOnly>
              <KnowledgeHub />
            </ProtectedRoute>
          }
        />
        <Route path="knowledge-gaps" element={<KnowledgeGaps />} />
        <Route path="gaps" element={<GapsDashboard />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <AppRoutes />
        <Toaster />
      </AuthProvider>
    </BrowserRouter>
  );
}
