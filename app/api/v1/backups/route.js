import { NextResponse } from "next/server";
import { cookies } from "next/headers";

async function backendContext() {
  const backendBase = process.env.NEXT_PUBLIC_BACKEND_URL;
  if (!backendBase) {
    return {
      error: NextResponse.json(
        { error: "Backend URL not configured." },
        { status: 500 },
      ),
    };
  }

  const cookieStore = await cookies();
  const token = cookieStore.get("auth_token")?.value;
  if (!token) {
    return {
      error: NextResponse.json(
        { error: "Not authenticated. Please sign in." },
        { status: 401 },
      ),
    };
  }

  return { backendBase, token };
}

export async function GET() {
  const context = await backendContext();
  if (context.error) return context.error;

  try {
    const res = await fetch(new URL("/api/v1/backups", context.backendBase), {
      method: "GET",
      headers: {
        Accept: "application/json",
        Authorization: `Bearer ${context.token}`,
      },
      cache: "no-store",
    });
    const data = await res.json().catch(() => ({}));
    return NextResponse.json(data, { status: res.status });
  } catch {
    return NextResponse.json(
      { error: "Could not reach backend server." },
      { status: 502 },
    );
  }
}

export async function POST() {
  const context = await backendContext();
  if (context.error) return context.error;

  try {
    const res = await fetch(new URL("/api/v1/backups", context.backendBase), {
      method: "POST",
      headers: {
        Accept: "application/json",
        Authorization: `Bearer ${context.token}`,
      },
      cache: "no-store",
    });
    const data = await res.json().catch(() => ({}));
    return NextResponse.json(data, { status: res.status });
  } catch {
    return NextResponse.json(
      { error: "Could not reach backend server." },
      { status: 502 },
    );
  }
}
