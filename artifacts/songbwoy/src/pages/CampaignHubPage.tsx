import { useState } from "react";
import { useParams, useLocation } from "wouter";
import { motion, AnimatePresence } from "framer-motion";
import {
  Megaphone, Plus, ChevronRight, Calendar, Trash2,
  Loader2, Check, Circle, Clock, SkipForward,
  Pencil, StickyNote, X, ArrowLeft,
} from "lucide-react";
import { toast } from "sonner";
import { useQueryClient } from "@tanstack/react-query";
import {
  useListSongbwoyCampaigns,
  useCreateSongbwoyCampaign,
  useGetSongbwoyCampaign,
  useUpdateSongbwoyCampaign,
  useDeleteSongbwoyCampaign,
  useUpdateSongbwoyCampaignTask,
  useAddSongbwoyCampaignTask,
  useListSongbwoyReleases,
  getListSongbwoyCampaignsQueryKey,
  getGetSongbwoyCampaignQueryKey,
} from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger,
} from "@/components/ui/dialog";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel,
  AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { cn } from "@/lib/utils";

// ─── Types ────────────────────────────────────────────────────────────────────

type TaskStatus = "todo" | "in_progress" | "done" | "skipped";

interface Task {
  id: number;
  campaignId: number;
  category: string;
  label: string;
  description?: string | null;
  status: TaskStatus;
  dueDate?: string | null;
  notes?: string | null;
  sortOrder: number;
}

interface Campaign {
  id: number;
  title: string;
  releaseId?: number | null;
  releaseDate?: string | null;
  status: "active" | "completed" | "archived";
  totalTasks: number;
  doneTasks: number;
  createdAt: string;
}

// ─── Constants ────────────────────────────────────────────────────────────────

const CATEGORY_META: Record<string, { label: string; emoji: string; color: string }> = {
  artwork:      { label: "Artwork",         emoji: "🎨", color: "text-pink-400"   },
  pre_save:     { label: "Pre-Save",        emoji: "🔗", color: "text-cyan-400"   },
  press:        { label: "Press",           emoji: "📰", color: "text-amber-400"  },
  social:       { label: "Social Media",    emoji: "📱", color: "text-blue-400"   },
  dj_servicing: { label: "DJ Servicing",   emoji: "🎧", color: "text-green-400"  },
  radio:        { label: "Radio",           emoji: "📻", color: "text-orange-400" },
  playlist:     { label: "Playlist Pitch", emoji: "🎵", color: "text-purple-400" },
  music_video:  { label: "Music Video",    emoji: "🎬", color: "text-red-400"    },
  release_day:  { label: "Release Day",    emoji: "🚀", color: "text-indigo-400" },
  custom:       { label: "Custom",          emoji: "✏️", color: "text-gray-400"   },
};

const STATUS_ORDER: TaskStatus[] = ["todo", "in_progress", "done", "skipped"];

function nextStatus(s: TaskStatus): TaskStatus {
  const idx = STATUS_ORDER.indexOf(s);
  return STATUS_ORDER[(idx + 1) % STATUS_ORDER.length];
}

// ─── Small helpers ────────────────────────────────────────────────────────────

function StatusIcon({ status, className }: { status: TaskStatus; className?: string }) {
  if (status === "done")       return <Check      className={cn("w-4 h-4 text-green-400", className)} />;
  if (status === "in_progress") return <Clock     className={cn("w-4 h-4 text-amber-400", className)} />;
  if (status === "skipped")    return <SkipForward className={cn("w-4 h-4 text-gray-500", className)} />;
  return <Circle className={cn("w-4 h-4 text-gray-600", className)} />;
}

function ProgressRing({ pct, size = 56 }: { pct: number; size?: number }) {
  const r = (size - 8) / 2;
  const circ = 2 * Math.PI * r;
  return (
    <svg width={size} height={size} className="-rotate-90">
      <circle cx={size / 2} cy={size / 2} r={r} fill="none"
        stroke="rgba(255,255,255,0.08)" strokeWidth={6} />
      <motion.circle cx={size / 2} cy={size / 2} r={r} fill="none"
        stroke={pct === 100 ? "#22C55E" : "#9333EA"} strokeWidth={6}
        strokeLinecap="round"
        strokeDasharray={`${circ} ${circ}`}
        initial={{ strokeDashoffset: circ }}
        animate={{ strokeDashoffset: circ * (1 - pct / 100) }}
        transition={{ duration: 0.8, ease: "easeOut" }} />
    </svg>
  );
}

// ─── Task row ─────────────────────────────────────────────────────────────────

function TaskRow({ task, onToggle, onNote }: {
  task: Task;
  onToggle: (t: Task) => void;
  onNote: (t: Task) => void;
}) {
  const isDone    = task.status === "done";
  const isSkipped = task.status === "skipped";

  return (
    <motion.div
      layout
      initial={{ opacity: 0, x: -8 }}
      animate={{ opacity: 1, x: 0 }}
      className={cn(
        "flex items-start gap-3 px-3 py-2.5 rounded-lg group transition-colors",
        isDone    ? "bg-green-500/5"  : "hover:bg-white/4",
        isSkipped ? "opacity-40"      : "",
      )}
    >
      {/* Toggle button */}
      <button
        onClick={() => onToggle(task)}
        className={cn(
          "mt-0.5 flex-shrink-0 w-5 h-5 rounded-full border-2 flex items-center justify-center transition-all",
          isDone    ? "border-green-500 bg-green-500/20"  :
          task.status === "in_progress" ? "border-amber-400 bg-amber-400/10" :
          isSkipped ? "border-gray-600 bg-gray-600/10"   :
          "border-gray-600 hover:border-purple-400 bg-transparent"
        )}
      >
        <StatusIcon status={task.status} className="w-3 h-3" />
      </button>

      <div className="flex-1 min-w-0">
        <p className={cn("text-sm leading-snug",
          isDone    ? "line-through text-gray-500" :
          isSkipped ? "text-gray-600"               : "text-white"
        )}>
          {task.label}
        </p>
        {task.description && !isDone && (
          <p className="text-xs text-gray-600 mt-0.5">{task.description}</p>
        )}
        {task.notes && (
          <p className="text-xs text-purple-400/80 mt-0.5 italic">"{task.notes}"</p>
        )}
        {task.dueDate && (
          <p className="text-xs text-gray-500 mt-0.5 flex items-center gap-1">
            <Calendar className="w-3 h-3" /> {task.dueDate}
          </p>
        )}
      </div>

      {/* Notes button */}
      <button
        onClick={() => onNote(task)}
        className="opacity-0 group-hover:opacity-100 p-1 rounded text-gray-600 hover:text-purple-400 transition-all"
      >
        <StickyNote className="w-3.5 h-3.5" />
      </button>
    </motion.div>
  );
}

// ─── Category section ─────────────────────────────────────────────────────────

function CategorySection({ category, tasks, onToggle, onNote }: {
  category: string;
  tasks: Task[];
  onToggle: (t: Task) => void;
  onNote: (t: Task) => void;
}) {
  const [open, setOpen] = useState(true);
  const meta = CATEGORY_META[category] ?? { label: category, emoji: "📌", color: "text-gray-400" };
  const done = tasks.filter((t) => t.status === "done").length;
  const allDone = done === tasks.length;

  return (
    <div className="rounded-xl border border-white/8 overflow-hidden">
      <button
        onClick={() => setOpen((o) => !o)}
        className="w-full flex items-center justify-between px-4 py-3 bg-white/3 hover:bg-white/5 transition-colors"
      >
        <div className="flex items-center gap-2">
          <span className="text-base">{meta.emoji}</span>
          <span className={cn("font-semibold text-sm", meta.color)}>{meta.label}</span>
          <Badge className={cn(
            "text-xs border ml-1",
            allDone
              ? "bg-green-500/20 text-green-400 border-green-500/30"
              : "bg-white/5 text-gray-400 border-white/10"
          )}>
            {done}/{tasks.length}
          </Badge>
        </div>
        <ChevronRight className={cn(
          "w-4 h-4 text-gray-500 transition-transform",
          open && "rotate-90"
        )} />
      </button>

      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            key="body"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="overflow-hidden"
          >
            <div className="px-2 py-2 space-y-0.5">
              {tasks.map((t) => (
                <TaskRow key={t.id} task={t} onToggle={onToggle} onNote={onNote} />
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

// ─── Campaign list card ───────────────────────────────────────────────────────

function CampaignCard({ campaign, onClick, onDelete }: {
  campaign: Campaign;
  onClick: () => void;
  onDelete: () => void;
}) {
  const pct = campaign.totalTasks > 0
    ? Math.round((campaign.doneTasks / campaign.totalTasks) * 100)
    : 0;

  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      className="group bg-[#12121E] border border-white/10 hover:border-purple-500/40 rounded-xl p-5 cursor-pointer transition-colors"
      onClick={onClick}
    >
      <div className="flex items-start justify-between">
        <div className="flex items-center gap-4">
          <div className="relative flex items-center justify-center">
            <ProgressRing pct={pct} size={52} />
            <span className="absolute text-xs font-bold text-white">{pct}%</span>
          </div>
          <div>
            <p className="text-white font-semibold">{campaign.title}</p>
            <p className="text-gray-500 text-xs mt-0.5">
              {campaign.doneTasks}/{campaign.totalTasks} tasks complete
              {campaign.releaseDate && (
                <> · Drop {new Date(campaign.releaseDate).toLocaleDateString("en-US", { month: "short", day: "numeric" })}</>
              )}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Badge className={cn(
            "text-xs border",
            campaign.status === "completed"
              ? "bg-green-500/20 text-green-400 border-green-500/30"
              : campaign.status === "archived"
                ? "bg-gray-500/20 text-gray-400 border-gray-500/30"
                : "bg-purple-500/20 text-purple-400 border-purple-500/30"
          )}>
            {campaign.status}
          </Badge>
          <button
            onClick={(e) => { e.stopPropagation(); onDelete(); }}
            className="p-1.5 rounded-lg opacity-0 group-hover:opacity-100 text-gray-600 hover:text-red-400 transition-all"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
          <ChevronRight className="w-4 h-4 text-gray-600 group-hover:text-purple-400 transition-colors" />
        </div>
      </div>

      {/* Mini progress bar */}
      <div className="mt-4 h-1.5 bg-white/5 rounded-full overflow-hidden">
        <motion.div
          className={cn("h-full rounded-full", pct === 100 ? "bg-green-500" : "bg-purple-600")}
          initial={{ width: 0 }}
          animate={{ width: `${pct}%` }}
          transition={{ duration: 0.8, ease: "easeOut" }}
        />
      </div>
    </motion.div>
  );
}

// ─── Note / task edit modal ───────────────────────────────────────────────────

function NoteModal({ task, onClose, onSave }: {
  task: Task | null;
  onClose: () => void;
  onSave: (taskId: number, notes: string, dueDate: string) => Promise<void>;
}) {
  const [notes, setNotes] = useState(task?.notes ?? "");
  const [dueDate, setDueDate] = useState(task?.dueDate ?? "");
  const [saving, setSaving] = useState(false);

  if (!task) return null;

  const handleSave = async () => {
    setSaving(true);
    await onSave(task.id, notes, dueDate);
    setSaving(false);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 0.95 }}
        className="bg-[#12121E] border border-white/10 rounded-2xl p-6 w-full max-w-md space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <p className="text-white font-semibold text-sm">{task.label}</p>
          <button onClick={onClose} className="text-gray-500 hover:text-white transition-colors">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div>
          <label className="text-xs text-gray-400 mb-1 block">Due Date</label>
          <Input
            type="date"
            value={dueDate}
            onChange={(e) => setDueDate(e.target.value)}
            className="bg-white/5 border-white/10 text-white"
          />
        </div>
        <div>
          <label className="text-xs text-gray-400 mb-1 block">Notes</label>
          <Textarea
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Add context, links, or reminders…"
            className="bg-white/5 border-white/10 text-white resize-none h-24"
          />
        </div>
        <Button
          onClick={handleSave}
          disabled={saving}
          className="w-full bg-purple-600 hover:bg-purple-500 text-white"
        >
          {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : "Save"}
        </Button>
      </motion.div>
    </div>
  );
}

// ─── Main Page ────────────────────────────────────────────────────────────────

export default function CampaignHubPage() {
  const params = useParams<{ id?: string }>();
  const activeCampaignId = params?.id ? parseInt(params.id) : null;
  const [, navigate] = useLocation();

  const queryClient = useQueryClient();

  // List state
  const { data: campaigns, isLoading: listLoading } = useListSongbwoyCampaigns();
  const { data: releases } = useListSongbwoyReleases();

  // Detail state
  const { data: campaign, isLoading: detailLoading } =
    useGetSongbwoyCampaign(activeCampaignId!, {
      query: {
        queryKey: getGetSongbwoyCampaignQueryKey(activeCampaignId!),
        enabled: activeCampaignId !== null,
      },
    });

  // Mutations
  const createMutation = useCreateSongbwoyCampaign();
  const deleteMutation = useDeleteSongbwoyCampaign();
  const updateTaskMutation = useUpdateSongbwoyCampaignTask();
  const addTaskMutation = useAddSongbwoyCampaignTask();

  // Create dialog
  const [createOpen, setCreateOpen] = useState(false);
  const [form, setForm] = useState({ title: "", releaseId: "", releaseDate: "" });

  // Delete confirm
  const [deleteId, setDeleteId] = useState<number | null>(null);

  // Note modal
  const [noteTask, setNoteTask] = useState<Task | null>(null);

  // Custom task add
  const [addTaskOpen, setAddTaskOpen] = useState(false);
  const [customLabel, setCustomLabel] = useState("");

  // ── Helpers ──────────────────────────────────────────────────────────────

  const invalidateList = () =>
    queryClient.invalidateQueries({ queryKey: getListSongbwoyCampaignsQueryKey() });

  const invalidateDetail = (id: number) =>
    queryClient.invalidateQueries({ queryKey: getGetSongbwoyCampaignQueryKey(id) });

  const handleCreate = async () => {
    if (!form.title.trim()) { toast.error("Give the campaign a title"); return; }
    try {
      const result = await createMutation.mutateAsync({
        data: {
          title: form.title,
          releaseId: form.releaseId ? parseInt(form.releaseId) : null,
          releaseDate: form.releaseDate || null,
        },
      });
      invalidateList();
      setCreateOpen(false);
      setForm({ title: "", releaseId: "", releaseDate: "" });
      navigate(`/campaigns/${result.id}`);
    } catch {
      toast.error("Failed to create campaign");
    }
  };

  const handleDelete = async () => {
    if (!deleteId) return;
    try {
      await deleteMutation.mutateAsync({ id: deleteId });
      invalidateList();
      setDeleteId(null);
      if (activeCampaignId === deleteId) navigate("/campaigns");
      toast.success("Campaign deleted");
    } catch {
      toast.error("Failed to delete campaign");
    }
  };

  const handleToggleTask = async (task: Task) => {
    const next = nextStatus(task.status);
    try {
      await updateTaskMutation.mutateAsync({
        id: task.campaignId,
        taskId: task.id,
        data: { status: next },
      });
      if (activeCampaignId) invalidateDetail(activeCampaignId);
      invalidateList();
    } catch {
      toast.error("Failed to update task");
    }
  };

  const handleSaveNote = async (taskId: number, notes: string, dueDate: string) => {
    if (!activeCampaignId) return;
    await updateTaskMutation.mutateAsync({
      id: activeCampaignId,
      taskId,
      data: { notes: notes || null, dueDate: dueDate || null },
    });
    invalidateDetail(activeCampaignId);
    toast.success("Saved");
  };

  const handleAddCustomTask = async () => {
    if (!customLabel.trim() || !activeCampaignId) return;
    try {
      await addTaskMutation.mutateAsync({
        id: activeCampaignId,
        data: { label: customLabel, category: "custom" },
      });
      invalidateDetail(activeCampaignId);
      setCustomLabel("");
      setAddTaskOpen(false);
      toast.success("Task added");
    } catch {
      toast.error("Failed to add task");
    }
  };

  // ── Group tasks by category (maintaining category order) ──────────────────

  const CATEGORY_ORDER = [
    "artwork", "pre_save", "press", "social",
    "dj_servicing", "radio", "playlist", "music_video", "release_day", "custom",
  ];

  const tasksByCategory = (tasks: Task[]) => {
    const grouped: Record<string, Task[]> = {};
    for (const t of tasks) {
      if (!grouped[t.category]) grouped[t.category] = [];
      grouped[t.category].push(t);
    }
    return CATEGORY_ORDER
      .filter((cat) => grouped[cat]?.length)
      .map((cat) => ({ category: cat, tasks: grouped[cat] }));
  };

  // ── Detail view ───────────────────────────────────────────────────────────

  if (activeCampaignId !== null) {
    if (detailLoading) {
      return (
        <div className="p-6 space-y-4 max-w-3xl">
          <Skeleton className="h-8 w-48 bg-white/5" />
          {[1, 2, 3].map((i) => <Skeleton key={i} className="h-32 bg-white/5 rounded-xl" />)}
        </div>
      );
    }

    if (!campaign) return null;

    const tasks = (campaign.tasks ?? []) as Task[];
    const done = tasks.filter((t) => t.status === "done").length;
    const pct = tasks.length > 0 ? Math.round((done / tasks.length) * 100) : 0;
    const grouped = tasksByCategory(tasks);

    return (
      <div className="p-6 space-y-6 max-w-3xl">
        {/* Back + header */}
        <div>
          <button
            onClick={() => navigate("/campaigns")}
            className="flex items-center gap-1.5 text-gray-500 hover:text-white text-sm transition-colors mb-4"
          >
            <ArrowLeft className="w-4 h-4" /> All Campaigns
          </button>

          <div className="flex items-start justify-between gap-4">
            <div className="flex items-center gap-4">
              <div className="relative flex items-center justify-center">
                <ProgressRing pct={pct} size={64} />
                <span className="absolute text-sm font-bold text-white">{pct}%</span>
              </div>
              <div>
                <h1 className="text-2xl font-bold text-white">{campaign.title}</h1>
                <p className="text-gray-400 text-sm mt-0.5">
                  {done}/{tasks.length} tasks complete
                  {campaign.releaseDate && (
                    <> · Drop {new Date(campaign.releaseDate).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" })}</>
                  )}
                </p>
              </div>
            </div>

            <Button
              onClick={() => setAddTaskOpen(true)}
              size="sm"
              className="bg-purple-600 hover:bg-purple-500 text-white shrink-0"
            >
              <Plus className="w-3.5 h-3.5 mr-1" /> Add Task
            </Button>
          </div>

          {/* Overall progress bar */}
          <div className="mt-5 h-2 bg-white/5 rounded-full overflow-hidden">
            <motion.div
              className={cn("h-full rounded-full", pct === 100 ? "bg-green-500" : "bg-gradient-to-r from-purple-600 to-violet-500")}
              initial={{ width: 0 }}
              animate={{ width: `${pct}%` }}
              transition={{ duration: 0.9, ease: "easeOut" }}
            />
          </div>
        </div>

        {/* Completion banner */}
        <AnimatePresence>
          {pct === 100 && (
            <motion.div
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              className="bg-green-500/10 border border-green-500/30 rounded-xl px-5 py-4 text-green-400 font-semibold flex items-center gap-3"
            >
              <Check className="w-5 h-5" />
              🎉 Campaign complete — your release is ready to go!
            </motion.div>
          )}
        </AnimatePresence>

        {/* Task categories */}
        <div className="space-y-3">
          {grouped.map(({ category, tasks: catTasks }) => (
            <CategorySection
              key={category}
              category={category}
              tasks={catTasks}
              onToggle={handleToggleTask}
              onNote={setNoteTask}
            />
          ))}
        </div>

        {/* Add task modal */}
        <AnimatePresence>
          {addTaskOpen && (
            <div
              className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4"
              onClick={() => setAddTaskOpen(false)}
            >
              <motion.div
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.95 }}
                className="bg-[#12121E] border border-white/10 rounded-2xl p-6 w-full max-w-sm space-y-4"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="flex items-center justify-between">
                  <p className="text-white font-semibold">Add Custom Task</p>
                  <button onClick={() => setAddTaskOpen(false)} className="text-gray-500 hover:text-white">
                    <X className="w-4 h-4" />
                  </button>
                </div>
                <Input
                  value={customLabel}
                  onChange={(e) => setCustomLabel(e.target.value)}
                  placeholder="e.g. Contact venue for listening party"
                  className="bg-white/5 border-white/10 text-white"
                  onKeyDown={(e) => e.key === "Enter" && handleAddCustomTask()}
                  autoFocus
                />
                <Button
                  onClick={handleAddCustomTask}
                  disabled={addTaskMutation.isPending}
                  className="w-full bg-purple-600 hover:bg-purple-500 text-white"
                >
                  {addTaskMutation.isPending
                    ? <Loader2 className="w-4 h-4 animate-spin" />
                    : "Add Task"
                  }
                </Button>
              </motion.div>
            </div>
          )}
        </AnimatePresence>

        {/* Note modal */}
        <AnimatePresence>
          {noteTask && (
            <NoteModal
              task={noteTask}
              onClose={() => setNoteTask(null)}
              onSave={handleSaveNote}
            />
          )}
        </AnimatePresence>
      </div>
    );
  }

  // ── List view ─────────────────────────────────────────────────────────────

  return (
    <div className="p-6 space-y-6 max-w-4xl">
      <motion.div
        initial={{ opacity: 0, y: -16 }}
        animate={{ opacity: 1, y: 0 }}
        className="flex items-center justify-between"
      >
        <div>
          <h1 className="text-2xl font-bold text-white flex items-center gap-2">
            <Megaphone className="w-6 h-6 text-purple-400" />
            Campaign Hub
          </h1>
          <p className="text-gray-400 mt-1">
            Manage every release campaign — from artwork to release day — in one place
          </p>
        </div>

        <Dialog open={createOpen} onOpenChange={setCreateOpen}>
          <DialogTrigger asChild>
            <Button className="bg-purple-600 hover:bg-purple-500 text-white">
              <Plus className="w-4 h-4 mr-2" /> New Campaign
            </Button>
          </DialogTrigger>
          <DialogContent className="bg-[#12121E] border-white/10 text-white">
            <DialogHeader>
              <DialogTitle>New Release Campaign</DialogTitle>
            </DialogHeader>
            <div className="space-y-4 mt-2">
              <div>
                <label className="text-xs text-gray-400 mb-1 block">Campaign Title *</label>
                <Input
                  value={form.title}
                  onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
                  placeholder="e.g. Midnight Frequency — July Drop"
                  className="bg-white/5 border-white/10 text-white"
                />
              </div>
              <div>
                <label className="text-xs text-gray-400 mb-1 block">Link to Release (optional)</label>
                <select
                  value={form.releaseId}
                  onChange={(e) => setForm((f) => ({ ...f, releaseId: e.target.value }))}
                  className="w-full bg-white/5 border border-white/10 rounded-lg px-3 py-2 text-white text-sm"
                >
                  <option value="">None</option>
                  {releases?.map((r: any) => (
                    <option key={r.id} value={r.id}>{r.title}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-xs text-gray-400 mb-1 block">Release Date (optional)</label>
                <Input
                  type="date"
                  value={form.releaseDate}
                  onChange={(e) => setForm((f) => ({ ...f, releaseDate: e.target.value }))}
                  className="bg-white/5 border-white/10 text-white"
                />
              </div>
              <p className="text-xs text-gray-500">
                A full checklist of 34 tasks (artwork → release day) will be created automatically.
              </p>
              <Button
                onClick={handleCreate}
                disabled={createMutation.isPending}
                className="w-full bg-purple-600 hover:bg-purple-500 text-white font-semibold"
              >
                {createMutation.isPending
                  ? <Loader2 className="w-4 h-4 animate-spin" />
                  : "Create Campaign"
                }
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      </motion.div>

      {/* Category legend */}
      <div className="flex flex-wrap gap-2">
        {Object.entries(CATEGORY_META).filter(([k]) => k !== "custom").map(([, meta]) => (
          <span key={meta.label} className="text-xs text-gray-500 flex items-center gap-1">
            <span>{meta.emoji}</span> {meta.label}
          </span>
        ))}
      </div>

      {listLoading ? (
        <div className="space-y-4">
          {[1, 2].map((i) => <Skeleton key={i} className="h-28 bg-white/5 rounded-xl" />)}
        </div>
      ) : (campaigns?.length ?? 0) === 0 ? (
        <div className="text-center py-24">
          <Megaphone className="w-14 h-14 text-gray-700 mx-auto mb-4" />
          <p className="text-gray-400 font-semibold text-lg">No campaigns yet</p>
          <p className="text-gray-600 text-sm mt-1 max-w-sm mx-auto">
            Create your first campaign and get a full checklist from artwork to release day
          </p>
          <Button
            onClick={() => setCreateOpen(true)}
            className="mt-6 bg-purple-600 hover:bg-purple-500 text-white"
          >
            <Plus className="w-4 h-4 mr-2" /> Start First Campaign
          </Button>
        </div>
      ) : (
        <div className="space-y-4">
          {(campaigns as Campaign[]).map((c) => (
            <CampaignCard
              key={c.id}
              campaign={c}
              onClick={() => navigate(`/campaigns/${c.id}`)}
              onDelete={() => setDeleteId(c.id)}
            />
          ))}
        </div>
      )}

      <AlertDialog open={deleteId !== null} onOpenChange={(o) => !o && setDeleteId(null)}>
        <AlertDialogContent className="bg-[#12121E] border-white/10 text-white">
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Campaign?</AlertDialogTitle>
            <AlertDialogDescription className="text-gray-400">
              All tasks and notes in this campaign will be permanently deleted.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="bg-white/5 border-white/10 text-white hover:bg-white/10">
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDelete}
              className="bg-red-600 hover:bg-red-500 text-white"
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
