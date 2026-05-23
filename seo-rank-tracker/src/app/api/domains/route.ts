import { NextResponse } from 'next/server';
import jwt from 'jsonwebtoken';
import { isDemoMode, DEMO_DOMAINS } from '@/lib/mock';
import { verifyToken } from '@/lib/auth';

const JWT_SECRET = process.env.JWT_SECRET || 'demo_secret_key_change_in_production';

// In-memory store for demo mode (resets on cold start, fine for preview)
let demoDomains = [...DEMO_DOMAINS];
let demoNextId = 10;

function verifyDemoToken(request: Request) {
  try {
    const auth = request.headers.get('authorization');
    if (!auth?.startsWith('Bearer ')) return null;
    return jwt.verify(auth.split(' ')[1], JWT_SECRET) as { userId: number; email: string };
  } catch { return null; }
}

export async function GET(request: Request) {
  if (isDemoMode()) {
    const user = verifyDemoToken(request);
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    return NextResponse.json({ domains: demoDomains.filter(d => d.user_id === user.userId) });
  }
  const user = await verifyToken(request);
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const pool = (await import('@/lib/db')).default;
  const [rows] = await pool.execute('SELECT * FROM domains WHERE user_id = ? ORDER BY created_at DESC', [user.userId]);
  return NextResponse.json({ domains: rows });
}

export async function POST(request: Request) {
  if (isDemoMode()) {
    const user = verifyDemoToken(request);
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    const { domain_url } = await request.json();
    const clean = domain_url.trim().replace(/^https?:\/\//i, '').replace(/\/+$/, '');
    demoDomains.push({ id: ++demoNextId, user_id: user.userId, domain_url: clean, created_at: new Date().toISOString() });
    return NextResponse.json({ success: true });
  }
  const user = await verifyToken(request);
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const { domain_url } = await request.json();
  if (!domain_url?.trim()) return NextResponse.json({ error: 'Domain URL is required' }, { status: 400 });
  const clean = domain_url.trim().replace(/^https?:\/\//i, '').replace(/\/+$/, '');
  const pool = (await import('@/lib/db')).default;
  await pool.execute('INSERT INTO domains (user_id, domain_url) VALUES (?, ?)', [user.userId, clean]);
  return NextResponse.json({ success: true });
}

export async function DELETE(request: Request) {
  if (isDemoMode()) {
    const user = verifyDemoToken(request);
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    const id = new URL(request.url).searchParams.get('id');
    demoDomains = demoDomains.filter(d => d.id !== Number(id));
    return NextResponse.json({ success: true });
  }
  const user = await verifyToken(request);
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const id = new URL(request.url).searchParams.get('id');
  if (!id) return NextResponse.json({ error: 'Domain ID required' }, { status: 400 });
  const pool = (await import('@/lib/db')).default;
  await pool.execute('DELETE FROM domains WHERE id = ? AND user_id = ?', [id, user.userId]);
  return NextResponse.json({ success: true });
}
