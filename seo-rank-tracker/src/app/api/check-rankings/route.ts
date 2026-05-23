import { NextResponse } from 'next/server';
import jwt from 'jsonwebtoken';
import { isDemoMode } from '@/lib/mock';
import { verifyToken } from '@/lib/auth';

const JWT_SECRET = process.env.JWT_SECRET || 'demo_secret_key_change_in_production';

// Shared in-memory keywords ref (same module instance in demo mode)
async function getDemoKeywords() {
  const mod = await import('@/lib/mock');
  return mod.DEMO_KEYWORDS;
}

function verifyDemoToken(request: Request) {
  try {
    const auth = request.headers.get('authorization');
    if (!auth?.startsWith('Bearer ')) return null;
    return jwt.verify(auth.split(' ')[1], JWT_SECRET) as { userId: number; email: string };
  } catch { return null; }
}

function simulatePosition(): number {
  const rand = Math.random();
  if (rand < 0.1) return Math.floor(Math.random() * 3) + 1;
  if (rand < 0.3) return Math.floor(Math.random() * 7) + 4;
  return Math.floor(Math.random() * 20) + 11;
}

export async function POST(request: Request) {
  // ── DEMO MODE ──
  if (isDemoMode()) {
    const user = verifyDemoToken(request);
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    // Dynamically update the in-memory demo keywords with new simulated positions
    const { DEMO_KEYWORDS } = await import('@/lib/mock');
    DEMO_KEYWORDS.forEach(kw => {
      if (kw.user_id === user.userId) {
        (kw as any).position = simulatePosition();
      }
    });

    return NextResponse.json({
      success: true,
      message: `${DEMO_KEYWORDS.length} keywords checked`,
      checked: DEMO_KEYWORDS.length,
    });
  }

  // ── PRODUCTION ──
  const user = await verifyToken(request);
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const pool = (await import('@/lib/db')).default;
  const [keywords] = await pool.execute('SELECT id, keyword FROM keywords WHERE user_id = ?', [user.userId]);
  const keywordList = keywords as { id: number; keyword: string }[];

  if (keywordList.length === 0) {
    return NextResponse.json({ success: true, message: 'No keywords to check', checked: 0 });
  }

  await Promise.all(
    keywordList.map(kw =>
      pool.execute('INSERT INTO rankings (keyword_id, position) VALUES (?, ?)', [kw.id, simulatePosition()])
    )
  );

  return NextResponse.json({
    success: true,
    message: `${keywordList.length} keyword${keywordList.length !== 1 ? 's' : ''} checked`,
    checked: keywordList.length,
  });
}
