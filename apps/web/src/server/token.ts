import { SignJWT, jwtVerify } from "jose";
import { authSecret } from "./env";

const key = () => new TextEncoder().encode(authSecret());

/** Kurzer Ausweis für genau eine Session. Das Plugin bekommt nur ihn, nie den Login. */
export const signRoomToken = (userId: string, sessionId: string) =>
  new SignJWT({ room: sessionId })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(userId)
    .setAudience("room")
    .setIssuedAt()
    .setExpirationTime("12h")
    .sign(key());

export async function verifyRoomToken(token: string): Promise<{ userId: string; sessionId: string } | null> {
  try {
    const { payload } = await jwtVerify(token, key(), { audience: "room", algorithms: ["HS256"] });
    return typeof payload.sub === "string" && typeof payload.room === "string"
      ? { userId: payload.sub, sessionId: payload.room }
      : null;
  } catch {
    return null;
  }
}
