import { Link } from "wouter";
import { Button } from "@/components/ui/button";
import { Navbar } from "@/components/shared/navbar";
import { ChevronRight, TrendingUp, ShieldCheck, Clock } from "lucide-react";

export default function LandingPage() {
  return (
    <div className="min-h-screen flex flex-col">
      <Navbar />
      
      <main className="flex-1">
        {/* Hero Section */}
        <section className="px-4 py-24 md:py-32 max-w-7xl mx-auto flex flex-col items-center text-center">
          <div className="inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold transition-colors focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2 border-transparent bg-secondary/10 text-secondary mb-8">
            <span className="flex h-2 w-2 rounded-full bg-primary mr-2"></span>
            Partner Program Open
          </div>
          
          <h1 className="text-5xl md:text-7xl font-display font-extrabold tracking-tight text-foreground max-w-4xl mb-6">
            Turn your idle fleet into <span className="text-primary relative whitespace-nowrap">
              active revenue
              <span className="absolute -bottom-2 left-0 right-0 h-3 bg-accent -z-10 rounded-full" />
            </span>
          </h1>
          
          <p className="text-xl text-muted-foreground max-w-2xl mb-10 leading-relaxed">
            List your cars, trucks, or equipment on VONZUU's network. You supply the vehicles, we handle the bookings, insurance verifications, and payments.
          </p>
          
          <div className="flex flex-col sm:flex-row gap-4 w-full sm:w-auto">
            <Button size="lg" className="h-14 px-8 text-lg rounded-full" asChild>
              <Link href="/apply">
                Apply Now <ChevronRight className="ml-2 w-5 h-5" />
              </Link>
            </Button>
            <Button size="lg" variant="outline" className="h-14 px-8 text-lg rounded-full border-2" asChild>
              <Link href="/sign-in">
                Partner Sign In
              </Link>
            </Button>
          </div>
        </section>

        {/* Benefits Section */}
        <section className="bg-secondary text-secondary-foreground py-24 px-4">
          <div className="max-w-7xl mx-auto">
            <div className="grid md:grid-cols-3 gap-12">
              <div className="flex flex-col items-start">
                <div className="w-14 h-14 rounded-2xl bg-primary/20 flex items-center justify-center text-primary mb-6">
                  <TrendingUp className="w-7 h-7" />
                </div>
                <h3 className="text-2xl font-bold font-display mb-4">Maximized Utilization</h3>
                <p className="text-secondary-foreground/80 leading-relaxed">
                  Don't let your assets sit in a lot. Reach thousands of daily renters on the VONZUU platform and increase your operational efficiency.
                </p>
              </div>
              
              <div className="flex flex-col items-start">
                <div className="w-14 h-14 rounded-2xl bg-primary/20 flex items-center justify-center text-primary mb-6">
                  <ShieldCheck className="w-7 h-7" />
                </div>
                <h3 className="text-2xl font-bold font-display mb-4">Trusted Rentals</h3>
                <p className="text-secondary-foreground/80 leading-relaxed">
                  Every renter is verified. We handle the friction of identity checks, deposits, and payment processing so you don't have to.
                </p>
              </div>
              
              <div className="flex flex-col items-start">
                <div className="w-14 h-14 rounded-2xl bg-primary/20 flex items-center justify-center text-primary mb-6">
                  <Clock className="w-7 h-7" />
                </div>
                <h3 className="text-2xl font-bold font-display mb-4">Real-time Control</h3>
                <p className="text-secondary-foreground/80 leading-relaxed">
                  Need a vehicle for your own operations? Use this portal to mark it out of service instantly. You maintain ultimate control.
                </p>
              </div>
            </div>
          </div>
        </section>
        
        {/* Simple How it Works */}
        <section className="py-24 px-4">
          <div className="max-w-4xl mx-auto text-center">
            <h2 className="text-4xl font-display font-bold mb-16">How it works</h2>
            
            <div className="flex flex-col md:flex-row gap-8 text-left relative">
              <div className="hidden md:block absolute top-1/2 left-0 right-0 h-1 bg-muted -translate-y-1/2 z-0" />
              
              {[
                { step: "01", title: "Apply", desc: "Submit your fleet details for our team to review." },
                { step: "02", title: "Onboard", desc: "We integrate your vehicles into our platform." },
                { step: "03", title: "Earn", desc: "Track bookings and payouts in your partner dashboard." }
              ].map((item, i) => (
                <div key={i} className="flex-1 bg-card border rounded-2xl p-8 relative z-10">
                  <div className="text-4xl font-display font-black text-primary/20 mb-4">{item.step}</div>
                  <h3 className="text-xl font-bold mb-2">{item.title}</h3>
                  <p className="text-muted-foreground">{item.desc}</p>
                </div>
              ))}
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t py-12 px-4 text-center text-muted-foreground">
        <p>© {new Date().getFullYear()} VONZUU Fleet Partners. All rights reserved.</p>
      </footer>
    </div>
  );
}
