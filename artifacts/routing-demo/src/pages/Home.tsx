import React from 'react';
import { RoutePlanner } from '@/components/RoutePlanner';
import { RecentSamples } from '@/components/RecentSamples';
import { CoverageSummary } from '@/components/CoverageSummary';
import { Server } from 'lucide-react';

export default function Home() {
  return (
    <div className="min-h-screen w-full flex flex-col bg-muted/10 font-sans text-foreground">
      {/* Header */}
      <header className="bg-primary text-primary-foreground pt-12 pb-10 px-4 sm:px-6 lg:px-8 border-b border-primary-foreground/10 shadow-sm relative overflow-hidden">
        {/* Subtle background decoration */}
        <div className="absolute inset-0 opacity-10 pointer-events-none" style={{ backgroundImage: 'radial-gradient(circle at 2px 2px, white 1px, transparent 0)', backgroundSize: '24px 24px' }}></div>
        <div className="container mx-auto relative z-10">
          <div className="flex items-center gap-4 mb-5">
            <div className="h-12 w-12 bg-primary-foreground/10 rounded-xl flex items-center justify-center border border-primary-foreground/20 shadow-inner backdrop-blur-sm">
              <Server className="h-6 w-6 text-primary-foreground" />
            </div>
            <div>
              <h1 className="text-3xl font-bold tracking-tight">Caribbean Routing API</h1>
              <p className="text-primary-foreground/70 text-sm font-medium mt-1">Platform Engineering Showcase</p>
            </div>
          </div>
          <p className="text-lg text-primary-foreground/80 max-w-3xl leading-relaxed">
            Offline OpenStreetMap-based routing across Caribbean territories, launched one at a time
            as the platform expands. No Google Maps dependency. Every territory's network is cached
            and served locally with traffic heuristics.
          </p>
        </div>
      </header>

      <CoverageSummary />

      {/* Main Content */}
      <main className="flex-1 container mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-8 lg:h-[780px] xl:h-[750px]">
          {/* Left Column: Route Planner */}
          <div className="xl:col-span-8 h-[750px] xl:h-full">
            <RoutePlanner />
          </div>

          {/* Right Column: Trip Samples */}
          <div className="xl:col-span-4 h-[750px] xl:h-full">
            <RecentSamples />
          </div>
        </div>
      </main>

      <footer className="py-8 border-t border-border text-center text-sm text-muted-foreground bg-card mt-auto">
        <div className="container mx-auto">
          Technical showcase — offline routing and distance matrix computation API
        </div>
      </footer>
    </div>
  );
}