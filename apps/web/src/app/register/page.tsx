import type { Metadata } from "next";
import { AuthPage } from "@/components/auth-page";

export const metadata: Metadata = { title: "Konto erstellen" };

export default function Page({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  return <AuthPage mode="register" searchParams={searchParams} />;
}
