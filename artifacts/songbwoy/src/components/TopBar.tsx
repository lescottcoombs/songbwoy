import { Bell, Search } from 'lucide-react';
import { useListSongbwoyNotifications } from '@workspace/api-client-react';

export default function TopBar() {
  const { data: notificationsData } = useListSongbwoyNotifications();
  const notifications: any[] = Array.isArray(notificationsData) ? notificationsData : [];
  const unreadCount = notifications.filter((n: any) => !n.isRead).length;

  return (
    <header className="fixed top-0 left-60 right-0 h-14 bg-[#0A0A0F]/90 backdrop-blur border-b border-white/5 flex items-center px-6 gap-4 z-30">
      {/* Search */}
      <div className="flex-1 max-w-md relative">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-500" />
        <input
          type="search"
          placeholder="Search releases, analytics..."
          className="w-full bg-white/5 border border-white/10 rounded-lg pl-9 pr-4 py-1.5 text-sm text-white placeholder-gray-500 focus:outline-none focus:border-purple-500/50 focus:bg-white/8 transition-colors"
        />
      </div>

      <div className="flex items-center gap-3 ml-auto">
        {/* Notifications */}
        <button className="relative p-2 rounded-lg hover:bg-white/5 transition-colors">
          <Bell className="w-5 h-5 text-gray-400" />
          {unreadCount > 0 && (
            <span className="absolute top-1 right-1 w-4 h-4 bg-purple-600 rounded-full text-[10px] font-bold text-white flex items-center justify-center">
              {unreadCount > 9 ? '9+' : unreadCount}
            </span>
          )}
        </button>

        {/* Avatar */}
        <div className="w-8 h-8 rounded-full bg-gradient-to-br from-purple-600 to-indigo-600 flex items-center justify-center text-sm font-bold text-white cursor-pointer">
          SB
        </div>
      </div>
    </header>
  );
}
