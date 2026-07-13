import React from 'react';
import { useGetRoutingCoverage } from '@workspace/api-client-react';
import { Map as MapIcon, Database, Activity, Ship, Share2, Server } from 'lucide-react';

export function CoverageSummary() {
  const { data, isLoading, isError } = useGetRoutingCoverage();

  if (isLoading) {
    return (
      <div className="w-full bg-primary/5 border-b border-primary/10 py-3.5">
        <div className="container mx-auto px-4 sm:px-6 lg:px-8 flex items-center text-sm font-medium text-primary">
          <Activity className="h-4 w-4 animate-pulse mr-2" /> 
          Loading routing network coverage...
        </div>
      </div>
    );
  }

  if (isError || !data) {
    return (
      <div className="w-full bg-destructive/10 border-b border-destructive/20 py-3.5">
        <div className="container mx-auto px-4 sm:px-6 lg:px-8 text-sm text-destructive font-medium flex items-center gap-2">
          <Server className="h-4 w-4" /> Routing server is unavailable or offline
        </div>
      </div>
    );
  }

  return (
    <div className="w-full bg-card border-b border-border shadow-sm text-sm">
      <div className="container mx-auto px-4 py-4 sm:px-6 lg:px-8">
        <div className="flex items-center gap-3 mb-3">
          <span className="text-muted-foreground text-xs uppercase tracking-wider font-semibold">Modes:</span>
          <div className="flex gap-2">
            {data.supportedModes.map(m => (
              <span key={m} className="px-2.5 py-1 bg-background rounded text-xs font-medium capitalize text-foreground border border-border shadow-sm">
                {m}
              </span>
            ))}
          </div>
        </div>

        <div className="flex flex-col gap-3">
          {data.territories.map((territory) => (
            <div key={territory.territory} className="flex flex-col md:flex-row md:items-center justify-between gap-3 pt-3 first:pt-0 border-t border-border/60 first:border-t-0">
              <div className="flex items-center gap-4 flex-wrap">
                <div className="flex items-center gap-2 font-medium text-foreground bg-muted/50 px-2 py-1 rounded border border-border/50 shadow-sm">
                  <MapIcon className="h-4 w-4 text-primary" />
                  <span>{territory.region}</span>
                </div>

                <div className="hidden md:block h-5 w-px bg-border"></div>

                <div className="flex items-center gap-2 text-muted-foreground" title="Nodes & Edges">
                  <Share2 className="h-4 w-4" />
                  <span><strong className="text-foreground">{(territory.nodeCount / 1000).toFixed(1)}k</strong> nodes / <strong className="text-foreground">{(territory.edgeCount / 1000).toFixed(1)}k</strong> edges</span>
                </div>

                <div className="hidden md:block h-5 w-px bg-border"></div>

                <div className="flex items-center gap-2 text-muted-foreground" title="Data Source">
                  <Database className="h-4 w-4" />
                  <span>{territory.source}</span>
                </div>
              </div>

              {territory.ferryLegs && territory.ferryLegs.length > 0 && (
                <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                  <div className="flex items-center gap-2 text-blue-600 dark:text-blue-400 font-semibold text-xs uppercase tracking-wider shrink-0 bg-blue-50/50 dark:bg-blue-900/20 px-2 py-1 rounded">
                    <Ship className="h-3.5 w-3.5" /> Ferry Routes
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {territory.ferryLegs.map((leg, i) => (
                      <div key={i} className="flex items-center gap-1.5 text-xs bg-card text-foreground px-2.5 py-1 rounded-md border border-border shadow-sm">
                        <span className="font-medium">{leg.from}</span>
                        <span className="text-muted-foreground text-[10px]">&rarr;</span>
                        <span className="font-medium">{leg.to}</span>
                        <span className="text-muted-foreground ml-1 bg-muted px-1.5 py-0.5 rounded text-[10px]">{Math.round(leg.durationSeconds / 60)}m</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
