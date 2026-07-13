import * as React from "react"
import { Link, useLocation } from "wouter"
import { Logo } from "./logo"
import { useClerk, useUser } from "@clerk/react"
import { Button } from "@/components/ui/button"

export function Navbar() {
  const { user } = useUser()
  const { signOut } = useClerk()
  const [location] = useLocation()

  return (
    <header className="sticky top-0 z-50 w-full border-b bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60">
      <div className="container mx-auto px-4 h-16 flex items-center justify-between">
        <Link href="/">
          <Logo />
        </Link>
        
        <div className="flex items-center gap-4">
          {!user ? (
            <>
              <Button variant="ghost" asChild>
                <Link href="/sign-in">Sign In</Link>
              </Button>
              <Button asChild>
                <Link href="/apply">Apply to Partner</Link>
              </Button>
            </>
          ) : (
            <>
              <nav className="flex items-center gap-6 text-sm font-medium mr-4">
                <Link 
                  href="/dashboard" 
                  className={`transition-colors hover:text-foreground/80 ${location === "/dashboard" ? "text-foreground" : "text-foreground/60"}`}
                >
                  Dashboard
                </Link>
                <Link 
                  href="/dashboard/vehicles" 
                  className={`transition-colors hover:text-foreground/80 ${location === "/dashboard/vehicles" ? "text-foreground" : "text-foreground/60"}`}
                >
                  Vehicles
                </Link>
                <Link 
                  href="/dashboard/notifications" 
                  className={`transition-colors hover:text-foreground/80 ${location === "/dashboard/notifications" ? "text-foreground" : "text-foreground/60"}`}
                >
                  Notifications
                </Link>
              </nav>
              <Button variant="outline" size="sm" onClick={() => signOut()}>
                Sign Out
              </Button>
            </>
          )}
        </div>
      </div>
    </header>
  )
}
