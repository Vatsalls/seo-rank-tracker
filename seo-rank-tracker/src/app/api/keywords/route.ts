import { NextResponse } from 'next/server';
import jwt from 'jsonwebtoken';
import { isDemoMode, DEMO_KEYWORDS } from '@/lib/mock';
import { verifyToken } from '@/lib/auth';

const JWT_SECRET = process.env.JWT_SECRET || 'demo_secret_key_change_in_production';

let demoKeywords = [...DEMO_KEYWORDS];
let demoNextId = 20;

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
    return NextResponse.json({ keywords: demoKeywords.filter(k => k.user_id === user.userId) });
  }
  const user = await verifyToken(request);
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const pool = (await import('@/lib/db')).default;
  const [rows] = await pool.execute(
    `SELECT k.id, k.keyword, k.domain_id, k.created_at, r.position
     FROM keywords k
     LEFT JOIN rankings r ON k.id = r.keyword_id
       AND r.checked_at = (SELECT MAX(checked_at) FROM rankings WHERE keyword_id = k.id)
     WHERE k.user_id = ? ORDER BY k.created_at DESC`,
    [user.userId]
  );
  return NextResponse.json({ keywords: rows });
}

export async function POST(request: Request) {
  if (isDemoMode()) {
    const user = verifyDemoToken(request);
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    const { keyword, domain_id } = await request.json();
    demoKeywords.push({ id: ++demoNextId, user_id: user.userId, domain_id, keyword: keyword.trim().toLowerCase(), position: null, created_at: new Date().toISOString() });
    return NextResponse.json({ success: true });
  }
  const user = await verifyToken(request);
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const { keyword, domain_id } = await request.json();
  if (!keyword?.trim()) return NextResponse.json({ error: 'Keyword is required' }, { status: 400 });
  const pool = (await import('@/lib/db')).default;
  await pool.execute('INSERT INTO keywords (user_id, domain_id, keyword) VALUES (?, ?, ?)', [user.userId, domain_id, keyword.trim().toLowerCase()]);
  return NextResponse.json({ success: true });
}

export async function DELETE(request: Request) {
  if (isDemoMode()) {
    const user = verifyDemoToken(request);
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    const id = new URL(request.url).searchParams.get('id');
    demoKeywords = demoKeywords.filter(k => k.id !== Number(id));
    return NextResponse.json({ success: true });
  }
  const user = await verifyToken(request);
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const id = new URL(request.url).searchParams.get('id');
  if (!id) return NextResponse.json({ error: 'Keyword ID required' }, { status: 400 });
  const pool = (await import('@/lib/db')).default;
  await pool.execute('DELETE FROM keywords WHERE id = ? AND user_id = ?', [id, user.userId]);
  return NextResponse.json({ success: true });
}
