import React from 'react';
import { UserMiniApp } from './pages/UserMiniApp';
import { AdminPanel } from './pages/AdminPanel';

export default function App() {
  const isAdminRoute =
    typeof window !== 'undefined' && window.location.pathname.startsWith('/admin');

  return isAdminRoute ? <AdminPanel /> : <UserMiniApp />;
}
