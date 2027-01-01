import { Wordmark } from "@flickmates/shared/react";
import Link from "next/link";

export function Logo() {
  return (
    <Link href="/" className="block w-fit shrink-0">
      <Wordmark className="h-10 w-auto text-white" />
    </Link>
  );
}
