import { SignIn, SignUp, useAuth } from "@clerk/react";
import { Link } from "react-router-dom";
import AuthStatus from "../components/AuthStatus";
import AuthBoundary from "../components/AuthBoundary";

export default function Login({ mode = "sign-in" }: { mode?: "sign-in" | "sign-up" }) {
    const { isLoaded } = useAuth();

    const content = !isLoaded ? <AuthStatus description="Please wait while the secure sign-in service loads." /> : (
        <main className="flex min-h-screen items-center justify-center bg-canvas p-4 text-ink">
            <div className="flex w-full max-w-md flex-col items-center gap-6">
                <Link to="/" className="inline-flex items-center gap-2 rounded-lg focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-brand" aria-label="SocialSync AI home">
                    <img src="/socialsync-logo.svg" alt="" className="size-6.5" />
                    <span className="text-2xl font-medium">SocialSync AI</span>
                </Link>
                {mode === "sign-up" ? (
                    <SignUp routing="path" path="/signup" signInUrl="/login" />
                ) : (
                    <SignIn routing="path" path="/login" signUpUrl="/signup" withSignUp={false} />
                )}
            </div>
        </main>
    );
    return <AuthBoundary>{content}</AuthBoundary>;
}
