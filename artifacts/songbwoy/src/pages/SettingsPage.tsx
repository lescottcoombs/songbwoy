import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { Settings, Loader2, Save, Check } from "lucide-react";
import { toast } from "sonner";
import { useQueryClient } from "@tanstack/react-query";
import {
  useGetSongbwoyProfile,
  useUpdateSongbwoyProfile,
  useGetSongbwoySubscription,
  useListSongbwoyPlans,
  getGetSongbwoyProfileQueryKey,
} from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

const SOCIAL_FIELDS = [
  { key: "spotifyUrl", label: "Spotify Artist URL", placeholder: "https://open.spotify.com/artist/..." },
  { key: "appleUrl", label: "Apple Music URL", placeholder: "https://music.apple.com/..." },
  { key: "tiktokUrl", label: "TikTok", placeholder: "https://tiktok.com/@..." },
  { key: "instagramUrl", label: "Instagram", placeholder: "https://instagram.com/..." },
  { key: "facebookUrl", label: "Facebook", placeholder: "https://facebook.com/..." },
  { key: "twitterUrl", label: "X / Twitter", placeholder: "https://x.com/..." },
  { key: "youtubeUrl", label: "YouTube", placeholder: "https://youtube.com/@..." },
];

export default function SettingsPage() {
  const queryClient = useQueryClient();

  const { data: profile, isLoading: profileLoading } = useGetSongbwoyProfile();
  const { data: subscription } = useGetSongbwoySubscription();
  const { data: plans } = useListSongbwoyPlans();
  const updateMutation = useUpdateSongbwoyProfile();

  const [form, setForm] = useState({
    artistName: "",
    bio: "",
    website: "",
    bookingEmail: "",
    managerName: "",
    avatarUrl: "",
    spotifyUrl: "",
    appleUrl: "",
    tiktokUrl: "",
    instagramUrl: "",
    facebookUrl: "",
    twitterUrl: "",
    youtubeUrl: "",
  });

  useEffect(() => {
    if (profile) {
      setForm({
        artistName: profile.artistName ?? "",
        bio: profile.bio ?? "",
        website: profile.website ?? "",
        bookingEmail: profile.bookingEmail ?? "",
        managerName: profile.managerName ?? "",
        avatarUrl: profile.avatarUrl ?? "",
        spotifyUrl: profile.spotifyUrl ?? "",
        appleUrl: profile.appleUrl ?? "",
        tiktokUrl: profile.tiktokUrl ?? "",
        instagramUrl: profile.instagramUrl ?? "",
        facebookUrl: profile.facebookUrl ?? "",
        twitterUrl: profile.twitterUrl ?? "",
        youtubeUrl: profile.youtubeUrl ?? "",
      });
    }
  }, [profile]);

  const handleSave = async () => {
    if (!form.artistName.trim()) {
      toast.error("Artist name is required");
      return;
    }
    try {
      await updateMutation.mutateAsync({ data: form });
      toast.success("Profile saved!");
      queryClient.invalidateQueries({
        queryKey: getGetSongbwoyProfileQueryKey(),
      });
    } catch {
      toast.error("Failed to save profile");
    }
  };

  const field = (key: keyof typeof form, label: string, props: any = {}) => (
    <div>
      <label className="text-xs text-gray-400 mb-1 block">{label}</label>
      <Input
        value={form[key]}
        onChange={(e) => setForm((f) => ({ ...f, [key]: e.target.value }))}
        className="bg-white/5 border-white/10 text-white placeholder:text-gray-600"
        {...props}
      />
    </div>
  );

  return (
    <div className="p-6 space-y-8 max-w-3xl">
      <motion.div
        initial={{ opacity: 0, y: -16 }}
        animate={{ opacity: 1, y: 0 }}
      >
        <h1 className="text-2xl font-bold text-white flex items-center gap-2">
          <Settings className="w-6 h-6 text-purple-400" />
          Settings
        </h1>
        <p className="text-gray-400 mt-1">
          Manage your artist profile and subscription
        </p>
      </motion.div>

      {/* Artist Profile */}
      <div className="bg-[#12121E] border border-white/10 rounded-xl p-6 space-y-5">
        <h2 className="text-lg font-semibold text-white">Artist Profile</h2>

        {profileLoading ? (
          <div className="space-y-3">
            {[1, 2, 3, 4].map((i) => (
              <Skeleton key={i} className="h-10 bg-white/5 rounded-lg" />
            ))}
          </div>
        ) : (
          <div className="space-y-4">
            {field("artistName", "Artist Name *", { required: true })}
            <div>
              <label className="text-xs text-gray-400 mb-1 block">Bio</label>
              <Textarea
                value={form.bio}
                onChange={(e) => setForm((f) => ({ ...f, bio: e.target.value }))}
                placeholder="Tell your story..."
                className="bg-white/5 border-white/10 text-white placeholder:text-gray-600 resize-none h-28"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              {field("website", "Website", { placeholder: "https://yourwebsite.com" })}
              {field("bookingEmail", "Booking Email", {
                type: "email",
                placeholder: "booking@yourname.com",
              })}
            </div>
            <div className="grid grid-cols-2 gap-3">
              {field("managerName", "Manager Name", { placeholder: "Manager's name" })}
              {field("avatarUrl", "Avatar URL", { placeholder: "https://..." })}
            </div>

            {/* Social links */}
            <div className="pt-2 border-t border-white/5">
              <p className="text-sm font-semibold text-gray-400 mb-3">
                Social Links
              </p>
              <div className="space-y-3">
                {SOCIAL_FIELDS.map(({ key, label, placeholder }) => (
                  <div key={key}>
                    <label className="text-xs text-gray-400 mb-1 block">
                      {label}
                    </label>
                    <Input
                      value={form[key as keyof typeof form]}
                      onChange={(e) =>
                        setForm((f) => ({ ...f, [key]: e.target.value }))
                      }
                      placeholder={placeholder}
                      className="bg-white/5 border-white/10 text-white placeholder:text-gray-600"
                    />
                  </div>
                ))}
              </div>
            </div>

            <Button
              onClick={handleSave}
              disabled={updateMutation.isPending}
              className="w-full bg-purple-600 hover:bg-purple-500 text-white font-semibold"
            >
              {updateMutation.isPending ? (
                <Loader2 className="w-4 h-4 mr-2 animate-spin" />
              ) : (
                <Save className="w-4 h-4 mr-2" />
              )}
              Save Profile
            </Button>
          </div>
        )}
      </div>

      {/* Subscription */}
      {subscription && (
        <div className="bg-[#12121E] border border-white/10 rounded-xl p-6 space-y-5">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold text-white">Subscription</h2>
            <Badge className="bg-purple-500/20 text-purple-300 border-purple-500/30">
              {subscription.planName}
            </Badge>
          </div>

          <div className="grid grid-cols-3 gap-4 text-sm">
            <div>
              <p className="text-gray-500">Status</p>
              <p
                className={cn(
                  "font-semibold mt-0.5",
                  subscription.status === "active"
                    ? "text-green-400"
                    : "text-amber-400"
                )}
              >
                {subscription.status}
              </p>
            </div>
            <div>
              <p className="text-gray-500">Billing</p>
              <p className="text-white font-semibold mt-0.5 capitalize">
                {subscription.billingCycle}
              </p>
            </div>
            <div>
              <p className="text-gray-500">Renews</p>
              <p className="text-white font-semibold mt-0.5">
                {new Date(subscription.currentPeriodEnd).toLocaleDateString()}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Plans */}
      {plans && plans.length > 0 && (
        <div className="space-y-4">
          <h2 className="text-lg font-semibold text-white">Available Plans</h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {plans.map((plan: any) => {
              const isCurrent = subscription?.planId === plan.id;
              return (
                <div
                  key={plan.id}
                  className={cn(
                    "bg-[#12121E] rounded-xl p-5 border transition-colors",
                    plan.highlighted
                      ? "border-purple-500/50 shadow-lg shadow-purple-500/10"
                      : "border-white/10",
                    isCurrent && "border-green-500/40"
                  )}
                >
                  {plan.highlighted && (
                    <p className="text-xs text-purple-400 font-semibold uppercase tracking-wider mb-2">
                      Most Popular
                    </p>
                  )}
                  <p className="text-white font-bold text-lg">{plan.name}</p>
                  <p className="text-gray-400 text-sm mt-1">
                    {plan.priceMonthly === 0 ? (
                      "Free"
                    ) : (
                      <>
                        <span className="text-white font-semibold text-xl">
                          ${plan.priceMonthly.toFixed(2)}
                        </span>
                        /mo
                      </>
                    )}
                  </p>

                  <ul className="mt-4 space-y-1.5">
                    {(plan.features as string[]).map((f, i) => (
                      <li key={i} className="flex items-start gap-2 text-sm">
                        <Check className="w-3.5 h-3.5 text-green-400 mt-0.5 shrink-0" />
                        <span className="text-gray-400">{f}</span>
                      </li>
                    ))}
                  </ul>

                  <Button
                    disabled={isCurrent}
                    className={cn(
                      "w-full mt-5 text-sm font-semibold",
                      isCurrent
                        ? "bg-green-500/20 text-green-400 cursor-default border border-green-500/30"
                        : plan.highlighted
                          ? "bg-purple-600 hover:bg-purple-500 text-white"
                          : "bg-white/10 hover:bg-white/20 text-white"
                    )}
                  >
                    {isCurrent ? "Current Plan" : "Upgrade"}
                  </Button>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
