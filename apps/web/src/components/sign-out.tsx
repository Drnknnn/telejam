"use client";

import { useClerk } from "@clerk/nextjs";
import { LogOut } from "lucide-react";
import { useRouter } from "next/navigation";
import { authClient } from "@/lib/auth-client";

type Props = { className: string };

const Button = ({ className, onClick }: Props & { onClick: () => void }) => (
  <button type="button" className={className} onClick={onClick}>
    <LogOut className="size-4 text-muted" /> Abmelden
  </button>
);

export function SignOut({ className }: Props) {
  const router = useRouter();
  return (
    <Button
      className={className}
      onClick={async () => {
        await authClient.signOut();
        router.push("/");
        router.refresh();
      }}
    />
  );
}

export function ClerkSignOut({ className }: Props) {
  const { signOut } = useClerk();
  return <Button className={className} onClick={() => void signOut({ redirectUrl: "/" })} />;
}
