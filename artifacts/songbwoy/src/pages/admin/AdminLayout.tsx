import { useLocation } from 'wouter';
import { useEffect, type ReactNode } from 'react';
import {
  LayoutDashboard, Users, Mic2, Disc, DollarSign, Headphones,
  Megaphone, Settings, Shield, LogOut, ChevronRight, Package,
  Library, Bell, ScrollText,
} from 'lucide-react';
import { cn } from '@/lib/utils';

const ROLE_LABELS: Record<string, string> = {
  super: 'Super Admin',
  release: 'Release Admin',
  finance: 'Finance Admin',
  support: 'Support Admin',
  content: 'Content Admin',
  analyst: 'Analyst',
};

// Which nav item IDs each role can see
const ROLE_NAV: Record<string, string[]> = {
  super: ['dashboard', 'releases', 'fuga', 'catalogue', 'users', 'artists', 'support', 'finance', 'notifications', 'content', 'audit', 'settings'],
  release: ['dashboard', 'releases', 'fuga', 'catalogue'],
  finance: ['dashboard', 'finance'],
  support: ['dashboard', 'users', 'artists', 'support'],
  content: ['dashboard', 'content', 'notifications'],
  analyst: ['dashboard', 'users', 'artists', 'releases', 'catalogue', 'finance', 'audit'],
};

const NAV_ITEMS = [
  { id: 'dashboard',     label: 'Dashboard',          icon: LayoutDashboard, href: '/admin' },
  { id: 'releases',      label: 'Releases',            icon: Disc,            href: '/admin/releases' },
  { id: 'fuga',          label: 'FUGA Delivery',       icon: Package,         href: '/admin/fuga' },
  { id: 'catalogue',     label: 'Catalogue',           icon: Library,         href: '/admin/catalogue' },
  { id: 'users',         label: 'Users',               icon: Users,           href: '/admin/users' },
  { id: 'artists',       label: 'Artists',             icon: Mic2,            href: '/admin/artists' },
  { id: 'support',       label: 'Support',             icon: Headphones,      href: '/admin/support' },
  { id: 'finance',       label: 'Finance',             icon: DollarSign,      href: '/admin/finance' },
  { id: 'notifications', label: 'Notifications',       icon: Bell,            href: '/admin/notifications' },
  { id: 'content',       label: 'Content',             icon: Megaphone,       href: '/admin/content' },
  { id: 'audit',         label: 'Audit Log',           icon: ScrollText,      href: '/admin/audit' },
  { id: 'settings',      label: 'Settings',            icon: Settings,        href: '/admin/settings' },
];

// Items that are still stubs (not yet built)
const STUB_IDS = new Set(['finance', 'content']);

interface Props { children: ReactNode }

export default function AdminLayout({ children }: Props) {
  const [location, navigate] = useLocation();

  const role = localStorage.getItem('songbwoy_admin_role') ?? '';
  const roleLabel = ROLE_LABELS[role] ?? 'Admin';
  const allowedNav = ROLE_NAV[role] ?? ['dashboard'];

  useEffect(() => {
    if (!role && location !== '/admin/login') {
      navigate('/admin/login');
    }
  }, [role, location, navigate]);

  const visibleNav = NAV_ITEMS.filter((item) => allowedNav.includes(item.id));

  function signOut() {
    localStorage.removeItem('songbwoy_admin_role');
    navigate('/admin/login');
  }

  return (
    <div className="flex h-screen bg-[#0A0A0F] overflow-hidden">
      {/* Sidebar */}
      <aside className="w-[220px] flex-shrink-0 flex flex-col bg-[#0D0D1A] border-r border-white/[0.06]">
        {/* Logo */}
        <div className="px-4 pt-5 pb-4 border-b border-amber-500/20">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 bg-amber-500 rounded-lg flex items-center justify-center flex-shrink-0">
              <Shield className="w-4 h-4 text-white" />
            </div>
            <div>
              <div className="text-white font-bold text-sm leading-none">Songbwoy</div>
              <div className="text-amber-400 text-[10px] font-semibold tracking-widest uppercase leading-none mt-0.5">Admin</div>
            </div>
          </div>
        </div>

        {/* Nav */}
        <nav className="flex-1 overflow-y-auto py-3 px-2">
          {visibleNav.map((item) => {
            const Icon = item.icon;
            const active = item.href === '/admin'
              ? location === '/admin'
              : location.startsWith(item.href);
            const isStub = STUB_IDS.has(item.id);

            return (
              <button
                key={item.id}
                onClick={() => !isStub && navigate(item.href)}
                className={cn(
                  'w-full flex items-center gap-3 px-3 py-2 rounded-lg text-sm transition-all mb-0.5',
                  active
                    ? 'bg-amber-500/15 text-amber-400 font-medium'
                    : 'text-white/50 hover:text-white/80 hover:bg-white/[0.04]',
                  isStub && 'opacity-40 cursor-not-allowed'
                )}
                title={isStub ? 'Coming soon' : undefined}
              >
                <Icon className="w-4 h-4 flex-shrink-0" />
                <span>{item.label}</span>
                {isStub && (
                  <span className="ml-auto text-[9px] text-white/30 font-medium uppercase tracking-wider">Soon</span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Footer */}
        <div className="border-t border-white/[0.06] p-3 space-y-1">
          <button
            onClick={() => navigate('/dashboard')}
            className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-xs text-white/30 hover:text-white/60 hover:bg-white/[0.04] transition-all"
          >
            <ChevronRight className="w-3 h-3 rotate-180" />
            Artist Dashboard
          </button>
          <div className="flex items-center gap-2 px-3 py-2">
            <div className="flex-1 min-w-0">
              <div className="text-[10px] text-white/30 leading-none mb-0.5">Logged in as</div>
              <div className="text-xs text-amber-400 font-medium truncate">{roleLabel}</div>
            </div>
            <button
              onClick={signOut}
              className="text-white/20 hover:text-red-400 transition-colors p-1 rounded"
              title="Sign out"
            >
              <LogOut className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </aside>

      {/* Main content */}
      <div className="flex-1 flex flex-col overflow-hidden">
        <div className="h-0.5 bg-gradient-to-r from-amber-500 via-amber-400 to-amber-600 flex-shrink-0" />
        <main className="flex-1 overflow-y-auto">{children}</main>
      </div>
    </div>
  );
}
