import React, { useState } from 'react';
import { 
  useListTripSamples, 
  useRecordTripSample,
  TripSampleInputTripType,
  TravelMode,
  type Coordinate
} from '@workspace/api-client-react';
import { PlacePicker } from './PlacePicker';
import { formatDuration } from '@/lib/utils';
import { Database, Plus, RefreshCw, Box, Pizza, Car, Clock } from 'lucide-react';
import { useQueryClient } from '@tanstack/react-query';

export function RecentSamples() {
  const queryClient = useQueryClient();
  const { data: samples, isLoading, isError, refetch } = useListTripSamples({ limit: 10 });
  const recordMutation = useRecordTripSample();

  const [origin, setOrigin] = useState<Coordinate | null>(null);
  const [destination, setDestination] = useState<Coordinate | null>(null);
  const [mode, setMode] = useState<TravelMode>('driving');
  const [tripType, setTripType] = useState<TripSampleInputTripType>('ride');
  const [actualDuration, setActualDuration] = useState<string>('');

  const handleRecord = () => {
    if (!origin || !destination || !actualDuration) return;
    
    recordMutation.mutate({
      data: {
        origin,
        destination,
        mode,
        tripType,
        actualDurationSeconds: parseInt(actualDuration, 10),
        departureTime: new Date().toISOString(),
      }
    }, {
      onSuccess: () => {
        setOrigin(null);
        setDestination(null);
        setActualDuration('');
        queryClient.invalidateQueries({ queryKey: ['/api/routing/trip-samples'] });
      }
    });
  };

  const getTripIcon = (type: string) => {
    switch (type) {
      case 'food_delivery': return <Pizza className="h-4 w-4 text-orange-600 dark:text-orange-400" />;
      case 'package_delivery': return <Box className="h-4 w-4 text-blue-600 dark:text-blue-400" />;
      case 'ride': default: return <Car className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />;
    }
  };

  return (
    <div className="bg-card rounded-xl border border-border shadow-sm flex flex-col h-full overflow-hidden">
      <div className="p-5 border-b border-border bg-muted/40 flex justify-between items-center shrink-0">
        <div>
          <h2 className="text-lg font-semibold flex items-center gap-2">
            <Database className="h-5 w-5 text-primary" /> Traffic Learning
          </h2>
          <p className="text-xs text-muted-foreground mt-1">Observed times feed the heuristic</p>
        </div>
        <button 
          onClick={() => refetch()} 
          className="p-2 hover:bg-background rounded-md border border-transparent hover:border-border text-muted-foreground shadow-sm hover:text-foreground transition-all"
          title="Refresh samples"
        >
          <RefreshCw className={`h-4 w-4 ${isLoading ? 'animate-spin' : ''}`} />
        </button>
      </div>

      <div className="p-5 border-b border-border flex flex-col gap-4 bg-card shrink-0">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-1">Record New Sample</h3>
        <div className="space-y-4">
          <div className="space-y-4">
            <PlacePicker label="Origin" placeholder="e.g. Kingstown" value={origin} onChange={setOrigin} />
            <PlacePicker label="Destination" placeholder="e.g. Arnos Vale" value={destination} onChange={setDestination} />
          </div>
          
          <div className="grid grid-cols-2 gap-3 items-end pt-2 border-t border-border border-dashed mt-4">
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-muted-foreground">Type</label>
              <select 
                value={tripType} 
                onChange={(e) => setTripType(e.target.value as TripSampleInputTripType)}
                className="block w-full py-2 px-3 border border-input rounded-md leading-5 bg-background text-sm focus:outline-none focus:ring-1 focus:ring-ring focus:border-ring shadow-sm"
              >
                <option value="ride">Ride</option>
                <option value="food_delivery">Food Delivery</option>
                <option value="package_delivery">Package</option>
              </select>
            </div>
            
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-muted-foreground">Actual Time (sec)</label>
              <input 
                type="number" 
                min="1"
                value={actualDuration}
                onChange={(e) => setActualDuration(e.target.value)}
                className="block w-full py-2 px-3 border border-input rounded-md leading-5 bg-background text-sm focus:outline-none focus:ring-1 focus:ring-ring focus:border-ring shadow-sm"
                placeholder="e.g. 1800"
              />
            </div>
          </div>
          
          <button
            onClick={handleRecord}
            disabled={!origin || !destination || !actualDuration || recordMutation.isPending}
            className="w-full bg-secondary text-secondary-foreground border border-border shadow-sm px-4 py-2.5 rounded-lg font-medium text-sm disabled:opacity-50 flex items-center justify-center gap-2 transition-colors hover:bg-muted mt-2"
          >
            {recordMutation.isPending ? <RefreshCw className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
            Submit Trip
          </button>
        </div>
        {recordMutation.isError && (
          <p className="text-xs text-destructive mt-1 bg-destructive/10 p-2 rounded border border-destructive/20">{recordMutation.error?.message}</p>
        )}
      </div>

      <div className="flex-1 overflow-auto bg-muted/20 p-0">
        {isLoading && samples === undefined ? (
          <div className="p-8 text-center text-muted-foreground text-sm flex flex-col items-center justify-center h-full">
            <RefreshCw className="h-6 w-6 animate-spin mb-3 opacity-50 text-primary" />
            Loading samples...
          </div>
        ) : isError ? (
          <div className="p-5 m-4 text-sm text-destructive bg-destructive/10 border border-destructive/20 rounded-lg">Failed to load trip samples.</div>
        ) : samples?.length === 0 ? (
          <div className="p-8 text-center text-muted-foreground text-sm flex flex-col items-center justify-center h-full">
            <Database className="h-8 w-8 mb-3 opacity-20 text-foreground" />
            No trip samples recorded yet.
          </div>
        ) : (
          <div className="divide-y divide-border/60">
            {samples?.map(sample => {
              const diff = sample.estimatedDurationSecondsNoTraffic 
                ? sample.actualDurationSeconds - sample.estimatedDurationSecondsNoTraffic 
                : null;
              
              return (
                <div key={sample.id} className="p-5 hover:bg-card/80 transition-colors bg-card/40">
                  <div className="flex items-center justify-between mb-3">
                    <div className="flex items-center gap-2 text-sm font-medium text-foreground">
                      <span className="p-1.5 bg-background border border-border rounded-md shadow-sm">
                        {getTripIcon(sample.tripType)}
                      </span>
                      <span className="capitalize">{sample.tripType.replace('_', ' ')}</span>
                      <span className="text-muted-foreground/60 font-normal">&bull;</span>
                      <span className="text-muted-foreground font-normal capitalize">{sample.mode}</span>
                    </div>
                    <span className="text-xs text-muted-foreground whitespace-nowrap bg-muted px-2 py-1 rounded border border-border/50" title={sample.createdAt}>
                      {new Date(sample.createdAt).toLocaleDateString()}
                    </span>
                  </div>
                  
                  <div className="grid grid-cols-2 gap-4 mt-4 bg-muted/50 p-3 rounded-lg border border-border/50">
                    <div className="text-xs space-y-1.5">
                      <p className="text-muted-foreground font-medium uppercase tracking-wide text-[10px]">Origin</p>
                      <p className="font-mono text-[11px] text-foreground">{sample.origin.lat.toFixed(4)}, {sample.origin.lng.toFixed(4)}</p>
                    </div>
                    <div className="text-xs space-y-1.5">
                      <p className="text-muted-foreground font-medium uppercase tracking-wide text-[10px]">Destination</p>
                      <p className="font-mono text-[11px] text-foreground">{sample.destination.lat.toFixed(4)}, {sample.destination.lng.toFixed(4)}</p>
                    </div>
                  </div>

                  <div className="mt-4 flex flex-col gap-2 text-sm">
                    <div className="flex items-center justify-between bg-background border border-border rounded-md px-3 py-2.5 shadow-sm">
                      <div className="flex items-center gap-2">
                        <Clock className="h-4 w-4 text-primary" />
                        <span className="font-semibold text-foreground">{formatDuration(sample.actualDurationSeconds)}</span>
                        <span className="text-xs text-muted-foreground">actual time</span>
                      </div>
                    </div>
                    
                    {sample.estimatedDurationSecondsNoTraffic && diff !== null && (
                      <div className="flex items-center justify-between px-3 py-1.5">
                        <div className="flex items-center gap-2">
                          <span className="text-muted-foreground line-through opacity-70 text-sm">
                            {formatDuration(sample.estimatedDurationSecondsNoTraffic)}
                          </span>
                          <span className="text-xs text-muted-foreground">estimate</span>
                        </div>
                        
                        <span className={`text-xs font-medium px-2 py-1 rounded-md shadow-sm border ${
                          diff > 0 ? 'bg-orange-50 text-orange-700 border-orange-200 dark:bg-orange-950/30 dark:text-orange-400 dark:border-orange-900/50' : 
                          diff < 0 ? 'bg-green-50 text-green-700 border-green-200 dark:bg-green-950/30 dark:text-green-400 dark:border-green-900/50' :
                          'bg-muted text-muted-foreground border-border'
                        }`}>
                          {diff > 0 ? '+' : ''}{formatDuration(Math.abs(diff))} {diff > 0 ? 'slower' : 'faster'}
                        </span>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}