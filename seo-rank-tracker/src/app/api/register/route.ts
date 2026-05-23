import { NextResponse } from 'next/server';
import bcrypt from 'bcryptjs';
import { isDemoMode } from '@/lib/mock';

export async function POST(request: Request) {
  try {
    const { email, password } = await request.json();

    if (!email || !password) {
      return NextResponse.json({ success: false, error: 'Email and password are required' }, { status: 400 });
    }
    if (password.length < 6) {
      return NextResponse.json({ success: false, error: 'Password must be at least 6 characters' }, { status: 400 });
    }

    // ── DEMO MODE ──
    if (isDemoMode()) {
      return NextResponse.json({
        success: true,
        message: 'Demo mode: sign in with demo@example.com / password',
      });
    }

    // ── PRODUCTION ──
    const pool = (await import('@/lib/db')).default;
    const hashedPassword = await bcrypt.hash(password, 10);
    await pool.execute('INSERT INTO users (email, password) VALUES (?, ?)', [email, hashedPassword]);
    return NextResponse.json({ success: true, message: 'Account created successfully' });
  } catch (error: any) {
    if (error.code === 'ER_DUP_ENTRY') {
      return NextResponse.json({ success: false, error: 'An account with this email already exists' }, { status: 400 });
    }
    return NextResponse.json({ success: false, error: 'Server error. Please try again.' }, { status: 500 });
  }
}
