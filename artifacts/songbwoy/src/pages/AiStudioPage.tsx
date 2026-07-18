import { useState } from "react";
import { motion } from "framer-motion";
import { Sparkles, Copy, Check, Loader2, Star } from "lucide-react";
import { toast } from "sonner";
import { useQueryClient } from "@tanstack/react-query";
import {
  useGenerateSongbwoyContent,
  useListSongbwoyReleases,
  useScoreSongbwoyRelease,
  getListSongbwoyReleasesQueryKey,
} from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Progress } from "@/components/ui/progress";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

const CONTENT_TYPES = [
  { id: "instagram_caption", label: "Instagram Caption", emoji: "📸" },
  { id: "tiktok_caption", label: "TikTok Caption", emoji: "🎵" },
  { id: "press_release", label: "Press Release", emoji: "📰" },
  { id: "artist_bio", label: "Artist Bio", emoji: "🎤" },
  { id: "release_strategy", label: "Release Strategy", emoji: "🗓️" },
  { id: "playlist_pitch", label: "Playlist Pitch", emoji: "🎧" },
  { id: "email_newsletter", label: "Email Newsletter", emoji: "📧" },
  { id: "marketing_ideas", label: "Marketing Ideas", emoji: "💡" },
  { id: "hashtag_suggestions", label: "Hashtags", emoji: "#️⃣" },
  { id: "interview_questions", label: "Interview Qs", emoji: "🎙️" },
  { id: "fan_engagement_ideas", label: "Fan Engagement", emoji: "❤️" },
];

function ScoreBar({ label, score }: { label: string; score: number }) {
  const color =
    score >= 75 ? "bg-green-500" : score >= 50 ? "bg-amber-500" : "bg-red-500";
  return (
    <div className="space-y-1">
      <div className="flex justify-between text-sm">
        <span className="text-gray-400">{label}</span>
        <span
          className={cn(
            "font-bold",
            score >= 75
              ? "text-green-400"
              : score >= 50
                ? "text-amber-400"
                : "text-red-400"
          )}
        >
          {score}
        </span>
      </div>
      <div className="h-2 bg-white/10 rounded-full overflow-hidden">
        <motion.div
          className={cn("h-full rounded-full", color)}
          initial={{ width: 0 }}
          animate={{ width: `${score}%` }}
          transition={{ duration: 0.8, ease: "easeOut" }}
        />
      </div>
    </div>
  );
}

export default function AiStudioPage() {
  const [selectedType, setSelectedType] = useState("instagram_caption");
  const [context, setContext] = useState("");
  const [generatedContent, setGeneratedContent] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [selectedReleaseId, setSelectedReleaseId] = useState<number | null>(
    null
  );
  const [scoreResult, setScoreResult] = useState<any>(null);

  const queryClient = useQueryClient();
  const { data: releases } = useListSongbwoyReleases();
  const generateMutation = useGenerateSongbwoyContent();
  const scoreMutation = useScoreSongbwoyRelease();

  const handleGenerate = async () => {
    if (!context.trim()) {
      toast.error("Add some context first");
      return;
    }
    try {
      const result = await generateMutation.mutateAsync({
        data: { contentType: selectedType as any, context },
      });
      setGeneratedContent(result.content ?? "");
    } catch {
      toast.error("Failed to generate content");
    }
  };

  const handleCopy = () => {
    if (!generatedContent) return;
    navigator.clipboard.writeText(generatedContent);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
    toast.success("Copied to clipboard");
  };

  const handleScore = async () => {
    if (!selectedReleaseId) {
      toast.error("Select a release first");
      return;
    }
    try {
      const result = await scoreMutation.mutateAsync({ id: selectedReleaseId });
      setScoreResult(result);
      // Invalidate release list so the updated score shows
      queryClient.invalidateQueries({
        queryKey: getListSongbwoyReleasesQueryKey(),
      });
    } catch {
      toast.error("Failed to score release");
    }
  };

  return (
    <div className="p-6 space-y-8 max-w-6xl">
      <motion.div
        initial={{ opacity: 0, y: -16 }}
        animate={{ opacity: 1, y: 0 }}
      >
        <h1 className="text-2xl font-bold text-white flex items-center gap-2">
          <Sparkles className="w-6 h-6 text-purple-400" />
          AI Studio
        </h1>
        <p className="text-gray-400 mt-1">
          Generate marketing content, bios, and release strategies powered by AI
        </p>
      </motion.div>

      {/* Content Generator */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Type selector */}
        <div className="space-y-2">
          <h2 className="text-sm font-semibold text-gray-400 uppercase tracking-wider">
            Content Type
          </h2>
          <div className="space-y-1">
            {CONTENT_TYPES.map((type) => (
              <button
                key={type.id}
                onClick={() => setSelectedType(type.id)}
                className={cn(
                  "w-full text-left px-3 py-2 rounded-lg text-sm transition-all",
                  selectedType === type.id
                    ? "bg-purple-600 text-white"
                    : "text-gray-400 hover:bg-white/5 hover:text-white"
                )}
              >
                <span className="mr-2">{type.emoji}</span>
                {type.label}
              </button>
            ))}
          </div>
        </div>

        {/* Generator panel */}
        <div className="lg:col-span-2 space-y-4">
          <div>
            <label className="text-sm font-medium text-gray-400 mb-2 block">
              Tell AI about your release, sound, or message
            </label>
            <Textarea
              value={context}
              onChange={(e) => setContext(e.target.value)}
              placeholder="e.g. My new Afrobeats single 'Midnight Frequency' drops July 25th. It's an energetic track about chasing your dreams at night. Features a Lagos street choir..."
              className="bg-white/5 border-white/10 text-white placeholder:text-gray-600 resize-none h-32 focus:border-purple-500"
            />
          </div>

          <Button
            onClick={handleGenerate}
            disabled={generateMutation.isPending}
            className="w-full bg-gradient-to-r from-purple-600 to-violet-600 hover:from-purple-500 hover:to-violet-500 text-white font-semibold"
          >
            {generateMutation.isPending ? (
              <>
                <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                Generating...
              </>
            ) : (
              <>
                <Sparkles className="w-4 h-4 mr-2" />
                Generate{" "}
                {
                  CONTENT_TYPES.find((t) => t.id === selectedType)?.label
                }
              </>
            )}
          </Button>

          {/* Output */}
          {generatedContent && (
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              className="relative bg-[#12121E] border border-white/10 rounded-xl p-4"
            >
              <button
                onClick={handleCopy}
                className="absolute top-3 right-3 p-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-gray-400 hover:text-white transition-colors"
              >
                {copied ? (
                  <Check className="w-4 h-4 text-green-400" />
                ) : (
                  <Copy className="w-4 h-4" />
                )}
              </button>
              <p className="text-white text-sm whitespace-pre-wrap pr-8 leading-relaxed">
                {generatedContent}
              </p>
            </motion.div>
          )}
        </div>
      </div>

      {/* AI Release Score */}
      <div className="bg-[#12121E] border border-white/10 rounded-xl p-6 space-y-5">
        <div className="flex items-center gap-2">
          <Star className="w-5 h-5 text-amber-400" />
          <h2 className="text-lg font-semibold text-white">
            AI Release Score
          </h2>
          <Badge className="bg-amber-500/20 text-amber-400 border-amber-500/30 text-xs">
            Beta
          </Badge>
        </div>
        <p className="text-gray-400 text-sm">
          Get an instant readiness score for your release across artwork,
          metadata, playlist potential, and marketing.
        </p>

        <div className="flex gap-3 items-end">
          <div className="flex-1">
            <label className="text-xs text-gray-400 mb-1 block">
              Select a release to score
            </label>
            <select
              value={selectedReleaseId ?? ""}
              onChange={(e) =>
                setSelectedReleaseId(
                  e.target.value ? parseInt(e.target.value) : null
                )
              }
              className="w-full bg-white/5 border border-white/10 rounded-lg px-3 py-2 text-white text-sm focus:outline-none focus:border-purple-500"
            >
              <option value="">Choose a release...</option>
              {releases?.map((r: any) => (
                <option key={r.id} value={r.id}>
                  {r.title} ({r.status})
                </option>
              ))}
            </select>
          </div>
          <Button
            onClick={handleScore}
            disabled={scoreMutation.isPending || !selectedReleaseId}
            className="bg-amber-500 hover:bg-amber-400 text-black font-semibold"
          >
            {scoreMutation.isPending ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              "Score It"
            )}
          </Button>
        </div>

        {scoreResult && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="space-y-4"
          >
            {/* Overall score circle */}
            <div className="flex items-center gap-6">
              <div className="relative w-24 h-24 flex items-center justify-center">
                <svg
                  className="absolute inset-0 -rotate-90"
                  viewBox="0 0 100 100"
                >
                  <circle
                    cx="50"
                    cy="50"
                    r="42"
                    fill="none"
                    stroke="rgba(255,255,255,0.1)"
                    strokeWidth="10"
                  />
                  <circle
                    cx="50"
                    cy="50"
                    r="42"
                    fill="none"
                    stroke={
                      scoreResult.overallScore >= 75
                        ? "#22C55E"
                        : scoreResult.overallScore >= 50
                          ? "#F59E0B"
                          : "#EF4444"
                    }
                    strokeWidth="10"
                    strokeDasharray={`${(scoreResult.overallScore / 100) * 264} 264`}
                    strokeLinecap="round"
                  />
                </svg>
                <span className="text-2xl font-bold text-white">
                  {scoreResult.overallScore}
                </span>
              </div>
              <div>
                <p className="text-white font-semibold text-lg">
                  {scoreResult.overallScore >= 75
                    ? "Release Ready 🎉"
                    : scoreResult.overallScore >= 50
                      ? "Needs Work 🔧"
                      : "Not Ready ❌"}
                </p>
                <p className="text-gray-400 text-sm">Overall Score</p>
              </div>
            </div>

            {/* Score breakdown */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-3">
                <ScoreBar label="Artwork" score={scoreResult.artworkScore} />
                <ScoreBar label="Metadata" score={scoreResult.metadataScore} />
                <ScoreBar
                  label="Playlist Readiness"
                  score={scoreResult.playlistReadiness}
                />
              </div>
              <div className="space-y-3">
                <ScoreBar
                  label="Release Readiness"
                  score={scoreResult.releaseReadiness}
                />
                <ScoreBar
                  label="Marketing"
                  score={scoreResult.marketingReadiness}
                />
              </div>
            </div>

            {/* Suggestions */}
            {scoreResult.suggestions?.length > 0 && (
              <div className="space-y-2">
                <h3 className="text-sm font-semibold text-gray-400 uppercase tracking-wider">
                  Suggestions
                </h3>
                <ul className="space-y-1">
                  {scoreResult.suggestions.map((s: string, i: number) => (
                    <li key={i} className="flex items-start gap-2 text-sm">
                      <span className="text-purple-400 mt-0.5">→</span>
                      <span className="text-gray-300">{s}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </motion.div>
        )}
      </div>
    </div>
  );
}
