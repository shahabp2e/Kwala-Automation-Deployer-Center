export const dynamic = 'force-dynamic';

const API = process.env.BACKEND_URL || 'http://localhost:3001';

export async function GET(_request: Request, { params }: { params: { filename: string } }) {
  const res = await fetch(`${API}/workflows/${encodeURIComponent(params.filename)}/yaml`);
  if (!res.ok) return Response.json({ error: 'Not found' }, { status: 404 });
  const text = await res.text();
  return new Response(text, { headers: { 'Content-Type': 'text/plain' } });
}
