import { useLocation } from "wouter";

export default function NotFound() {
  const [, setLocation] = useLocation();

  return (
    <div className="min-h-screen flex flex-col items-center justify-center p-4 bg-background">
      <div className="bg-card border-4 border-foreground p-8 rounded-xl locker-shadow text-center max-w-sm w-full">
        <h1 className="text-6xl font-display font-black tracking-tighter mb-4 text-primary">404</h1>
        <h2 className="text-xl font-bold mb-2 uppercase tracking-wide">Page Not Found</h2>
        <p className="text-muted-foreground font-mono text-sm mb-8">
          The locker slot you're looking for is empty or doesn't exist.
        </p>
        <button 
          onClick={() => setLocation("/")}
          className="w-full h-14 bg-foreground text-background font-bold uppercase tracking-wider rounded-md border-2 border-foreground locker-shadow-sm hover:locker-shadow hover:-translate-y-1 transition-all"
        >
          Return to Locker
        </button>
      </div>
    </div>
  );
}
