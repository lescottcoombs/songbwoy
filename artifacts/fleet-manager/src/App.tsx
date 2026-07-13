import { useEffect, useRef } from "react";
import { ClerkProvider, SignIn, SignUp, Show, useClerk } from '@clerk/react';
import { publishableKeyFromHost } from '@clerk/react/internal';
import { shadcn } from '@clerk/themes';
import { Switch, Route, useLocation, Router as WouterRouter } from 'wouter';
import { QueryClient, QueryClientProvider, useQueryClient } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/sonner";

import { HomeRedirect, ProtectedRoute, MainRouter } from "./router";
import { OrgProvider } from "@/contexts/org-context";

const queryClient = new QueryClient();

// REQUIRED — copy verbatim.
const clerkPubKey = publishableKeyFromHost(
  window.location.hostname,
  import.meta.env.VITE_CLERK_PUBLISHABLE_KEY,
);

// REQUIRED — copy verbatim.
const clerkProxyUrl = import.meta.env.VITE_CLERK_PROXY_URL;

const basePath = import.meta.env.BASE_URL.replace(/\/$/, "");

function stripBase(path: string): string {
  return basePath && path.startsWith(basePath)
    ? path.slice(basePath.length) || "/"
    : path;
}

if (!clerkPubKey) {
  throw new Error('Missing VITE_CLERK_PUBLISHABLE_KEY in .env file');
}

const clerkAppearance = {
  theme: shadcn,
  cssLayerName: "clerk",
  options: {
    logoPlacement: "inside" as const,
    logoLinkUrl: basePath || "/",
    logoImageUrl: `${window.location.origin}${basePath}/logo.svg`,
  },
  variables: {
    colorPrimary: "hsl(162 100% 43%)",
    colorForeground: "hsl(224 40% 12%)",
    colorMutedForeground: "hsl(220 10% 45%)",
    colorDanger: "hsl(350 85% 55%)",
    colorBackground: "hsl(0 0% 100%)",
    colorInput: "hsl(0 0% 100%)",
    colorInputForeground: "hsl(224 40% 12%)",
    colorNeutral: "hsl(220 15% 90%)",
    fontFamily: "'Outfit', sans-serif",
    borderRadius: "0.35rem",
  },
  elements: {
    rootBox: "w-full flex justify-center",
    cardBox: "bg-white rounded-xl shadow-lg border w-[440px] max-w-full overflow-hidden",
    card: "!shadow-none !border-0 !bg-transparent !rounded-none",
    footer: "!shadow-none !border-0 !bg-transparent !rounded-none",
    headerTitle: "text-2xl font-bold tracking-tight text-[hsl(224,40%,12%)]",
    headerSubtitle: "text-[hsl(220,10%,45%)]",
    socialButtonsBlockButtonText: "font-medium text-[hsl(224,40%,12%)]",
    formFieldLabel: "font-medium text-[hsl(224,40%,12%)]",
    footerActionLink: "font-medium text-[hsl(13,100%,55%)] hover:underline",
    footerActionText: "text-[hsl(220,10%,45%)]",
    dividerText: "text-[hsl(220,10%,45%)] text-xs uppercase tracking-wider",
    identityPreviewEditButton: "text-[hsl(13,100%,55%)] hover:underline",
    formFieldSuccessText: "text-[hsl(160,85%,40%)]",
    alertText: "text-[hsl(350,85%,55%)]",
    logoBox: "mb-2 h-12 flex justify-center",
    logoImage: "h-12 w-auto object-contain",
    socialButtonsBlockButton: "border-[hsl(220,15%,90%)] hover:bg-[hsl(220,30%,95%)] transition-colors",
    formButtonPrimary: "bg-[hsl(13,100%,55%)] text-white hover:bg-[hsl(13,100%,50%)] transition-colors font-semibold shadow-sm",
    formFieldInput: "border-[hsl(220,15%,90%)] focus:ring-[hsl(13,100%,55%)]",
    footerAction: "justify-center",
    dividerLine: "bg-[hsl(220,15%,90%)]",
    alert: "bg-[hsl(350,85%,55%)]/10 border-[hsl(350,85%,55%)]/20",
    otpCodeFieldInput: "border-[hsl(220,15%,90%)] focus:ring-[hsl(13,100%,55%)]",
    formFieldRow: "space-y-1",
    main: "gap-6",
  },
};

function SignInPage() {
  return (
    <div className="flex min-h-[100dvh] items-center justify-center bg-[hsl(220,20%,98%)] px-4 py-12"
         style={{ backgroundImage: 'radial-gradient(#000 1px, transparent 1px)', backgroundSize: '30px 30px', backgroundPosition: 'center', opacity: 0.9 }}>
      <SignIn routing="path" path={`${basePath}/sign-in`} signUpUrl={`${basePath}/sign-up`} />
    </div>
  );
}

function SignUpPage() {
  return (
    <div className="flex min-h-[100dvh] items-center justify-center bg-[hsl(220,20%,98%)] px-4 py-12"
         style={{ backgroundImage: 'radial-gradient(#000 1px, transparent 1px)', backgroundSize: '30px 30px', backgroundPosition: 'center', opacity: 0.9 }}>
      <SignUp routing="path" path={`${basePath}/sign-up`} signInUrl={`${basePath}/sign-in`} />
    </div>
  );
}

function ClerkQueryClientCacheInvalidator() {
  const { addListener } = useClerk();
  const queryClient = useQueryClient();
  const prevUserIdRef = useRef<string | null | undefined>(undefined);

  useEffect(() => {
    const unsubscribe = addListener(({ user }) => {
      const userId = user?.id ?? null;
      if (
        prevUserIdRef.current !== undefined &&
        prevUserIdRef.current !== userId
      ) {
        queryClient.clear();
      }
      prevUserIdRef.current = userId;
    });
    return unsubscribe;
  }, [addListener, queryClient]);

  return null;
}

function ClerkProviderWithRoutes() {
  const [, setLocation] = useLocation();

  return (
    <ClerkProvider
      publishableKey={clerkPubKey}
      proxyUrl={clerkProxyUrl}
      appearance={clerkAppearance}
      signInUrl={`${basePath}/sign-in`}
      signUpUrl={`${basePath}/sign-up`}
      localization={{
        signIn: {
          start: {
            title: "Fleet Ops Login",
            subtitle: "Authorized personnel only",
          },
        },
        signUp: {
          start: {
            title: "Join Fleet Ops",
            subtitle: "Create an operator account",
          },
        },
      }}
      routerPush={(to) => setLocation(stripBase(to))}
      routerReplace={(to) => setLocation(stripBase(to), { replace: true })}
    >
      <QueryClientProvider client={queryClient}>
        <ClerkQueryClientCacheInvalidator />
        <OrgProvider>
          <Switch>
            <Route path="/sign-in/*?" component={SignInPage} />
            <Route path="/sign-up/*?" component={SignUpPage} />
            <Route path="/*" component={MainRouter} />
          </Switch>
        </OrgProvider>
      </QueryClientProvider>
    </ClerkProvider>
  );
}

export default function App() {
  return (
    <WouterRouter base={basePath}>
      <ClerkProviderWithRoutes />
      <Toaster />
    </WouterRouter>
  );
}
