import { NextResponse } from "next/server";
import { cookies } from "next/headers";

export async function GET(_req, { params }) {
  const backendBase = process.env.NEXT_PUBLIC_BACKEND_URL;
  if (!backendBase) {
    return NextResponse.json(
      { error: "Backend URL not configured." },
      { status: 500 },
    );
  }

  const cookieStore = await cookies();
  const token = cookieStore.get("auth_token")?.value;
  if (!token) {
    return NextResponse.json(
      { error: "Not authenticated. Please sign in." },
      { status: 401 },
    );
  }

  const { filename } = await params;
  if (!filename) {
    return NextResponse.json({ error: "Backup filename is required." }, { status: 400 });
  }

  try {
    const res = await fetch(
      new URL(`/api/v1/backups/${encodeURIComponent(filename)}`, backendBase),
      {
        method: "GET",
        headers: {
          Accept: "application/gzip",
          Authorization: `Bearer ${token}`,
        },
        cache: "no-store",
      },
    );

    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      return NextResponse.json(data, { status: res.status });
    }

    const headers = new Headers();
    headers.set("Content-Type", res.headers.get("content-type") || "application/gzip");
    const disposition = res.headers.get("content-disposition");
    if (disposition) headers.set("Content-Disposition", disposition);

    return new NextResponse(res.body, { status: 200, headers });
  } catch {
    return NextResponse.json(
      { error: "Could not reach backend server." },
      { status: 502 },
    );
  }
}
