import React, { Suspense, lazy, useState } from 'react';
import { Loader2, Menu, Radar } from 'lucide-react';
import { AuthScreen } from './components/auth/AuthScreen';
import { LeadDetailModal } from './components/crm/LeadDetailModal';
import { Sidebar } from './components/layout/Sidebar';
import { ToastContainer } from './components/ui/Toast';
import { AppProvider, useApp } from './context/AppContext';

const DashboardPage = lazy(() =>
  import('./pages/DashboardPage').then((m) => ({ default: m.DashboardPage }))
);
const GoogleMapsPage = lazy(() =>
  import('./pages/GoogleMapsPage').then((m) => ({ default: m.GoogleMapsPage }))
);
const InstagramPage = lazy(() =>
  import('./pages/InstagramPage').then((m) => ({ default: m.InstagramPage }))
);
const WhatsAppAutoPage = lazy(() =>
  import('./pages/WhatsAppAutoPage').then((m) => ({ default: m.WhatsAppAutoPage }))
);
const AiOutreachPage = lazy(() =>
  import('./pages/AiOutreachPage').then((m) => ({ default: m.AiOutreachPage }))
);
const CrmKanbanPage = lazy(() =>
  import('./pages/CrmKanbanPage').then((m) => ({ default: m.CrmKanbanPage }))
);
const FollowUpsPage = lazy(() =>
  import('./pages/FollowUpsPage').then((m) => ({ default: m.FollowUpsPage }))
);
const SettingsPage = lazy(() =>
  import('./pages/SettingsPage').then((m) => ({ default: m.SettingsPage }))
);

const PageLoader: React.FC = () => (
  <div className="flex items-center justify-center py-20 text-xs text-[#9299A3] gap-2.5">
    <Loader2 className="h-4 w-4 animate-spin text-[#C5A46D]" />
    Carregando módulo...
  </div>
);

const AppShell: React.FC = () => {
  const { activePage, supabaseConfigured, authLoading, user } = useApp();
  const [mobileOpen, setMobileOpen] = useState(false);

  if (authLoading) {
    return (
      <div className="min-h-screen bg-[#090A0C] flex items-center justify-center">
        <div className="flex items-center gap-3 text-sm text-[#9299A3]">
          <Loader2 className="h-4 w-4 animate-spin text-[#C5A46D]" />
          Carregando Lead Scanner Lite...
        </div>
      </div>
    );
  }

  if (supabaseConfigured && !user) {
    return (
      <>
        <AuthScreen />
        <ToastContainer />
      </>
    );
  }

  return (
    <div className="min-h-screen bg-[#090A0C] text-[#F5F5F5] flex">
      <Sidebar mobileOpen={mobileOpen} onCloseMobile={() => setMobileOpen(false)} />

      <div className="flex-1 min-w-0 flex flex-col">
        {/* Mobile top bar */}
        <header className="lg:hidden h-14 px-4 border-b border-[#262A30] bg-[#0D0F12] flex items-center justify-between sticky top-0 z-30">
          <div className="flex items-center gap-2">
            <div className="h-7 w-7 rounded-md border border-[#C5A46D]/35 bg-[#C5A46D]/10 flex items-center justify-center text-[#C5A46D]">
              <Radar className="h-3.5 w-3.5" />
            </div>
            <span className="text-sm font-semibold text-[#F5F5F5]">Lead Scanner Lite</span>
          </div>
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            className="p-2 rounded-lg text-[#9299A3] hover:text-[#F5F5F5] hover:bg-[#14161A]"
            aria-label="Abrir menu"
          >
            <Menu className="h-5 w-5" />
          </button>
        </header>

        <main className="flex-1 p-5 sm:p-7 lg:p-8 max-w-[1600px] w-full mx-auto">
          <Suspense fallback={<PageLoader />}>
            {activePage === 'dashboard' && <DashboardPage />}
            {activePage === 'google-maps' && <GoogleMapsPage />}
            {activePage === 'instagram' && <InstagramPage />}
            {activePage === 'whatsapp-auto' && <WhatsAppAutoPage />}
            {activePage === 'ai-outreach' && <AiOutreachPage />}
            {activePage === 'crm' && <CrmKanbanPage />}
            {activePage === 'follow-ups' && <FollowUpsPage />}
            {activePage === 'settings' && <SettingsPage />}
          </Suspense>
        </main>
      </div>

      <LeadDetailModal />
      <ToastContainer />
    </div>
  );
};

export function App() {
  return (
    <AppProvider>
      <AppShell />
    </AppProvider>
  );
}

export default App;
