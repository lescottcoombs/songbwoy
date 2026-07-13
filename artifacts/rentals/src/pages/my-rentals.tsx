import React from 'react';
import { useRider } from '@/lib/store';
import { useGetMyRentals, getGetMyRentalsQueryKey, useCancelRiderBooking, type Ride, type Booking } from '@workspace/api-client-react';
import { Loader2, Calendar, Clock, MapPin, ChevronRight, XCircle, Zap } from 'lucide-react';
import { useLocation } from 'wouter';
import { Button } from '@/components/ui/button';
import { useQueryClient } from '@tanstack/react-query';

export default function MyRentals() {
  const { riderName } = useRider();
  const [, setLocation] = useLocation();
  const queryClient = useQueryClient();

  const params = { riderName: riderName || '' };
  const { data, isLoading } = useGetMyRentals(
    params,
    { query: { enabled: !!riderName, queryKey: getGetMyRentalsQueryKey(params) } }
  );

  const cancelBooking = useCancelRiderBooking();

  const handleCancelBooking = async (id: number) => {
    if (!confirm('Cancel this reservation?')) return;
    try {
      await cancelBooking.mutateAsync({ id });
      queryClient.invalidateQueries({ queryKey: getGetMyRentalsQueryKey(params) });
    } catch (err) {
      console.error('Failed to cancel:', err);
    }
  };

  if (isLoading) {
    return (
      <div className="flex-1 flex items-center justify-center">
        <Loader2 className="w-12 h-12 animate-spin text-primary" />
      </div>
    );
  }

  const rides = data?.rides || [];
  const bookings = data?.bookings || [];

  const activeRides = rides.filter(r => r.status === 'in_progress');
  const pastRides = rides.filter(r => r.status !== 'in_progress');
  
  const upcomingBookings = bookings.filter(b => b.status === 'reserved');
  const pastBookings = bookings.filter(b => b.status !== 'reserved');

  const isEmpty = rides.length === 0 && bookings.length === 0;

  if (isEmpty) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center text-center max-w-sm mx-auto">
        <div className="w-24 h-24 bg-muted rounded-full flex items-center justify-center border-4 border-foreground border-dashed mb-6">
          <Clock className="w-10 h-10 text-muted-foreground" />
        </div>
        <h2 className="font-display font-black text-3xl mb-3">No History Yet</h2>
        <p className="text-muted-foreground font-mono text-sm mb-8">
          You haven't rented any vehicles yet. Head to the locker to find your ride.
        </p>
        <Button onClick={() => setLocation('/')} className="w-full text-lg h-14">
          Browse Fleet
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-12 max-w-3xl mx-auto w-full">
      
      {/* Active Items Section */}
      {(activeRides.length > 0 || upcomingBookings.length > 0) && (
        <section>
          <h2 className="font-display font-black text-2xl uppercase tracking-tight mb-4 flex items-center gap-2 text-primary">
            <div className="w-3 h-3 bg-primary rounded-full animate-pulse" />
            Active & Upcoming
          </h2>
          <div className="space-y-4">
            {activeRides.map(ride => (
              <div 
                key={ride.id}
                onClick={() => setLocation(`/ride/${ride.id}`)}
                className="bg-accent text-accent-foreground border-4 border-foreground p-6 rounded-xl locker-shadow cursor-pointer hover:translate-x-1 hover:-translate-y-1 transition-transform group"
              >
                <div className="flex justify-between items-start mb-4">
                  <div>
                    <span className="bg-background text-foreground text-xs font-bold px-2 py-1 border-2 border-foreground rounded-md uppercase tracking-wider mb-2 inline-block">Active Ride</span>
                    <h3 className="font-display font-black text-3xl tracking-tighter">{ride.vehicleCode}</h3>
                  </div>
                  <ChevronRight className="w-8 h-8 group-hover:translate-x-1 transition-transform" />
                </div>
                <div className="font-mono text-sm font-bold opacity-80 flex items-center gap-2">
                  <Clock className="w-4 h-4" />
                  Started {new Date(ride.startedAt).toLocaleTimeString()}
                </div>
              </div>
            ))}

            {upcomingBookings.map(booking => (
              <div 
                key={booking.id}
                className="bg-secondary text-secondary-foreground border-4 border-foreground p-6 rounded-xl locker-shadow"
              >
                <div className="flex justify-between items-start mb-4">
                  <div>
                    <span className="bg-background text-foreground text-xs font-bold px-2 py-1 border-2 border-foreground rounded-md uppercase tracking-wider mb-2 inline-block">Reserved</span>
                    <h3 className="font-display font-black text-3xl tracking-tighter">{booking.vehicleCode}</h3>
                  </div>
                  <Button 
                    variant="destructive" 
                    size="sm"
                    className="border-2 border-foreground locker-shadow-sm h-10 px-4"
                    onClick={() => handleCancelBooking(booking.id)}
                    disabled={cancelBooking.isPending}
                  >
                    Cancel
                  </Button>
                </div>
                <div className="grid grid-cols-2 gap-4 font-mono text-sm font-bold bg-background text-foreground p-4 rounded-xl border-2 border-foreground">
                  <div>
                    <span className="text-muted-foreground block text-xs mb-1">Start At</span>
                    {new Date(booking.startAt).toLocaleString()}
                  </div>
                  <div>
                    <span className="text-muted-foreground block text-xs mb-1">Rate</span>
                    ${booking.rate}/{booking.rateType}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Past Items Section */}
      {(pastRides.length > 0 || pastBookings.length > 0) && (
        <section>
          <h2 className="font-display font-black text-2xl uppercase tracking-tight mb-4 text-foreground">
            Past Rentals
          </h2>
          <div className="space-y-4">
            {/* Mix past rides and bookings, sort by date descending */}
            {[
              ...pastRides.map(r => ({ ...r, type: 'ride' as const, date: r.startedAt })),
              ...pastBookings.map(b => ({ ...b, type: 'booking' as const, date: b.startAt }))
            ]
              .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
              .map(item => {
                if (item.type === 'ride') {
                  const r = item as Ride & { type: 'ride' };
                  return (
                    <div key={`r-${r.id}`} className="bg-card border-2 border-foreground p-4 rounded-xl locker-shadow-sm flex items-center justify-between">
                      <div className="flex items-center gap-4">
                        <div className="w-12 h-12 bg-muted rounded-full flex items-center justify-center border-2 border-foreground">
                          <Zap className="w-6 h-6 text-foreground" />
                        </div>
                        <div>
                          <h4 className="font-bold text-lg leading-none mb-1">{r.vehicleCode}</h4>
                          <p className="font-mono text-xs text-muted-foreground">{new Date(r.startedAt).toLocaleDateString()}</p>
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="font-display font-bold text-xl">{r.fare !== null ? `$${r.fare.toFixed(2)}` : '-'}</div>
                        <div className="font-mono text-xs text-muted-foreground uppercase">{r.status}</div>
                      </div>
                    </div>
                  );
                } else {
                  const b = item as Booking & { type: 'booking' };
                  return (
                    <div key={`b-${b.id}`} className="bg-card border-2 border-foreground p-4 rounded-xl locker-shadow-sm flex items-center justify-between opacity-80">
                      <div className="flex items-center gap-4">
                        <div className="w-12 h-12 bg-muted rounded-full flex items-center justify-center border-2 border-foreground">
                          <Calendar className="w-6 h-6 text-foreground" />
                        </div>
                        <div>
                          <h4 className="font-bold text-lg leading-none mb-1">{b.vehicleCode}</h4>
                          <p className="font-mono text-xs text-muted-foreground">{new Date(b.startAt).toLocaleDateString()}</p>
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="font-display font-bold text-xl">{b.totalCost !== null ? `$${b.totalCost.toFixed(2)}` : '-'}</div>
                        <div className="font-mono text-xs text-muted-foreground uppercase">{b.status}</div>
                      </div>
                    </div>
                  );
                }
              })}
          </div>
        </section>
      )}

    </div>
  );
}
