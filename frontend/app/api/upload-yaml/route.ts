export const dynamic = 'force-dynamic';

const API = process.env.BACKEND_URL || 'http://localhost:3001';

export async function POST(request: Request) {
  const body        = await request.blob();
  const contentType = request.headers.get('content-type') ?? '';
  const res = await fetch(`${API}/upload-yaml`, {
    method:  'POST',
    body,
    headers: { 'content-type': contentType },
  });
  const data = await res.json();
  return Response.json(data, { status: res.status });
}
