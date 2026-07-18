import { useState } from "react";
import { motion } from "framer-motion";
import { Users, UserPlus, Trash2, Loader2, Mail } from "lucide-react";
import { toast } from "sonner";
import { useQueryClient } from "@tanstack/react-query";
import {
  useListSongbwoyTeam,
  useInviteSongbwoyTeamMember,
  useRemoveSongbwoyTeamMember,
  getListSongbwoyTeamQueryKey,
} from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

const ROLES = ["manager", "assistant", "label", "producer"];
const PERMISSIONS = ["view_only", "upload", "edit", "admin"];

const ROLE_COLORS: Record<string, string> = {
  manager: "bg-purple-500/20 text-purple-400 border-purple-500/30",
  assistant: "bg-blue-500/20 text-blue-400 border-blue-500/30",
  label: "bg-amber-500/20 text-amber-400 border-amber-500/30",
  producer: "bg-green-500/20 text-green-400 border-green-500/30",
};

const PERMISSION_COLORS: Record<string, string> = {
  view_only: "bg-gray-500/20 text-gray-400 border-gray-500/30",
  upload: "bg-cyan-500/20 text-cyan-400 border-cyan-500/30",
  edit: "bg-indigo-500/20 text-indigo-400 border-indigo-500/30",
  admin: "bg-red-500/20 text-red-400 border-red-500/30",
};

function initials(name: string) {
  return name
    .split(" ")
    .map((n) => n[0])
    .join("")
    .toUpperCase()
    .slice(0, 2);
}

export default function TeamPage() {
  const [inviteOpen, setInviteOpen] = useState(false);
  const [deleteId, setDeleteId] = useState<number | null>(null);
  const [form, setForm] = useState({
    name: "",
    email: "",
    role: "manager",
    permission: "view_only",
  });

  const queryClient = useQueryClient();
  const { data: members, isLoading } = useListSongbwoyTeam();
  const inviteMutation = useInviteSongbwoyTeamMember();
  const removeMutation = useRemoveSongbwoyTeamMember();

  const handleInvite = async () => {
    if (!form.name || !form.email) {
      toast.error("Name and email are required");
      return;
    }
    try {
      await inviteMutation.mutateAsync({ data: form as any });
      toast.success(`Invite sent to ${form.email}`);
      setInviteOpen(false);
      setForm({ name: "", email: "", role: "manager", permission: "view_only" });
      queryClient.invalidateQueries({ queryKey: getListSongbwoyTeamQueryKey() });
    } catch {
      toast.error("Failed to invite member");
    }
  };

  const handleRemove = async () => {
    if (!deleteId) return;
    try {
      await removeMutation.mutateAsync({ id: deleteId });
      toast.success("Team member removed");
      setDeleteId(null);
      queryClient.invalidateQueries({ queryKey: getListSongbwoyTeamQueryKey() });
    } catch {
      toast.error("Failed to remove member");
    }
  };

  return (
    <div className="p-6 space-y-6 max-w-5xl">
      <motion.div
        initial={{ opacity: 0, y: -16 }}
        animate={{ opacity: 1, y: 0 }}
        className="flex items-center justify-between"
      >
        <div>
          <h1 className="text-2xl font-bold text-white flex items-center gap-2">
            <Users className="w-6 h-6 text-purple-400" />
            Team
          </h1>
          <p className="text-gray-400 mt-1">
            Invite managers, producers, and collaborators to your account
          </p>
        </div>

        <Dialog open={inviteOpen} onOpenChange={setInviteOpen}>
          <DialogTrigger asChild>
            <Button className="bg-purple-600 hover:bg-purple-500 text-white">
              <UserPlus className="w-4 h-4 mr-2" />
              Invite Member
            </Button>
          </DialogTrigger>
          <DialogContent className="bg-[#12121E] border-white/10 text-white">
            <DialogHeader>
              <DialogTitle>Invite Team Member</DialogTitle>
            </DialogHeader>
            <div className="space-y-4 mt-4">
              <div>
                <label className="text-xs text-gray-400 mb-1 block">
                  Name
                </label>
                <Input
                  value={form.name}
                  onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                  placeholder="Jane Smith"
                  className="bg-white/5 border-white/10 text-white"
                />
              </div>
              <div>
                <label className="text-xs text-gray-400 mb-1 block">
                  Email
                </label>
                <Input
                  type="email"
                  value={form.email}
                  onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
                  placeholder="jane@example.com"
                  className="bg-white/5 border-white/10 text-white"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs text-gray-400 mb-1 block">
                    Role
                  </label>
                  <select
                    value={form.role}
                    onChange={(e) => setForm((f) => ({ ...f, role: e.target.value }))}
                    className="w-full bg-white/5 border border-white/10 rounded-lg px-3 py-2 text-white text-sm"
                  >
                    {ROLES.map((r) => (
                      <option key={r} value={r}>
                        {r.charAt(0).toUpperCase() + r.slice(1)}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="text-xs text-gray-400 mb-1 block">
                    Permission
                  </label>
                  <select
                    value={form.permission}
                    onChange={(e) => setForm((f) => ({ ...f, permission: e.target.value }))}
                    className="w-full bg-white/5 border border-white/10 rounded-lg px-3 py-2 text-white text-sm"
                  >
                    {PERMISSIONS.map((p) => (
                      <option key={p} value={p}>
                        {p.replace("_", " ").replace(/\b\w/g, (c) => c.toUpperCase())}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <Button
                onClick={handleInvite}
                disabled={inviteMutation.isPending}
                className="w-full bg-purple-600 hover:bg-purple-500 text-white"
              >
                {inviteMutation.isPending ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  "Send Invite"
                )}
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      </motion.div>

      {isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {[1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-40 bg-white/5 rounded-xl" />
          ))}
        </div>
      ) : (members?.length ?? 0) === 0 ? (
        <div className="text-center py-20">
          <Users className="w-12 h-12 text-gray-600 mx-auto mb-3" />
          <p className="text-gray-500">No team members yet</p>
          <p className="text-gray-600 text-sm">
            Invite your manager, producer, or label
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {members?.map((member: any, i: number) => (
            <motion.div
              key={member.id}
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.05 }}
              className="bg-[#12121E] border border-white/10 hover:border-purple-500/40 rounded-xl p-5 transition-colors"
            >
              <div className="flex items-start justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-full bg-purple-600/30 border border-purple-500/30 flex items-center justify-center text-purple-300 font-bold text-sm">
                    {initials(member.name)}
                  </div>
                  <div>
                    <p className="text-white font-semibold text-sm">
                      {member.name}
                    </p>
                    <p className="text-gray-500 text-xs flex items-center gap-1">
                      <Mail className="w-3 h-3" />
                      {member.email}
                    </p>
                  </div>
                </div>
                <button
                  onClick={() => setDeleteId(member.id)}
                  className="p-1.5 rounded-lg hover:bg-red-500/10 text-gray-600 hover:text-red-400 transition-colors"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>

              <div className="mt-4 flex flex-wrap gap-2">
                <Badge
                  className={cn(
                    "text-xs border",
                    ROLE_COLORS[member.role] ?? "bg-gray-500/20 text-gray-400"
                  )}
                >
                  {member.role}
                </Badge>
                <Badge
                  className={cn(
                    "text-xs border",
                    PERMISSION_COLORS[member.permission] ??
                      "bg-gray-500/20 text-gray-400"
                  )}
                >
                  {member.permission?.replace("_", " ")}
                </Badge>
                <Badge
                  className={cn(
                    "text-xs border",
                    member.status === "active"
                      ? "bg-green-500/20 text-green-400 border-green-500/30"
                      : "bg-amber-500/20 text-amber-400 border-amber-500/30"
                  )}
                >
                  {member.status}
                </Badge>
              </div>
            </motion.div>
          ))}
        </div>
      )}

      <AlertDialog
        open={deleteId !== null}
        onOpenChange={(o) => !o && setDeleteId(null)}
      >
        <AlertDialogContent className="bg-[#12121E] border-white/10 text-white">
          <AlertDialogHeader>
            <AlertDialogTitle>Remove Team Member?</AlertDialogTitle>
            <AlertDialogDescription className="text-gray-400">
              They will lose access to your account immediately. This action
              cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="bg-white/5 border-white/10 text-white hover:bg-white/10">
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={handleRemove}
              className="bg-red-600 hover:bg-red-500 text-white"
            >
              Remove
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
