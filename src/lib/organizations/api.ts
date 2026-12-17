import { type NextRequest, NextResponse } from "next/server";
import { ZodError } from "zod";
import { auth } from "@/lib/auth";
import { OrganizationError } from "./index";

type Session = NonNullable<Awaited<ReturnType<typeof auth.api.getSession>>>;

/** Shared wrapper for workspace routes: requires a session and maps expected errors. */
export async function withSession(
  request: NextRequest,
  handler: (session: Session) => Promise<unknown>
): Promise<NextResponse> {
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    return NextResponse.json({ data: await handler(session) });
  } catch (error) {
    if (error instanceof OrganizationError) {
      return NextResponse.json(
        { error: error.message, code: error.code },
        { status: error.status }
      );
    }
    if (error instanceof ZodError || error instanceof SyntaxError) {
      return NextResponse.json({ error: "Invalid request", code: "invalid" }, { status: 400 });
    }
    console.error("[Organizations] Error:", error);
    return NextResponse.json({ error: "Request failed" }, { status: 500 });
  }
}
