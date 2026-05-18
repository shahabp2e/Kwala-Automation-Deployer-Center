export const dynamic = 'force-dynamic';

const API = process.env.BACKEND_URL || 'http://localhost:3001';

export async function DELETE(_request: Request, { params }: { params: { filename: string } }) {
  const res  = await fetch(`${API}/workflows/${encodeURIComponent(params.filename)}`, { method: 'DELETE' });
  const data = await res.json();
  return Response.json(data, { status: res.status });
}
