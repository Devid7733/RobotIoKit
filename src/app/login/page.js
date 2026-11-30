import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import AuthForm from "@/components/storefront/AuthForm";
import { sanitizeCallbackUrl } from "@/lib/safeRedirect";

export default async function LoginPage({ searchParams }) {
  const session = await auth();
  const callbackUrl = sanitizeCallbackUrl(searchParams?.callbackUrl);

  if (session?.user) {
    redirect(session.user.role === "ADMIN" ? "/admin" : callbackUrl || "/");
  }

  return (
    <main className="min-h-screen">
      <AuthForm mode="login" callbackUrl={callbackUrl} />
    </main>
  );
}
