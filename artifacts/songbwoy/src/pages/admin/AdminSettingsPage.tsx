import { useState, useEffect } from 'react';
import { Settings, Save, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { toast } from 'sonner';
import { useAdminSettings, useAdminUpdateSettings, type AdminSetting } from '@/lib/adminFetch';

const CATEGORY_TABS = [
  { id: 'general', label: 'General' },
  { id: 'release', label: 'Release' },
  { id: 'financial', label: 'Financial' },
  { id: 'integration', label: 'Integrations' },
] as const;

function SettingsForm({ settings, onSave, isSaving }: {
  settings: AdminSetting[];
  onSave: (updates: Record<string, string>) => void;
  isSaving: boolean;
}) {
  const [values, setValues] = useState<Record<string, string>>({});

  useEffect(() => {
    const initial: Record<string, string> = {};
    for (const s of settings) {
      initial[s.key] = s.value ?? '';
    }
    setValues(initial);
  }, [settings]);

  return (
    <div className="space-y-4">
      {settings.map((s) => (
        <div key={s.key}>
          <label className="text-sm text-white/60 mb-1.5 block">{s.label}</label>
          <input
            type={s.inputType === 'number' ? 'number' : 'text'}
            value={values[s.key] ?? ''}
            onChange={(e) => setValues((v) => ({ ...v, [s.key]: e.target.value }))}
            placeholder={`Enter ${s.label.toLowerCase()}`}
            className="w-full px-3 py-2 bg-white/[0.04] border border-white/[0.08] rounded-lg text-white/80 text-sm placeholder:text-white/20 focus:outline-none focus:border-amber-500/40"
          />
          <div className="text-[11px] text-white/20 mt-1 font-mono">{s.key}</div>
        </div>
      ))}

      <div className="pt-2">
        <Button
          className="bg-amber-600 hover:bg-amber-500 text-white text-sm"
          onClick={() => onSave(values)}
          disabled={isSaving}
        >
          {isSaving ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Save className="w-4 h-4 mr-2" />}
          Save Changes
        </Button>
      </div>
    </div>
  );
}

export default function AdminSettingsPage() {
  const [activeTab, setActiveTab] = useState<string>('general');
  const { data: grouped, isLoading } = useAdminSettings();
  const updateMutation = useAdminUpdateSettings();

  async function handleSave(updates: Record<string, string>) {
    try {
      await updateMutation.mutateAsync(updates);
      toast.success('Settings saved');
    } catch {
      toast.error('Failed to save settings');
    }
  }

  const currentSettings = grouped?.[activeTab] ?? [];

  return (
    <div className="p-8 max-w-2xl">
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-white">Platform Settings</h1>
        <p className="text-white/40 text-sm mt-1">Configure platform defaults and integration credentials</p>
      </div>

      {/* Category tabs */}
      <div className="flex items-center gap-1 bg-white/[0.03] border border-white/[0.06] rounded-lg p-1 w-fit mb-8">
        {CATEGORY_TABS.map((tab) => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={`px-4 py-1.5 rounded-md text-xs font-medium transition-all ${
              activeTab === tab.id ? 'bg-amber-500/20 text-amber-400' : 'text-white/40 hover:text-white/70'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {isLoading && (
        <div className="space-y-4">
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i}>
              <Skeleton className="h-4 w-32 bg-white/5 rounded mb-2" />
              <Skeleton className="h-10 w-full bg-white/5 rounded-lg" />
            </div>
          ))}
        </div>
      )}

      {!isLoading && currentSettings.length === 0 && (
        <div className="flex flex-col items-center justify-center py-20 text-white/20">
          <Settings className="w-10 h-10 mb-3 opacity-40" />
          <div className="text-sm">No settings in this category</div>
        </div>
      )}

      {!isLoading && currentSettings.length > 0 && (
        <SettingsForm
          settings={currentSettings}
          onSave={handleSave}
          isSaving={updateMutation.isPending}
        />
      )}

      {activeTab === 'integration' && (
        <div className="mt-8 p-4 rounded-xl bg-amber-500/[0.06] border border-amber-500/15">
          <div className="text-xs text-amber-400/80 font-medium mb-1">Security Note</div>
          <div className="text-xs text-white/40 leading-relaxed">
            Integration credentials are stored in the database and are only accessible to Super Administrators.
            In production, these values should be encrypted at rest. API keys shown here are for configuration
            purposes only — they are never exposed to end users.
          </div>
        </div>
      )}
    </div>
  );
}
