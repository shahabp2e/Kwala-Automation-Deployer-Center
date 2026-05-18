import { NextRequest, NextResponse } from 'next/server';

const API = process.env.BACKEND_URL || 'http://localhost:3001';

export async function GET(_req: NextRequest, { params }: { params: { id: string } }) {
  const res  = await fetch(`${API}/history/${params.id}`);
  const data = await res.json();
  return NextResponse.json(data, { status: res.status });
}
