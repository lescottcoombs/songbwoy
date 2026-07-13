import { Show } from "@clerk/react";
import { Link } from "wouter";
import { CarFront, ArrowRight } from "lucide-react";
import { BRAND } from "@/lib/constants";
import { Button } from "@/components/ui/button";

export default function LandingPage() {
  return (
    <div className="min-h-screen bg-white flex flex-col">
      <header className="flex items-center justify-between px-6 py-4 border-b">
        <div className="flex items-center gap-2 font-bold text-xl tracking-tight text-gray-900">
          <div className="w-8 h-8 rounded bg-primary flex items-center justify-center text-white">
            <CarFront size={20} />
          </div>
          {BRAND.fullName}
        </div>
        
        <div className="flex items-center gap-4">
          <Show when="signed-out">
            <Link href="/sign-in" className="text-sm font-medium hover:text-primary transition-colors">
              Sign In
            </Link>
            <Link href="/sign-up" className="inline-flex items-center justify-center rounded-md text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring bg-primary text-primary-foreground hover:bg-primary/90 h-9 px-4 py-2">
              Sign Up
            </Link>
          </Show>
          <Show when="signed-in">
            <Link href="/dashboard" className="inline-flex items-center justify-center rounded-md text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring bg-primary text-primary-foreground hover:bg-primary/90 h-9 px-4 py-2 gap-2">
              Go to Console <ArrowRight size={16} />
            </Link>
          </Show>
        </div>
      </header>

      <main className="flex-1 flex flex-col items-center justify-center p-6 text-center">
        <div className="max-w-3xl space-y-8">
          <div className="inline-block px-3 py-1 rounded-full bg-orange-100 text-orange-800 text-sm font-semibold tracking-wide uppercase">
            Internal Operations Only
          </div>
          <h1 className="text-5xl md:text-7xl font-extrabold tracking-tight text-gray-900 leading-tight">
            Command Center for <span className="text-primary">{BRAND.name}</span>
          </h1>
          <p className="text-xl text-gray-600 max-w-2xl mx-auto">
            Real-time fleet tracking, maintenance workflows, and zone management for the Kingstown micomobility network.
          </p>
          <div className="flex items-center justify-center gap-4 pt-4">
            <Show when="signed-out">
              <Link href="/sign-in" className="inline-flex items-center justify-center rounded-md text-base font-medium transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring bg-primary text-primary-foreground hover:bg-primary/90 h-12 px-8 py-3 gap-2">
                Staff Sign In <ArrowRight size={18} />
              </Link>
            </Show>
            <Show when="signed-in">
              <Link href="/dashboard" className="inline-flex items-center justify-center rounded-md text-base font-medium transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring bg-primary text-primary-foreground hover:bg-primary/90 h-12 px-8 py-3 gap-2">
                Open Console <ArrowRight size={18} />
              </Link>
            </Show>
          </div>
        </div>
      </main>
      
      <footer className="py-6 text-center text-gray-500 text-sm border-t">
        &copy; {new Date().getFullYear()} {BRAND.fullName}. Authorized personnel only.
      </footer>
    </div>
  );
}
