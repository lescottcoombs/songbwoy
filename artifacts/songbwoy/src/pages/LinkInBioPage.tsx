import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { Link2, Copy, Check, Plus, X, Loader2, Save } from "lucide-react";
import { toast } from "sonner";
import { useQueryClient } from "@tanstack/react-query";
import {
  useGetSongbwoyLinkInBio,
  useUpdateSongbwoyLinkInBio,
  getGetSongbwoyLinkInBioQueryKey,
} from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Skeleton } from "@/components/ui/skeleton";

interface CustomLink {
  label: string;
  url: string;
}

export default function LinkInBioPage() {
  const queryClient = useQueryClient();
  const { data: lib, isLoading } = useGetSongbwoyLinkInBio();
  const updateMutation = useUpdateSongbwoyLinkInBio();

  const [copied, setCopied] = useState(false);
  const [showMusic, setShowMusic] = useState(true);
  const [showVideos, setShowVideos] = useState(false);
  const [showMerch, setShowMerch] = useState(false);
  const [showTickets, setShowTickets] = useState(false);
  const [showDonation, setShowDonation] = useState(false);
  const [merchUrl, setMerchUrl] = useState("");
  const [ticketsUrl, setTicketsUrl] = useState("");
  const [donationUrl, setDonationUrl] = useState("");
  const [customLinks, setCustomLinks] = useState<CustomLink[]>([]);

  useEffect(() => {
    if (lib) {
      setShowMusic(lib.showMusic ?? true);
      setShowVideos(lib.showVideos ?? false);
      setShowMerch(lib.showMerch ?? false);
      setShowTickets(lib.showTickets ?? false);
      setShowDonation(lib.showDonation ?? false);
      setMerchUrl(lib.merchUrl ?? "");
      setTicketsUrl(lib.ticketsUrl ?? "");
      setDonationUrl(lib.donationUrl ?? "");
      setCustomLinks((lib.customLinks as CustomLink[]) ?? []);
    }
  }, [lib]);

  const slug = lib?.slug ?? "your-artist-name";
  const fullLink = `songbwoy.com/${slug}`;

  const handleCopy = () => {
    navigator.clipboard.writeText(`https://${fullLink}`);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
    toast.success("Link copied!");
  };

  const addCustomLink = () => {
    setCustomLinks((prev) => [...prev, { label: "", url: "" }]);
  };

  const removeCustomLink = (i: number) => {
    setCustomLinks((prev) => prev.filter((_, idx) => idx !== i));
  };

  const updateCustomLink = (
    i: number,
    field: "label" | "url",
    value: string
  ) => {
    setCustomLinks((prev) =>
      prev.map((link, idx) =>
        idx === i ? { ...link, [field]: value } : link
      )
    );
  };

  const handleSave = async () => {
    try {
      await updateMutation.mutateAsync({
        data: {
          showMusic,
          showVideos,
          showMerch,
          showTickets,
          showDonation,
          ...(showMerch && { merchUrl }),
          ...(showTickets && { ticketsUrl }),
          ...(showDonation && { donationUrl }),
          customLinks: customLinks.filter((l) => l.label && l.url),
        },
      });
      toast.success("Link in Bio saved!");
      queryClient.invalidateQueries({
        queryKey: getGetSongbwoyLinkInBioQueryKey(),
      });
    } catch {
      toast.error("Failed to save");
    }
  };

  if (isLoading) {
    return (
      <div className="p-6">
        <Skeleton className="h-8 w-48 bg-white/5 mb-4" />
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
          <Skeleton className="h-96 bg-white/5 rounded-xl" />
          <Skeleton className="h-96 bg-white/5 rounded-xl" />
        </div>
      </div>
    );
  }

  return (
    <div className="p-6 space-y-6 max-w-5xl">
      <motion.div
        initial={{ opacity: 0, y: -16 }}
        animate={{ opacity: 1, y: 0 }}
      >
        <h1 className="text-2xl font-bold text-white flex items-center gap-2">
          <Link2 className="w-6 h-6 text-purple-400" />
          Link in Bio
        </h1>
        <p className="text-gray-400 mt-1">
          Your personal landing page for all social profiles
        </p>
      </motion.div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        {/* Config panel */}
        <div className="space-y-5">
          {/* Your link */}
          <div className="bg-[#12121E] border border-purple-500/30 rounded-xl p-4">
            <p className="text-xs text-gray-400 mb-2">Your Link</p>
            <div className="flex items-center gap-2">
              <code className="flex-1 text-purple-300 font-mono text-sm bg-purple-500/10 px-3 py-2 rounded-lg truncate">
                {fullLink}
              </code>
              <button
                onClick={handleCopy}
                className="p-2 rounded-lg bg-white/5 hover:bg-white/10 text-gray-400 hover:text-white transition-colors"
              >
                {copied ? (
                  <Check className="w-4 h-4 text-green-400" />
                ) : (
                  <Copy className="w-4 h-4" />
                )}
              </button>
            </div>
          </div>

          {/* Toggles */}
          <div className="bg-[#12121E] border border-white/10 rounded-xl p-4 space-y-4">
            <p className="text-sm font-semibold text-gray-300">
              Content Sections
            </p>

            {[
              {
                id: "music",
                label: "🎵 Music",
                val: showMusic,
                set: setShowMusic,
              },
              {
                id: "videos",
                label: "🎬 Videos",
                val: showVideos,
                set: setShowVideos,
              },
              {
                id: "merch",
                label: "👕 Merch Store",
                val: showMerch,
                set: setShowMerch,
              },
              {
                id: "tickets",
                label: "🎟️ Event Tickets",
                val: showTickets,
                set: setShowTickets,
              },
              {
                id: "donation",
                label: "❤️ Support / Donate",
                val: showDonation,
                set: setShowDonation,
              },
            ].map((item) => (
              <div key={item.id} className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-sm text-gray-300">{item.label}</span>
                  <Switch
                    checked={item.val}
                    onCheckedChange={item.set}
                    className="data-[state=checked]:bg-purple-600"
                  />
                </div>
                {item.id === "merch" && item.val && (
                  <Input
                    value={merchUrl}
                    onChange={(e) => setMerchUrl(e.target.value)}
                    placeholder="https://yourstore.com"
                    className="bg-white/5 border-white/10 text-white text-sm"
                  />
                )}
                {item.id === "tickets" && item.val && (
                  <Input
                    value={ticketsUrl}
                    onChange={(e) => setTicketsUrl(e.target.value)}
                    placeholder="https://eventbrite.com/..."
                    className="bg-white/5 border-white/10 text-white text-sm"
                  />
                )}
                {item.id === "donation" && item.val && (
                  <Input
                    value={donationUrl}
                    onChange={(e) => setDonationUrl(e.target.value)}
                    placeholder="https://paypal.me/yourname"
                    className="bg-white/5 border-white/10 text-white text-sm"
                  />
                )}
              </div>
            ))}
          </div>

          {/* Custom links */}
          <div className="bg-[#12121E] border border-white/10 rounded-xl p-4 space-y-3">
            <div className="flex items-center justify-between">
              <p className="text-sm font-semibold text-gray-300">
                Custom Links
              </p>
              <button
                onClick={addCustomLink}
                className="text-xs text-purple-400 hover:text-purple-300 flex items-center gap-1"
              >
                <Plus className="w-3 h-3" /> Add Link
              </button>
            </div>
            {customLinks.map((link, i) => (
              <div key={i} className="flex gap-2 items-center">
                <Input
                  value={link.label}
                  onChange={(e) => updateCustomLink(i, "label", e.target.value)}
                  placeholder="Label"
                  className="bg-white/5 border-white/10 text-white text-sm w-1/3"
                />
                <Input
                  value={link.url}
                  onChange={(e) => updateCustomLink(i, "url", e.target.value)}
                  placeholder="https://..."
                  className="bg-white/5 border-white/10 text-white text-sm flex-1"
                />
                <button
                  onClick={() => removeCustomLink(i)}
                  className="p-1.5 text-gray-600 hover:text-red-400 transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            ))}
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
            Save Changes
          </Button>
        </div>

        {/* Phone mockup preview */}
        <div className="flex items-start justify-center pt-4">
          <div
            className="relative w-64 rounded-[2.5rem] border-4 border-gray-700 bg-[#0A0A0F] shadow-2xl overflow-hidden"
            style={{ height: 540 }}
          >
            {/* Notch */}
            <div className="absolute top-0 left-1/2 -translate-x-1/2 w-24 h-6 bg-gray-700 rounded-b-2xl z-10" />

            {/* Screen content */}
            <div className="h-full overflow-y-auto pt-8 pb-4 px-4 space-y-4">
              {/* Artist header */}
              <div className="text-center mt-4">
                <div className="w-16 h-16 rounded-full bg-gradient-to-br from-purple-600 to-violet-800 mx-auto mb-2 flex items-center justify-center text-white font-bold text-xl">
                  NP
                </div>
                <p className="text-white text-sm font-bold">Nova Pulse</p>
                <p className="text-gray-500 text-xs">Electronic soul artist</p>
              </div>

              {/* Sections */}
              <div className="space-y-2">
                {showMusic && (
                  <div className="bg-white/5 rounded-xl p-3">
                    <p className="text-white text-xs font-semibold mb-2">
                      🎵 Latest Music
                    </p>
                    <div className="bg-white/5 rounded-lg h-10 flex items-center px-2 gap-2">
                      <div className="w-6 h-6 rounded bg-purple-500/30" />
                      <p className="text-gray-400 text-xs">Midnight Frequency</p>
                    </div>
                  </div>
                )}
                {showMerch && (
                  <div className="bg-white/5 rounded-xl p-3 text-center">
                    <p className="text-white text-xs">👕 Shop Merch</p>
                  </div>
                )}
                {showTickets && (
                  <div className="bg-white/5 rounded-xl p-3 text-center">
                    <p className="text-white text-xs">🎟️ Get Tickets</p>
                  </div>
                )}
                {showDonation && (
                  <div className="bg-white/5 rounded-xl p-3 text-center">
                    <p className="text-white text-xs">❤️ Support Me</p>
                  </div>
                )}
                {customLinks
                  .filter((l) => l.label && l.url)
                  .map((l, i) => (
                    <div
                      key={i}
                      className="bg-white/5 rounded-xl p-3 text-center"
                    >
                      <p className="text-white text-xs">{l.label}</p>
                    </div>
                  ))}
              </div>

              <p className="text-center text-gray-700 text-xs">
                songbwoy.com
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
