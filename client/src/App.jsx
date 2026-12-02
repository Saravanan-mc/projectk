import { lazy, Suspense } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import { ToastProvider } from './components/Toast';
import { LoginPage } from './pages/LoginPage';
import { DashboardPage } from './pages/DashboardPage';
import { AttendancePage } from './pages/AttendancePage';

const AddStudentPage = lazy(() =>
  import('./pages/AddStudentPage').then((m) => ({ default: m.AddStudentPage }))
);
const StudentsPage = lazy(() =>
  import('./pages/StudentsPage').then((m) => ({ default: m.StudentsPage }))
);
const StudentProfilePage = lazy(() =>
  import('./pages/StudentProfilePage').then((m) => ({ default: m.StudentProfilePage }))
);
const EditStudentPage = lazy(() =>
  import('./pages/EditStudentPage').then((m) => ({ default: m.EditStudentPage }))
);
const FeePaymentPage = lazy(() =>
  import('./pages/FeePaymentPage').then((m) => ({ default: m.FeePaymentPage }))
);
const FeesPendingPage = lazy(() =>
  import('./pages/FeesPendingPage').then((m) => ({ default: m.FeesPendingPage }))
);
const DailyPointsPage = lazy(() =>
  import('./pages/DailyPointsPage').then((m) => ({ default: m.DailyPointsPage }))
);
const BlackMarksPage = lazy(() =>
  import('./pages/BlackMarksPage').then((m) => ({ default: m.BlackMarksPage }))
);
const WeeklyTestsPage = lazy(() =>
  import('./pages/WeeklyTestsPage').then((m) => ({ default: m.WeeklyTestsPage }))
);
const ReportsPage = lazy(() =>
  import('./pages/ReportsPage').then((m) => ({ default: m.ReportsPage }))
);
const ManageAdminsPage = lazy(() =>
  import('./pages/ManageAdminsPage').then((m) => ({ default: m.ManageAdminsPage }))
);
const SettingsPage = lazy(() =>
  import('./pages/SettingsPage').then((m) => ({ default: m.SettingsPage }))
);
const StudentDashboardPage = lazy(() =>
  import('./pages/StudentDashboardPage').then((m) => ({ default: m.StudentDashboardPage }))
);
const BatchDashboardPage = lazy(() =>
  import('./pages/BatchDashboardPage').then((m) => ({ default: m.BatchDashboardPage }))
);

function FullScreenSpinner() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 dark:bg-slate-950">
      <div className="h-10 w-10 animate-spin rounded-full border-4 border-indigo-600 border-t-transparent" />
    </div>
  );
}

function ProtectedRoute({ children, superAdminOnly = false, adminOnly = false, studentOnly = false }) {
  const { isAuthenticated, isSuperAdmin, isAdmin, isStudent, loading } = useAuth();

  if (loading) {
    return <FullScreenSpinner />;
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  if (superAdminOnly && !isSuperAdmin) {
    return <Navigate to="/" replace />;
  }

  if (adminOnly && !isAdmin) {
    return <Navigate to="/" replace />;
  }

  if (studentOnly && !isStudent) {
    return <Navigate to="/" replace />;
  }

  return children;
}

function HomeRouter() {
  const { isStudent } = useAuth();
  return isStudent ? <StudentDashboardPage section="overview" /> : <DashboardPage />;
}

function PublicOnlyRoute({ children }) {
  const { isAuthenticated, loading } = useAuth();
  if (loading) return null;
  if (isAuthenticated) return <Navigate to="/" replace />;
  return children;
}

export default function App() {
  return (
    <ThemeProvider>
      <ToastProvider>
        <AuthProvider>
          <BrowserRouter>
            <Suspense fallback={<FullScreenSpinner />}>
              <Routes>
                <Route
                  path="/login"
                  element={
                    <PublicOnlyRoute>
                      <LoginPage />
                    </PublicOnlyRoute>
                  }
                />

                <Route
                  path="/"
                  element={
                    <ProtectedRoute>
                      <HomeRouter />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/my/attendance"
                  element={
                    <ProtectedRoute studentOnly>
                      <StudentDashboardPage section="attendance" />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/my/marks"
                  element={
                    <ProtectedRoute studentOnly>
                      <StudentDashboardPage section="marks" />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/my/fees"
                  element={
                    <ProtectedRoute studentOnly>
                      <StudentDashboardPage section="fees" />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/my/profile"
                  element={
                    <ProtectedRoute studentOnly>
                      <StudentDashboardPage section="profile" />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/attendance"
                  element={
                    <ProtectedRoute adminOnly>
                      <AttendancePage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/students/new"
                  element={
                    <ProtectedRoute adminOnly>
                      <AddStudentPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/reports"
                  element={
                    <ProtectedRoute adminOnly>
                      <ReportsPage />
                    </ProtectedRoute>
                  }
                />

                {/* Super Admin Only Routes */}
                <Route
                  path="/batches/:batch"
                  element={
                    <ProtectedRoute superAdminOnly>
                      <BatchDashboardPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/students"
                  element={
                    <ProtectedRoute superAdminOnly>
                      <StudentsPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/students/:id"
                  element={
                    <ProtectedRoute superAdminOnly>
                      <StudentProfilePage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/students/:id/edit"
                  element={
                    <ProtectedRoute superAdminOnly>
                      <EditStudentPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/students/:id/fees"
                  element={
                    <ProtectedRoute superAdminOnly>
                      <FeePaymentPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/fees/due"
                  element={
                    <ProtectedRoute superAdminOnly>
                      <FeesPendingPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/fees/pending"
                  element={
                    <ProtectedRoute superAdminOnly>
                      <FeesPendingPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/points"
                  element={
                    <ProtectedRoute superAdminOnly>
                      <DailyPointsPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/blackmarks"
                  element={
                    <ProtectedRoute superAdminOnly>
                      <BlackMarksPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/tests"
                  element={
                    <ProtectedRoute superAdminOnly>
                      <WeeklyTestsPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/admins"
                  element={
                    <ProtectedRoute superAdminOnly>
                      <ManageAdminsPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/settings"
                  element={
                    <ProtectedRoute superAdminOnly>
                      <SettingsPage />
                    </ProtectedRoute>
                  }
                />

                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </Suspense>
          </BrowserRouter>
        </AuthProvider>
      </ToastProvider>
    </ThemeProvider>
  );
}
