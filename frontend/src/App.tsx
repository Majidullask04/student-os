import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AuthProvider } from './context/AuthContext';
import { ProtectedRoute } from './components/auth/ProtectedRoute';
import { AppLayout } from './components/layout/AppLayout';
import { Dashboard } from './pages/Dashboard';
import { Roadmap } from './pages/Roadmap';
import { Assistant } from './pages/Assistant';
import { Resources } from './pages/Resources';
import { Creators } from './pages/Creators';
import { Community } from './pages/Community';
import { Projects } from './pages/Projects';
import { Career } from './pages/Career';
import { Progress } from './pages/Progress';
import { Bookmarks } from './pages/Bookmarks';
import { PracticeSheets } from './pages/PracticeSheets';
import { Academics } from './pages/Academics';
import { Settings } from './pages/Settings';
import { Login } from './pages/Login';
import { Onboarding } from './pages/Onboarding';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      refetchOnWindowFocus: false,
      staleTime: 1000 * 60 * 5, // 5 minutes
    },
  },
});

import { ToastProvider } from './components/ui/Toast';

export const App: React.FC = () => {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <ToastProvider>
          <BrowserRouter>
          <Routes>
            {/* Public Authentication Routes */}
            <Route path="/login" element={<Login />} />

            {/* Protected routes */}
            <Route element={<ProtectedRoute />}>
              <Route path="/onboarding" element={<Onboarding />} />

              {/* Application shell */}
              <Route element={<AppLayout />}>
                <Route path="/" element={<Dashboard />} />
                <Route path="/roadmap" element={<Roadmap />} />
                <Route path="/learning" element={<Navigate to="/roadmap" replace />} />
                <Route path="/assistant" element={<Assistant />} />
                <Route path="/resources" element={<Resources />} />
                <Route path="/sheets" element={<PracticeSheets />} />
                <Route path="/creators" element={<Creators />} />
                <Route path="/community" element={<Community />} />
                <Route path="/projects" element={<Projects />} />
                <Route path="/career" element={<Career />} />
                <Route path="/progress" element={<Progress />} />
                <Route path="/academics" element={<Academics />} />
                <Route path="/bookmarks" element={<Bookmarks />} />
                <Route path="/settings" element={<Settings />} />
              </Route>
            </Route>

            {/* Fallback */}
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </BrowserRouter>
        </ToastProvider>
      </AuthProvider>
    </QueryClientProvider>
  );
};

export default App;
