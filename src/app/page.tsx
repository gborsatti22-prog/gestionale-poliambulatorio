import { redirect } from "next/navigation";
import { getSession } from "@/lib/session";
import AuthPortal from "@/components/AuthPortal";

export const instant = false;

export default async function HomePage() {
  const session = await getSession();
  if (session && session.twoFactorVerified) {
    redirect("/dashboard");
  }
  return <AuthPortal />;
}
