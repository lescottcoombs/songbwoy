import React from 'react';
import { useLocation } from 'wouter';
import { useRider } from '@/lib/store';
import { useListRiderOrgs } from '@workspace/api-client-react';
import { MapPin, ArrowRight, Loader2 } from 'lucide-react';

export default function RegionPicker() {
  const { setOrgId, riderName, orgId } = useRider();
  const [, setLocation] = useLocation();

  const { data: orgs, isLoading, error } = useListRiderOrgs();

  // If no riderName, redirect to login
  React.useEffect(() => {
    if (!riderName) {
      setLocation('/login');
    }
  }, [riderName, setLocation]);

  const handleSelectOrg = (id: number) => {
    setOrgId(id);
    setLocation('/');
  };

  return (
    <div className="min-h-[100dvh] flex flex-col bg-background p-4 relative">
      <div className="w-full max-w-2xl mx-auto flex-1 flex flex-col py-8 sm:py-12">
        <header className="mb-10 text-center">
          <div className="inline-flex items-center justify-center w-16 h-16 bg-accent rounded-full border-4 border-foreground locker-shadow mb-6">
            <MapPin className="w-8 h-8 text-foreground" />
          </div>
          <h1 className="text-4xl font-display font-black uppercase tracking-tight mb-3">Select Region</h1>
          <p className="text-muted-foreground font-mono text-sm max-w-md mx-auto">
            Choose your current location to browse available fleet hardware in your area.
          </p>
        </header>

        <div className="flex-1">
          {isLoading ? (
            <div className="flex flex-col items-center justify-center h-48 space-y-4">
              <Loader2 className="w-8 h-8 animate-spin text-primary" />
              <span className="font-mono text-sm text-muted-foreground uppercase tracking-wider">Syncing Regions...</span>
            </div>
          ) : error ? (
            <div className="bg-destructive/10 border-2 border-destructive text-destructive p-6 rounded-xl text-center">
              <p className="font-bold">Failed to load regions.</p>
              <p className="text-sm mt-1">Please try again later.</p>
            </div>
          ) : orgs && orgs.length > 0 ? (
            <div className="grid gap-4 animate-in fade-in slide-in-from-bottom-8 duration-500">
              {orgs.map((org, index) => (
                <button
                  key={org.id}
                  onClick={() => handleSelectOrg(org.id)}
                  className={`flex items-center justify-between p-6 rounded-xl border-4 transition-all duration-200 text-left w-full
                    ${orgId === org.id 
                      ? 'border-foreground bg-primary text-primary-foreground locker-shadow translate-x-[-2px] translate-y-[-2px]' 
                      : 'border-foreground bg-card hover:bg-accent hover:text-accent-foreground locker-shadow-sm hover:locker-shadow hover:translate-x-[-2px] hover:translate-y-[-2px]'
                    }`}
                  style={{ animationDelay: `${index * 50}ms` }}
                >
                  <div>
                    <h3 className="text-2xl font-bold font-display">{org.name}</h3>
                    <p className="font-mono text-sm mt-1 opacity-80 uppercase tracking-widest">
                      ORG-{org.slug}
                    </p>
                  </div>
                  <div className={`w-10 h-10 rounded-full border-2 border-current flex items-center justify-center ${orgId === org.id ? 'bg-foreground text-primary' : 'bg-background text-foreground'}`}>
                    <ArrowRight className="w-5 h-5" />
                  </div>
                </button>
              ))}
            </div>
          ) : (
            <div className="text-center p-12 border-4 border-foreground border-dashed rounded-xl">
              <p className="font-mono text-muted-foreground">No regions currently available.</p>
            </div>
          )}
        </div>

        {orgId && (
          <div className="mt-8 text-center">
            <button 
              onClick={() => setLocation('/')}
              className="font-bold underline underline-offset-4 decoration-2 hover:text-primary transition-colors"
            >
              Skip, keep current region
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
