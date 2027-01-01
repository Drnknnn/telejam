import { readAvatar } from "@/server/avatars";

/** Profilbilder. Unter einer Adresse liegt immer dasselbe Bild, der Browser muss es also nur einmal laden. */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const avatar = await readAvatar((await params).id);
  if (!avatar) return new Response(null, { status: 404 });
  return new Response(new Uint8Array(avatar.data), {
    headers: {
      "Content-Type": avatar.type,
      "Cache-Control": "private, max-age=604800, immutable",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
