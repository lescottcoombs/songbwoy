import { SignIn, SignUp } from "@clerk/react";

export function SignInPage() {
  return (
    <div className="flex min-h-[100dvh] items-center justify-center bg-muted/30 px-4 py-12">
      <SignIn 
        routing="path" 
        path="/sign-in" 
        signUpUrl="/sign-up" 
        forceRedirectUrl="/dashboard"
      />
    </div>
  );
}

export function SignUpPage() {
  return (
    <div className="flex min-h-[100dvh] items-center justify-center bg-muted/30 px-4 py-12">
      <SignUp 
        routing="path" 
        path="/sign-up" 
        signInUrl="/sign-in" 
        forceRedirectUrl="/dashboard"
      />
    </div>
  );
}
