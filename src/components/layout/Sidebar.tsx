import React from 'react';
import {
  BellRing,
  Database,
  Kanban,
  LayoutDashboard,
  LogOut,
  MapPin,
  MessageCircle,
  Radar,
  Settings,
  Sparkles,
  X,
} from 'lucide-react';
import { InstagramIcon } from '../ui/Icons';
import { useApp } from '../../context/AppContext';
import type { ActivePage } from '../../types';

interface SidebarProps {
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({ mobileOpen, onCloseMobile }) => {
  const {
    activePage,
    setActivePage,
    leads,
    followUps,
    storageMode,
    integrations,
    user,
    signOut,
  } = useApp();

  const now = new Date();
  const urgentFollowUps = followUps.filter((f) => {
    if (f.status !== 'pendente') return false;
    const due = new Date(f.due_at);
    return due <= new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59);
  }).length;

  const navGroups: Array<{
    title: string;
    items: Array<{
      id: ActivePage;
      label: string;
      icon: React.FC<{ className?: string }>;
      badge?: number;
      badgeAccent?: boolean;
    }>;
  }> = [
    {
      title: 'Visão Geral',
      items: [{ id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard }],
    },
    {
      title: 'Prospecção',
      items: [
        { id: 'google-maps', label: 'Google Maps', icon: MapPin },
        { id: 'instagram', label: 'Instagram', icon: InstagramIcon },
      ],
    },
    {
      title: 'Conversão & CRM',
      items: [
        { id: 'whatsapp-auto', label: 'WhatsApp Auto', icon: MessageCircle },
        { id: 'ai-outreach', label: 'ALPHA AI', icon: Sparkles },
        { id: 'crm', label: 'CRM Kanban', icon: Kanban, badge: leads.length || undefined },
        {
          id: 'follow-ups',
          label: 'Follow-ups',
          icon: BellRing,
          badge: urgentFollowUps || undefined,
          badgeAccent: urgentFollowUps > 0,
        },
      ],
    },
    {
      title: 'Sistema',
      items: [{ id: 'settings', label: 'Configurações', icon: Settings }],
    },
  ];

  const configuredApisCount = [
    integrations.supabase.configured,
    integrations.googlePlaces.configured,
    integrations.ai.configured,
    integrations.whatsapp.configured,
    integrations.instagram.configured,
  ].filter(Boolean).length;

  const handleNav = (id: ActivePage) => {
    setActivePage(id);
    onCloseMobile();
  };

  const content = (
    <div className="flex h-full flex-col bg-[#0D0F12] border-r border-[#262A30] w-64 select-none">
      {/* Brand header */}
      <div className="flex items-center justify-between px-5 h-16 border-b border-[#262A30]">
        <button
          type="button"
          onClick={() => handleNav('dashboard')}
          className="flex items-center gap-2.5 text-left"
        >
          <div className="h-8 w-8 rounded-lg border border-[#C5A46D]/35 bg-[#C5A46D]/10 flex items-center justify-center text-[#C5A46D]">
            <Radar className="h-4 w-4" />
          </div>
          <div>
            <span className="block text-sm font-semibold text-[#F5F5F5] tracking-tight leading-none">
              Lead Scanner
            </span>
            <span className="block text-[10px] uppercase tracking-[0.14em] text-[#C5A46D] mt-1 font-medium">
              Lite CRM
            </span>
          </div>
        </button>

        <button
          type="button"
          onClick={onCloseMobile}
          className="lg:hidden text-[#9299A3] hover:text-[#F5F5F5] p-1"
          aria-label="Fechar menu"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* Navigation */}
      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-6">
        {navGroups.map((group) => (
          <div key={group.title}>
            <p className="px-2.5 mb-2 text-[11px] font-medium uppercase tracking-[0.08em] text-[#68707C]">
              {group.title}
            </p>
            <div className="space-y-0.5">
              {group.items.map((item) => {
                const Icon = item.icon;
                const active = activePage === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleNav(item.id)}
                    className={`w-full flex items-center justify-between px-2.5 py-2 rounded-lg text-[13px] font-medium transition-colors ${
                      active
                        ? 'bg-[#14161A] text-[#F5F5F5] border border-[#262A30]'
                        : 'text-[#9299A3] hover:text-[#F5F5F5] hover:bg-[#14161A]/60 border border-transparent'
                    }`}
                  >
                    <span className="flex items-center gap-2.5">
                      <Icon
                        className={`h-4 w-4 ${active ? 'text-[#C5A46D]' : 'text-[#9299A3]'}`}
                      />
                      {item.label}
                    </span>
                    {item.badge !== undefined && (
                      <span
                        className={`px-1.5 py-0.5 text-[11px] rounded-md tabular-nums font-medium ${
                          item.badgeAccent
                            ? 'bg-[#C5A46D]/15 text-[#C5A46D] border border-[#C5A46D]/30'
                            : 'bg-[#1A1D23] text-[#9299A3]'
                        }`}
                      >
                        {item.badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      {/* Bottom status panel */}
      <div className="p-3 border-t border-[#262A30] space-y-2.5">
        <button
          type="button"
          onClick={() => handleNav('settings')}
          className="w-full rounded-lg border border-[#262A30] bg-[#14161A] p-3 text-left hover:border-[#343A43] transition-colors"
        >
          <div className="flex items-center justify-between mb-1">
            <span className="flex items-center gap-1.5 text-xs font-medium text-[#F5F5F5]">
              <Database className="h-3.5 w-3.5 text-[#C5A46D]" />
              {storageMode === 'supabase' ? 'Supabase conectado' : 'Banco local ativo'}
            </span>
            <span
              className={`h-2 w-2 rounded-full ${
                storageMode === 'supabase' ? 'bg-[#4BA36E]' : 'bg-[#C5A46D]'
              }`}
            />
          </div>
          <p className="text-[11px] text-[#9299A3]">
            {configuredApisCount}/5 integrações configuradas
          </p>
        </button>

        {user && (
          <div className="flex items-center justify-between px-2 py-1">
            <div className="min-w-0">
              <p className="text-xs font-medium text-[#F5F5F5] truncate">{user.email}</p>
              <p className="text-[11px] text-[#68707C]">Sessão Supabase</p>
            </div>
            <button
              type="button"
              onClick={signOut}
              className="p-1.5 rounded-md text-[#9299A3] hover:text-[#F5F5F5] hover:bg-[#14161A] transition-colors"
              title="Sair"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        )}
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden lg:block shrink-0">{content}</aside>
      {mobileOpen && (
        <div className="fixed inset-0 z-40 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/70"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div className="relative z-10 h-full">{content}</div>
        </div>
      )}
    </>
  );
};
