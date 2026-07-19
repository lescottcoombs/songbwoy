import { useState } from 'react';
import { Bell, ChevronDown, ChevronUp, Save, Loader2, Eye } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { toast } from 'sonner';
import {
  useAdminNotificationTemplates,
  useAdminUpdateNotificationTemplate,
  type AdminNotificationTemplate,
} from '@/lib/adminFetch';

function TemplateCard({ template }: { template: AdminNotificationTemplate }) {
  const [expanded, setExpanded] = useState(false);
  const [subject, setSubject] = useState(template.subject ?? '');
  const [body, setBody] = useState(template.body);
  const [isActive, setIsActive] = useState(template.isActive);
  const [preview, setPreview] = useState(false);

  const update = useAdminUpdateNotificationTemplate(template.id);

  async function save() {
    try {
      await update.mutateAsync({ subject, body, isActive });
      toast.success(`Template "${template.name}" saved`);
      setExpanded(false);
    } catch {
      toast.error('Failed to save template');
    }
  }

  const isDirty = subject !== (template.subject ?? '') || body !== template.body || isActive !== template.isActive;

  return (
    <div className={`rounded-xl border transition-all ${
      expanded ? 'border-amber-500/20 bg-white/[0.03]' : 'border-white/[0.06] bg-white/[0.02]'
    }`}>
      {/* Header row */}
      <button
        className="w-full flex items-center gap-3 px-5 py-4 text-left"
        onClick={() => setExpanded(!expanded)}
      >
        <div className="w-8 h-8 rounded-lg bg-amber-500/10 flex items-center justify-center flex-shrink-0">
          <Bell className="w-4 h-4 text-amber-400" />
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2">
            <span className="text-sm font-medium text-white/80">{template.name}</span>
            <span className={`text-[10px] font-medium px-1.5 py-0.5 rounded-full ${
              isActive ? 'bg-emerald-500/15 text-emerald-400' : 'bg-white/5 text-white/20'
            }`}>
              {isActive ? 'Active' : 'Inactive'}
            </span>
          </div>
          <div className="text-xs text-white/30 mt-0.5 font-mono">{template.code}</div>
        </div>
        <div className="flex items-center gap-3">
          <span className="text-xs text-white/20 hidden sm:block">{template.channel}</span>
          {isDirty && <span className="text-[10px] text-amber-400/70 font-medium">Unsaved</span>}
          {expanded ? <ChevronUp className="w-4 h-4 text-white/30" /> : <ChevronDown className="w-4 h-4 text-white/30" />}
        </div>
      </button>

      {/* Expanded editor */}
      {expanded && (
        <div className="px-5 pb-5 space-y-4 border-t border-white/[0.06] pt-4">
          {/* Toggle active */}
          <div className="flex items-center justify-between">
            <label className="text-sm text-white/60">Template Active</label>
            <button
              onClick={() => setIsActive(!isActive)}
              className={`relative w-10 h-5.5 rounded-full transition-colors ${isActive ? 'bg-emerald-500' : 'bg-white/10'}`}
            >
              <span className={`absolute top-0.5 w-4 h-4 rounded-full bg-white transition-transform ${isActive ? 'translate-x-5' : 'translate-x-0.5'}`} />
            </button>
          </div>

          {/* Subject line */}
          <div>
            <label className="text-xs text-white/40 mb-1.5 block">Email Subject</label>
            <input
              type="text"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="Email subject line…"
              className="w-full px-3 py-2 bg-white/[0.04] border border-white/[0.08] rounded-lg text-white/80 text-sm placeholder:text-white/20 focus:outline-none focus:border-amber-500/40"
            />
          </div>

          {/* Body */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-xs text-white/40">Body</label>
              <button
                onClick={() => setPreview(!preview)}
                className="flex items-center gap-1 text-[11px] text-white/30 hover:text-white/60 transition-colors"
              >
                <Eye className="w-3 h-3" />
                {preview ? 'Edit' : 'Preview'}
              </button>
            </div>
            {preview ? (
              <div className="w-full px-3 py-3 bg-white/[0.02] border border-white/[0.06] rounded-lg text-white/60 text-sm whitespace-pre-wrap min-h-[100px] leading-relaxed">
                {body}
              </div>
            ) : (
              <textarea
                value={body}
                onChange={(e) => setBody(e.target.value)}
                rows={6}
                className="w-full px-3 py-2 bg-white/[0.04] border border-white/[0.08] rounded-lg text-white/80 text-sm placeholder:text-white/20 focus:outline-none focus:border-amber-500/40 resize-none font-mono"
              />
            )}
            <div className="text-[10px] text-white/20 mt-1">
              Variables: {'{{artist_name}}'}, {'{{release_title}}'}, {'{{amount}}'}, {'{{period}}'}, {'{{reason}}'}, {'{{deadline}}'}
            </div>
          </div>

          <div className="flex gap-2">
            <Button
              className="bg-amber-600 hover:bg-amber-500 text-white text-sm"
              onClick={save}
              disabled={update.isPending || !isDirty}
            >
              {update.isPending ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Save className="w-4 h-4 mr-2" />}
              Save Template
            </Button>
            <Button
              variant="ghost"
              size="sm"
              className="text-white/30 hover:text-white/60 text-sm"
              onClick={() => {
                setSubject(template.subject ?? '');
                setBody(template.body);
                setIsActive(template.isActive);
              }}
            >
              Reset
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

export default function AdminNotificationsPage() {
  const { data: templates, isLoading } = useAdminNotificationTemplates();

  return (
    <div className="p-8">
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-white">Notification Templates</h1>
        <p className="text-white/40 text-sm mt-1">
          Edit email and in-app notification content for all system events
        </p>
      </div>

      <div className="space-y-2 max-w-3xl">
        {isLoading && Array.from({ length: 8 }).map((_, i) => (
          <div key={i} className="rounded-xl border border-white/[0.06] px-5 py-4">
            <Skeleton className="h-5 w-48 bg-white/5 rounded mb-1.5" />
            <Skeleton className="h-3 w-32 bg-white/5 rounded" />
          </div>
        ))}

        {!isLoading && templates?.length === 0 && (
          <div className="text-center py-20 text-white/20">
            <Bell className="w-10 h-10 mx-auto mb-3 opacity-40" />
            <div className="text-sm">No templates found</div>
          </div>
        )}

        {!isLoading && templates?.map((t) => (
          <TemplateCard key={t.id} template={t} />
        ))}
      </div>

      {!isLoading && templates && templates.length > 0 && (
        <div className="mt-6 text-xs text-white/20">
          {templates.length} notification templates — click any template to edit
        </div>
      )}
    </div>
  );
}
