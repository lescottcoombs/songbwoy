import { SiApplemusic } from "react-icons/si";

export function Logo({ className }: { className?: string }) {
  return (
    <div className={`flex items-center gap-2 font-display font-black tracking-tight text-primary ${className}`}>
      <div className="w-8 h-8 rounded-lg bg-primary text-primary-foreground flex items-center justify-center">
        <SiApplemusic className="w-5 h-5 rotate-[20deg]" />
      </div>
      <span className="text-xl text-foreground">VONZUU <span className="font-medium text-muted-foreground">Partner</span></span>
    </div>
  );
}
