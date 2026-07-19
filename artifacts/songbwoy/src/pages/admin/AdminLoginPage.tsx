import { Shield, Disc, DollarSign, Headphones, Megaphone, BarChart2 } from 'lucide-react';
import { useLocation } from 'wouter';

const ROLES = [
  {
    id: 'super',
    label: 'Super Administrator',
    desc: 'Full platform access — users, releases, finance, settings.',
    icon: Shield,
    color: 'text-amber-400',
  },
  {
    id: 'release',
    label: 'Release Administrator',
    desc: 'Review, approve, and reject music releases.',
    icon: Disc,
    color: 'text-purple-400',
  },
  {
    id: 'finance',
    label: 'Finance Administrator',
    desc: 'Royalties, payouts, and financial reporting.',
    icon: DollarSign,
    color: 'text-green-400',
  },
  {
    id: 'support',
    label: 'Support Administrator',
    desc: 'Customer support tickets and account assistance.',
    icon: Headphones,
    color: 'text-blue-400',
  },
  {
    id: 'content',
    label: 'Content Administrator',
    desc: 'Banners, announcements, FAQs, and promotions.',
    icon: Megaphone,
    color: 'text-pink-400',
  },
  {
    id: 'analyst',
    label: 'Read-Only Analyst',
    desc: 'View dashboards, reports, and platform analytics.',
    icon: BarChart2,
    color: 'text-sky-400',
  },
] as const;

export default function AdminLoginPage() {
  const [, navigate] = useLocation();

  function selectRole(roleId: string) {
    localStorage.setItem('songbwoy_admin_role', roleId);
    navigate('/admin');
  }

  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-[#0A0A0F] px-4">
      {/* Logo */}
      <div className="flex items-center gap-3 mb-2">
        <div className="w-10 h-10 bg-amber-500 rounded-xl flex items-center justify-center">
          <Shield className="w-5 h-5 text-white" />
        </div>
        <span className="text-xl font-bold text-white tracking-tight">
          Songbwoy <span className="text-amber-400">Admin</span>
        </span>
      </div>

      <p className="text-white/40 text-sm mb-10">
        Demo mode — select a role to enter the admin panel
      </p>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 w-full max-w-3xl">
        {ROLES.map((role) => {
          const Icon = role.icon;
          return (
            <button
              key={role.id}
              onClick={() => selectRole(role.id)}
              className="group text-left p-5 rounded-xl border border-white/10 bg-white/[0.03] hover:bg-white/[0.07] hover:border-amber-500/40 transition-all duration-200"
            >
              <div className={`w-9 h-9 rounded-lg bg-white/5 flex items-center justify-center mb-3 ${role.color}`}>
                <Icon className="w-5 h-5" />
              </div>
              <div className="font-semibold text-white text-sm mb-1">{role.label}</div>
              <div className="text-white/40 text-xs leading-relaxed">{role.desc}</div>
            </button>
          );
        })}
      </div>

      <button
        onClick={() => navigate('/dashboard')}
        className="mt-10 text-white/30 hover:text-white/60 text-sm transition-colors"
      >
        ← Back to artist dashboard
      </button>
    </div>
  );
}
