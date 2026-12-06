import { Suspense } from "react";
import { LoginForm } from "./LoginForm";
export default function LoginPage() {
  return (
    <div className="flex min-h-screen items-center justify-center p-4">
      <Suspense><LoginForm /></Suspense>
    </div>
  );
}
