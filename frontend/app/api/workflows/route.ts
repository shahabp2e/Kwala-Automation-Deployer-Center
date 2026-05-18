import { NextResponse } from 'next/server';

const API = process.env.BACKEND_URL || 'http://localhost:3001';

export const dynamic = 'force-dynamic';

export async function GET() {
  const res  = await fetch(`${API}/workflows`);
  const data = await res.json();
  return NextResponse.json(data, { status: res.status });
}
