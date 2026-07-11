import React, { useState } from 'react';
import { 
  useGetDirections, 
  useComputeDistanceMatrix,
  TravelMode,
  type Coordinate 
} from '@workspace/api-client-react';
import { PlacePicker } from './PlacePicker';
import { Car, Bike, Footprints, Navigation, AlertTriangle, Clock, Map, Ship } from 'lucide-react';
import { formatDuration } from '@/lib/utils';

export function RoutePlanner() {
  const [origin, setOrigin] = useState<Coordinate | null>(null);
  const [destination, setDestination] = useState<Coordinate | null>(null);
  const [mode, setMode] = useState<TravelMode>('driving');

  const directionsMutation = useGetDirections();
  const matrixMutation = useComputeDistanceMatrix();

  const handleGetRoute = () => {
    if (!origin || !destination) return;

    directionsMutation.mutate({
      data: {
        origin,
        destination,
        mode,
      }
    });

    matrixMutation.mutate({
      data: {
        origins: [origin],
        destinations: [destination],
        mode,
      }
    });
  };

  const isPending = directionsMutation.isPending || matrixMutation.isPending;
  const isError = directionsMutation.isError || matrixMutation.isError;
  const matrixData = matrixMutation.data?.rows[0]?.elements[0];
  const directionsData = directionsMutation.data;

  return (
    <div className="bg-card rounded-xl border border-border shadow-sm overflow-hidden flex flex-col h-full">
      <div className="p-5 border-b border-border bg-muted/40">
        <h2 className="text-lg font-semibold flex items-center gap-2 mb-5 text-foreground">
          <Navigation className="h-5 w-5 text-primary" /> Route Planner
        </h2>
        
        <div className="flex flex-col gap-5">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <PlacePicker label="Origin" placeholder="e.g. Kingstown" value={origin} onChange={setOrigin} />
            <PlacePicker label="Destination" placeholder="e.g. Bequia" value={destination} onChange={setDestination} />
          </div>
          
          <div className="flex flex-wrap items-end gap-5 justify-between">
            <div className="space-y-1.5">
              <label className="block text-sm font-medium text-muted-foreground">Travel Mode</label>
              <div className="flex bg-muted p-1 rounded-lg border border-border/50">
                {(['driving', 'cycling', 'walking'] as TravelMode[]).map((m) => (
                  <button
                    key={m}
                    onClick={() => setMode(m)}
                    className={`flex items-center gap-2 px-3.5 py-1.5 text-sm font-medium rounded-md capitalize transition-colors ${
                      mode === m 
                        ? 'bg-background shadow-sm text-foreground ring-1 ring-border' 
                        : 'text-muted-foreground hover:text-foreground hover:bg-background/50'
                    }`}
                  >
                    {m === 'driving' && <Car className="h-4 w-4" />}
                    {m === 'cycling' && <Bike className="h-4 w-4" />}
                    {m === 'walking' && <Footprints className="h-4 w-4" />}
                    <span className="hidden sm:inline">{m}</span>
                  </button>
                ))}
              </div>
            </div>
            
            <button
              onClick={handleGetRoute}
              disabled={!origin || !destination || isPending}
              className="bg-primary text-primary-foreground px-6 py-2.5 rounded-lg font-medium text-sm disabled:opacity-50 flex items-center gap-2 transition-colors hover:bg-primary/90 shadow-sm"
            >
              {isPending ? 'Calculating...' : 'Get Route'}
            </button>
          </div>
        </div>
      </div>

      <div className="p-0 flex-1 overflow-auto bg-muted/20">
        {isError && (
          <div className="m-5 p-4 bg-destructive/10 text-destructive-foreground rounded-lg border border-destructive/20 flex items-start gap-3">
            <AlertTriangle className="h-5 w-5 text-destructive shrink-0 mt-0.5" />
            <div>
              <h3 className="font-semibold text-sm text-destructive">Routing Error</h3>
              <p className="text-sm text-destructive/90 mt-1 leading-relaxed">
                {directionsMutation.error?.message || matrixMutation.error?.message || 'Failed to compute route.'}
              </p>
            </div>
          </div>
        )}

        {!isError && directionsData && matrixData && (
          <div className="flex flex-col md:flex-row h-full">
            {/* Stats Sidebar */}
            <div className="w-full md:w-1/3 border-b md:border-b-0 md:border-r border-border p-5 space-y-6 bg-card shrink-0">
              {matrixData.status === 'ok' ? (
                <>
                  <div>
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-4">Trip Summary</h3>
                    <div className="space-y-5">
                      <div className="flex items-start gap-3.5">
                        <div className="p-2 bg-muted rounded-md text-muted-foreground shrink-0">
                          <Map className="h-4 w-4" />
                        </div>
                        <div>
                          <p className="text-xl font-semibold leading-none">
                            {matrixData.distanceMeters ? (matrixData.distanceMeters / 1000).toFixed(1) : '?'} km
                          </p>
                          <p className="text-sm text-muted-foreground mt-1">Total distance</p>
                        </div>
                      </div>
                      
                      <div className="flex items-start gap-3.5">
                        <div className="p-2 bg-primary/10 rounded-md text-primary shrink-0">
                          <Clock className="h-4 w-4" />
                        </div>
                        <div>
                          <p className="text-xl font-semibold leading-none">
                            {formatDuration(matrixData.durationSeconds || 0)}
                          </p>
                          <p className="text-sm text-muted-foreground mt-1 flex items-center gap-2">
                            With traffic
                            {matrixMutation.data?.traffic?.isRushHour && (
                              <span className="inline-flex items-center rounded-full bg-orange-100 px-2 py-0.5 text-[10px] font-medium text-orange-800 dark:bg-orange-900/30 dark:text-orange-300">
                                Rush Hour
                              </span>
                            )}
                          </p>
                        </div>
                      </div>

                      {matrixData.durationSecondsNoTraffic !== matrixData.durationSeconds && (
                        <div className="flex items-start gap-3.5 opacity-60">
                          <div className="p-2 bg-transparent text-transparent shrink-0">
                            <Clock className="h-4 w-4 opacity-0" />
                          </div>
                          <div>
                            <p className="text-sm font-medium">
                              {formatDuration(matrixData.durationSecondsNoTraffic || 0)}
                            </p>
                            <p className="text-xs text-muted-foreground mt-0.5">Without traffic</p>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>

                  {matrixData.viaFerry && (
                    <div className="bg-blue-50/50 dark:bg-blue-950/20 border border-blue-200 dark:border-blue-900/50 rounded-lg p-4 flex items-start gap-3">
                      <div className="p-1.5 bg-blue-100 dark:bg-blue-900/50 rounded text-blue-700 dark:text-blue-400 shrink-0">
                        <Ship className="h-4 w-4" />
                      </div>
                      <div>
                        <h4 className="text-sm font-medium text-blue-900 dark:text-blue-300 leading-none mt-1">Includes ferry crossing</h4>
                        <p className="text-xs text-blue-700 dark:text-blue-400 mt-2 leading-relaxed">
                          This route requires inter-island water transit. Check schedules before departing.
                        </p>
                      </div>
                    </div>
                  )}
                </>
              ) : (
                <div className="text-center py-8 text-muted-foreground bg-muted/50 rounded-lg border border-dashed border-border mt-4">
                  <p className="font-medium text-foreground">No route possible</p>
                  <p className="text-sm mt-1">Status: {matrixData.status}</p>
                </div>
              )}
            </div>

            {/* Turn-by-turn list */}
            <div className="flex-1 p-5 md:p-6 overflow-auto bg-card">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-6">Turn-by-turn Directions</h3>
              {directionsData.status === 'ok' ? (
                <div className="space-y-0 relative before:absolute before:inset-0 before:ml-[11px] before:-translate-x-px md:before:ml-[11px] before:h-full before:w-0.5 before:bg-border/60">
                  {directionsData.steps.map((step, idx) => (
                    <div key={idx} className="relative flex items-start gap-5 pb-7 last:pb-0 group">
                      <div className="relative z-10 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-background border-2 border-primary shadow-sm mt-0.5">
                        {step.isFerry ? (
                          <Ship className="h-3 w-3 text-primary" />
                        ) : (
                          <span className="block h-2 w-2 rounded-full bg-primary" />
                        )}
                      </div>
                      <div className="flex-1">
                        <p className="text-sm font-medium text-foreground leading-relaxed">{step.instruction}</p>
                        {(step.distanceMeters > 0 || step.durationSeconds > 0) && (
                          <p className="text-xs text-muted-foreground mt-1.5 flex items-center gap-2 bg-muted/50 w-fit px-2 py-0.5 rounded border border-border/50">
                            {step.distanceMeters > 0 && <span>{(step.distanceMeters / 1000).toFixed(2)} km</span>}
                            {step.distanceMeters > 0 && step.durationSeconds > 0 && <span className="opacity-50">&bull;</span>}
                            {step.durationSeconds > 0 && <span>{formatDuration(step.durationSeconds)}</span>}
                          </p>
                        )}
                      </div>
                    </div>
                  ))}
                  {directionsData.steps.length === 0 && (
                    <div className="text-sm text-muted-foreground p-4 bg-muted/50 rounded-lg text-center">No steps generated for this route.</div>
                  )}
                </div>
              ) : (
                <div className="text-sm text-muted-foreground p-4 bg-muted/50 rounded-lg text-center">
                  No turn-by-turn steps available. Status: {directionsData.status}
                </div>
              )}
            </div>
          </div>
        )}
        
        {!isError && !directionsData && (
          <div className="h-full flex items-center justify-center text-muted-foreground flex-col gap-4">
            <div className="h-16 w-16 bg-muted rounded-full flex items-center justify-center border border-border shadow-sm">
              <Map className="h-8 w-8 opacity-40 text-foreground" />
            </div>
            <p className="text-sm font-medium">Select origin and destination to preview</p>
          </div>
        )}
      </div>
    </div>
  );
}