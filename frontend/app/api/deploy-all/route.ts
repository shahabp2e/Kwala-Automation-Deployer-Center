import { NextResponse } from 'next/server';

const API = process.env.BACKEND_URL || 'http://localhost:3001';

export async function POST() {
  const res  = await fetch(`${API}/deploy-all`, { method: 'POST' });
  const data = await res.json();
  return NextResponse.json(data, { status: res.status });
}
