import type { Provider } from "@flickmates/shared";
import { Avatar } from "@flickmates/shared/react";
import { ProviderLogo } from "./provider-logo";

interface Props {
  host: { name: string; color: string; image: string | null };
  size: number;
  /** Dienst der Session, um die es gerade geht */
  provider?: Provider;
}

/** Profilbild mit dem Streamingdienst als kleinem Icon am Rand. */
export function HostAvatar({ host, size, provider }: Props) {
  return (
    <span className="relative block shrink-0">
      <Avatar {...host} size={size} />
      {provider && (
        <span className="absolute -right-1 -bottom-1 flex">
          <ProviderLogo provider={provider} size={Math.round(size * 0.5)} />
        </span>
      )}
    </span>
  );
}
