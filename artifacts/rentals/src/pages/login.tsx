import React, { useState } from 'react';
import { useLocation } from 'wouter';
import { useRider } from '@/lib/store';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Zap } from 'lucide-react';
import { Label } from '@/components/ui/label';

export default function Login() {
  const { setRiderName, riderName, orgId } = useRider();
  const [, setLocation] = useLocation();
  const [name, setName] = useState('');

  // If already logged in, redirect correctly
  React.useEffect(() => {
    if (riderName) {
      if (!orgId) setLocation('/region');
      else setLocation('/');
    }
  }, [riderName, orgId, setLocation]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    
    setRiderName(name.trim());
    setLocation('/region');
  };

  return (
    <div className="min-h-[100dvh] flex flex-col items-center justify-center bg-background p-4 relative overflow-hidden">
      {/* Decorative background elements */}
      <div className="absolute top-[-10%] left-[-10%] w-[40%] h-[40%] bg-primary/20 rounded-full blur-[100px] pointer-events-none" />
      <div className="absolute bottom-[-10%] right-[-10%] w-[40%] h-[40%] bg-secondary/20 rounded-full blur-[100px] pointer-events-none" />

      <div className="w-full max-w-md">
        <div className="flex justify-center mb-8">
          <div className="w-20 h-20 bg-primary text-primary-foreground rounded-2xl flex items-center justify-center border-4 border-foreground locker-shadow transform -rotate-6">
            <Zap className="w-10 h-10 fill-current" />
          </div>
        </div>

        <div className="bg-card border-4 border-foreground p-8 rounded-xl locker-shadow-sm mb-8 text-center animate-in slide-in-from-bottom-4 fade-in duration-500">
          <h1 className="text-4xl font-display font-black mb-2 uppercase tracking-tight">VONZUU</h1>
          <p className="text-muted-foreground font-mono text-sm mb-8">SMART FLEET LOCKER</p>

          <form onSubmit={handleSubmit} className="space-y-6 text-left">
            <div className="space-y-2">
              <Label htmlFor="riderName" className="text-sm font-bold uppercase tracking-wider text-foreground">
                Rider Display Name
              </Label>
              <Input
                id="riderName"
                type="text"
                placeholder="e.g. IslandRider99"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="h-14 text-lg font-bold bg-background border-2 border-foreground focus-visible:ring-primary focus-visible:ring-offset-0 locker-shadow-sm"
                autoFocus
                autoComplete="off"
              />
              <p className="text-xs text-muted-foreground mt-2 font-mono">
                No password required for demo mode.
              </p>
            </div>

            <Button 
              type="submit" 
              className="w-full h-14 text-lg uppercase tracking-wider"
              disabled={!name.trim()}
            >
              Enter Locker
            </Button>
          </form>
        </div>

        <div className="text-center font-mono text-xs text-muted-foreground">
          © {new Date().getFullYear()} VONZUU MOBILITY
        </div>
      </div>
    </div>
  );
}
