import React, { useEffect, useState } from 'react';
import { useParams, useLocation } from 'wouter';
import { useGetMyRentals, getGetMyRentalsQueryKey, useEndRiderRide } from '@workspace/api-client-react';
import { useRider } from '@/lib/store';
import { Zap, MapPin, Clock, CheckCircle2, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useQueryClient } from '@tanstack/react-query';

export default function ActiveRide() {
  const { id } = useParams();
  const rideId = parseInt(id || '0', 10);
  const { riderName } = useRider();
  const [, setLocation] = useLocation();
  const queryClient = useQueryClient();

  const [elapsedSeconds, setElapsedSeconds] = useState(0);

  const params = { riderName: riderName || '' };
  const { data: rentalsData, isLoading } = useGetMyRentals(
    params,
    { query: { enabled: !!riderName, queryKey: getGetMyRentalsQueryKey(params) } }
  );

  const endRide = useEndRiderRide();

  const ride = rentalsData?.rides?.find((r) => r.id === rideId);

  useEffect(() => {
    if (!ride) return;
    
    let interval: ReturnType<typeof setInterval> | undefined;
    
    if (ride.status === 'in_progress') {
      const startMs = new Date(ride.startedAt).getTime();
      const updateTimer = () => {
        setElapsedSeconds(Math.floor((Date.now() - startMs) / 1000));
      };
      updateTimer();
      interval = setInterval(updateTimer, 1000);
    } else if (ride.durationSeconds) {
      setElapsedSeconds(ride.durationSeconds);
    }
    
    return () => {
      if (interval) clearInterval(interval);
    };
  }, [ride]);

  const handleEndRide = async () => {
    try {
      // Simulate grabbing user location for the end of the ride
      const endLat = 13.1950;
      const endLng = -61.2260;

      await endRide.mutateAsync({
        id: rideId,
        data: { endLat, endLng }
      });
      // Invalidate queries so the ride shows as completed and gets its fare
      queryClient.invalidateQueries({ queryKey: ['/api/rider/rentals'] });
    } catch (err) {
      console.error('Failed to end ride:', err);
    }
  };

  if (isLoading) {
    return (
      <div className="flex-1 flex items-center justify-center">
        <Loader2 className="w-12 h-12 animate-spin text-primary" />
      </div>
    );
  }

  if (!ride) {
    return (
      <div className="bg-destructive/10 border-4 border-destructive text-destructive p-8 rounded-xl text-center">
        <h2 className="font-display font-black text-2xl mb-2">Ride Not Found</h2>
        <Button onClick={() => setLocation('/')} variant="outline" className="mt-4">
          Back to Locker
        </Button>
      </div>
    );
  }

  const formatTime = (totalSeconds: number) => {
    const m = Math.floor(totalSeconds / 60);
    const s = totalSeconds % 60;
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  const isCompleted = ride.status === 'completed';

  return (
    <div className="max-w-md mx-auto w-full pt-4 sm:pt-8">
      <div className={`border-4 border-foreground rounded-2xl overflow-hidden locker-shadow-sm animate-in zoom-in-95 duration-500 bg-card`}>
        {/* Header */}
        <div className={`p-8 text-center border-b-4 border-foreground ${isCompleted ? 'bg-primary text-primary-foreground' : 'bg-accent text-foreground'}`}>
          <div className="inline-flex items-center justify-center w-20 h-20 bg-background text-foreground rounded-full border-4 border-foreground locker-shadow mb-6">
            {isCompleted ? <CheckCircle2 className="w-10 h-10" /> : <Zap className="w-10 h-10 fill-current" />}
          </div>
          <h1 className="font-display font-black text-4xl mb-2 tracking-tighter">
            {isCompleted ? 'Ride Complete' : 'Ride Active'}
          </h1>
          <p className="font-mono text-sm opacity-80 uppercase tracking-widest font-bold">
            Unit {ride.vehicleCode}
          </p>
        </div>

        {/* Body */}
        <div className="p-8 space-y-8">
          <div className="flex flex-col items-center">
            <span className="font-mono text-xs text-muted-foreground uppercase tracking-widest mb-2">
              {isCompleted ? 'Total Time' : 'Elapsed Time'}
            </span>
            <div className="text-6xl font-display font-black tracking-tighter">
              {formatTime(elapsedSeconds)}
            </div>
            {ride.status === 'in_progress' && (
              <div className="mt-2 flex items-center gap-2 text-xs font-bold text-destructive bg-destructive/10 px-3 py-1 rounded-full border-2 border-destructive/20">
                <div className="w-2 h-2 rounded-full bg-destructive animate-pulse" />
                BILLING ACTIVE
              </div>
            )}
          </div>

          <div className="bg-muted p-4 rounded-xl border-2 border-foreground/20 space-y-4">
            <div className="flex items-start gap-3">
              <MapPin className="w-5 h-5 text-muted-foreground shrink-0 mt-0.5" />
              <div>
                <div className="text-xs font-bold uppercase tracking-wider text-muted-foreground mb-1">Started At</div>
                <div className="font-mono text-sm">{new Date(ride.startedAt).toLocaleString()}</div>
              </div>
            </div>
            {isCompleted && ride.endedAt && (
              <div className="flex items-start gap-3 pt-4 border-t-2 border-foreground/10">
                <Clock className="w-5 h-5 text-muted-foreground shrink-0 mt-0.5" />
                <div>
                  <div className="text-xs font-bold uppercase tracking-wider text-muted-foreground mb-1">Ended At</div>
                  <div className="font-mono text-sm">{new Date(ride.endedAt).toLocaleString()}</div>
                </div>
              </div>
            )}
          </div>

          {isCompleted && ride.fare !== null && (
            <div className="bg-foreground text-background p-6 rounded-xl border-4 border-foreground locker-shadow-sm flex justify-between items-center transform rotate-1">
              <span className="font-bold uppercase tracking-wider text-sm">Total Fare</span>
              <span className="font-display font-black text-3xl">${ride.fare.toFixed(2)}</span>
            </div>
          )}

          {!isCompleted && (
            <Button 
              onClick={handleEndRide}
              disabled={endRide.isPending}
              className="w-full h-16 text-xl uppercase tracking-wider bg-destructive text-destructive-foreground hover:bg-destructive/90 locker-shadow hover:locker-shadow-hover"
            >
              {endRide.isPending ? <Loader2 className="w-6 h-6 animate-spin" /> : 'End Ride & Lock'}
            </Button>
          )}

          {isCompleted && (
            <Button 
              onClick={() => setLocation('/')}
              variant="outline"
              className="w-full h-14"
            >
              Back to Locker
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
