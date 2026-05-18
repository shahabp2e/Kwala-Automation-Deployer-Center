import { NextRequest, NextResponse } from 'next/server';

import { BACKEND_URL as API } from '@/lib/config';

export async function GET(_req: NextRequest, { params }: { params: { id: string } }) {
  const res  = await fetch(`${API}/history/${params.id}`, { cache: 'no-store' });
  const data = await res.json();
  return NextResponse.json(data, { status: res.status });
}
