import { Link, useLocation } from 'wouter';
import {
  LayoutDashboard,
  Disc3,
  BarChart3,
  DollarSign,
  Megaphone,
  Sparkles,
  Users,
  FolderOpen,
  Link2,
  Settings,
  Music,
} from 'lucide-react';
import { cn } from '@/lib/utils';

const navItems = [
  { label: 'Dashboard', icon: LayoutDashboard, href: '/dashboard' },
  { label: 'Releases', icon: Disc3, href: '/releases' },
  { label: 'Analytics', icon: BarChart3, href: '/analytics' },
  { label: 'Royalties', icon: DollarSign, href: '/royalties' },
  { label: 'Campaign Hub', icon: Megaphone, href: '/campaigns' },
  { label: 'AI Studio', icon: Sparkles, href: '/ai-studio' },
  { label: 'Team', icon: Users, href: '/team' },
  { label: 'Files', icon: FolderOpen, href: '/files' },
  { label: 'Link in Bio', icon: Link2, href: '/link-in-bio' },
  { label: 'Settings', icon: Settings, href: '/settings' },
];

export default function Sidebar() {
  const [location] = useLocation();

  return (
    <aside className="fixed left-0 top-0 h-full w-60 bg-[#0D0D18] border-r border-white/5 flex flex-col z-40">
      {/* Logo */}
      <div className="flex items-center gap-3 px-6 py-5 border-b border-white/5">
        <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-purple-600 to-indigo-600 flex items-center justify-center shadow-lg shadow-purple-900/40">
          <Music className="w-5 h-5 text-white" />
        </div>
        <span className="text-lg font-bold bg-gradient-to-r from-purple-400 to-indigo-400 bg-clip-text text-transparent tracking-tight">
          Songbwoy
        </span>
      </div>

      {/* Nav */}
      <nav className="flex-1 px-3 py-4 space-y-0.5 overflow-y-auto">
        {navItems.map((item) => {
          const isActive =
            location === item.href ||
            (item.href !== '/dashboard' && location.startsWith(item.href));
          const Icon = item.icon;
          return (
            <Link key={item.href} href={item.href}>
              <div
                className={cn(
                  'flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-all duration-150 cursor-pointer relative',
                  isActive
                    ? 'bg-purple-600/20 text-purple-400'
                    : 'text-gray-400 hover:bg-white/5 hover:text-white'
                )}
              >
                {isActive && (
                  <div className="absolute left-0 top-1/2 -translate-y-1/2 w-0.5 h-5 bg-purple-500 rounded-r-full" />
                )}
                <Icon className="w-4.5 h-4.5 shrink-0" size={18} />
                <span>{item.label}</span>
              </div>
            </Link>
          );
        })}
      </nav>

      {/* Bottom */}
      <div className="px-4 py-4 border-t border-white/5">
        <div className="text-xs text-gray-600 text-center">
          Songbwoy v1.0 · Dark Cosmos
        </div>
      </div>
    </aside>
  );
}
