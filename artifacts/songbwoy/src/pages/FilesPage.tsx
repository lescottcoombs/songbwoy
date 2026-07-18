import { useState } from "react";
import { motion } from "framer-motion";
import {
  FolderOpen,
  Music2,
  ImageIcon,
  Video,
  FileText,
  File,
  Camera,
  Trash2,
  Upload,
} from "lucide-react";
import { toast } from "sonner";
import { useQueryClient } from "@tanstack/react-query";
import {
  useListSongbwoyFiles,
  useDeleteSongbwoyFile,
  getListSongbwoyFilesQueryKey,
} from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

const FILE_TYPES = [
  { id: "", label: "All Files" },
  { id: "master", label: "Masters" },
  { id: "artwork", label: "Artwork" },
  { id: "video", label: "Videos" },
  { id: "lyrics", label: "Lyrics" },
  { id: "contract", label: "Contracts" },
  { id: "press_photo", label: "Press Photos" },
  { id: "document", label: "Documents" },
];

function fileIcon(type: string) {
  switch (type) {
    case "master":
      return <Music2 className="w-8 h-8 text-purple-400" />;
    case "artwork":
      return <ImageIcon className="w-8 h-8 text-pink-400" />;
    case "video":
      return <Video className="w-8 h-8 text-blue-400" />;
    case "lyrics":
      return <FileText className="w-8 h-8 text-green-400" />;
    case "press_photo":
      return <Camera className="w-8 h-8 text-amber-400" />;
    case "contract":
    case "document":
    default:
      return <File className="w-8 h-8 text-gray-400" />;
  }
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1048576) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1048576).toFixed(1)} MB`;
}

export default function FilesPage() {
  const [activeType, setActiveType] = useState("");

  const queryClient = useQueryClient();
  const { data: files, isLoading } = useListSongbwoyFiles(
    activeType
      ? { params: { query: { fileType: activeType as any } } }
      : undefined
  );
  const deleteMutation = useDeleteSongbwoyFile();

  const handleDelete = async (id: number, name: string) => {
    try {
      await deleteMutation.mutateAsync({ id });
      toast.success(`Deleted "${name}"`);
      queryClient.invalidateQueries({
        queryKey: getListSongbwoyFilesQueryKey(),
      });
    } catch {
      toast.error("Failed to delete file");
    }
  };

  return (
    <div className="p-6 space-y-6 max-w-6xl">
      <motion.div
        initial={{ opacity: 0, y: -16 }}
        animate={{ opacity: 1, y: 0 }}
        className="flex items-center justify-between"
      >
        <div>
          <h1 className="text-2xl font-bold text-white flex items-center gap-2">
            <FolderOpen className="w-6 h-6 text-purple-400" />
            File Manager
          </h1>
          <p className="text-gray-400 mt-1">
            Store and organize your master files, artwork, and documents
          </p>
        </div>
        <Button
          disabled
          className="bg-purple-600 hover:bg-purple-500 text-white opacity-60 cursor-not-allowed"
          title="File upload coming soon"
        >
          <Upload className="w-4 h-4 mr-2" />
          Upload Files
        </Button>
      </motion.div>

      {/* Upload dropzone */}
      <div className="border-2 border-dashed border-white/10 rounded-xl p-8 text-center hover:border-purple-500/30 transition-colors">
        <Upload className="w-10 h-10 text-gray-600 mx-auto mb-3" />
        <p className="text-gray-500 font-medium">Drop files here to upload</p>
        <p className="text-gray-600 text-sm mt-1">
          WAV, MP3, FLAC, AIFF, JPG, PNG, PDF — up to 2GB per file
        </p>
        <p className="text-purple-400 text-xs mt-2">
          File upload coming in next update
        </p>
      </div>

      {/* Filter tabs */}
      <div className="flex gap-2 flex-wrap">
        {FILE_TYPES.map((t) => (
          <button
            key={t.id}
            onClick={() => setActiveType(t.id)}
            className={cn(
              "px-3 py-1.5 rounded-lg text-sm transition-all",
              activeType === t.id
                ? "bg-purple-600 text-white"
                : "bg-white/5 text-gray-400 hover:bg-white/10 hover:text-white"
            )}
          >
            {t.label}
          </button>
        ))}
      </div>

      {isLoading ? (
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <Skeleton key={i} className="h-40 bg-white/5 rounded-xl" />
          ))}
        </div>
      ) : (files?.length ?? 0) === 0 ? (
        <div className="text-center py-20">
          <FolderOpen className="w-12 h-12 text-gray-600 mx-auto mb-3" />
          <p className="text-gray-500">No files yet</p>
          <p className="text-gray-600 text-sm">
            Upload master files, artwork, and documents to get started
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
          {files?.map((file: any, i: number) => (
            <motion.div
              key={file.id}
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ delay: i * 0.04 }}
              className="group relative bg-[#12121E] border border-white/10 hover:border-purple-500/40 rounded-xl p-4 transition-colors"
            >
              <button
                onClick={() => handleDelete(file.id, file.name)}
                className="absolute top-2 right-2 p-1.5 rounded-lg bg-red-500/0 group-hover:bg-red-500/10 text-gray-600 hover:text-red-400 transition-all opacity-0 group-hover:opacity-100"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>

              <div className="flex flex-col items-center text-center gap-3">
                {file.url &&
                (file.fileType === "artwork" ||
                  file.fileType === "press_photo") ? (
                  <img
                    src={file.url}
                    alt={file.name}
                    className="w-16 h-16 rounded-lg object-cover"
                  />
                ) : (
                  <div className="w-16 h-16 rounded-lg bg-white/5 flex items-center justify-center">
                    {fileIcon(file.fileType)}
                  </div>
                )}
                <div>
                  <p
                    className="text-white text-sm font-medium truncate max-w-[120px]"
                    title={file.name}
                  >
                    {file.name}
                  </p>
                  <p className="text-gray-500 text-xs">
                    {formatBytes(file.sizeBytes)}
                  </p>
                  <p className="text-gray-600 text-xs">
                    {new Date(file.createdAt).toLocaleDateString()}
                  </p>
                </div>
              </div>
            </motion.div>
          ))}
        </div>
      )}
    </div>
  );
}
