import { NextRequest, NextResponse } from 'next/server';

const API = process.env.BACKEND_URL || 'http://localhost:3001';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const qs   = req.nextUrl.searchParams.toString();
  const res  = await fetch(`${API}/history${qs ? `?${qs}` : ''}`);
  const data = await res.json();
  return NextResponse.json(data, { status: res.status });
}
