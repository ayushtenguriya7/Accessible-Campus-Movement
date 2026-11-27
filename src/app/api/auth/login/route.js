import { NextResponse } from 'next/server';
import bcrypt from 'bcryptjs';
import { query } from '@/lib/db';
import { createToken, COOKIE_NAME } from '@/lib/auth';
import { loginSchema } from '@/lib/authValidation';

// Fallback demo users used only when PostgreSQL is unreachable
const DEMO_USERS = [
  { id: 1, registration_no: '11111111', password: '11111111', name: 'Student User', role: 'student' },
  { id: 2, registration_no: '22222222', password: '22222222', name: 'Estate Staff User', role: 'estate_staff' },
];

async function findValidUser(registrationNo, password) {
  try {
    const dbResult = await query(
      'SELECT id, registration_no, name, password, role FROM users WHERE registration_no = $1',
      [registrationNo]
    );

    if (dbResult.rows.length === 0) return null;

    const dbUser = dbResult.rows[0];
    const isValid = await bcrypt.compare(password, dbUser.password);
    return isValid ? dbUser : null;
  } catch {
    console.warn('Database offline, checking default demo credentials');
    return (
      DEMO_USERS.find(
        (u) => u.registration_no === registrationNo && u.password === password
      ) || null
    );
  }
}

export async function POST(request) {
  try {
    // 1. Validate request body with Zod
    const body = await request.json().catch(() => null);
    const parsed = loginSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Please enter registration number and password' },
        { status: 400 }
      );
    }

    // 2. Check user credentials in PostgreSQL using bcrypt
    const { registrationNo, password } = parsed.data;
    const user = await findValidUser(registrationNo, password);
    if (!user) {
      return NextResponse.json(
        { error: 'Invalid registration number or password' },
        { status: 401 }
      );
    }

    // 3. Create JWT token and store it in an HTTP-only cookie
    const token = await createToken({
      id: user.id,
      registrationNo: user.registration_no,
      name: user.name,
      role: user.role,
    });

    const response = NextResponse.json({ success: true, role: user.role });
    response.cookies.set(COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: 'lax',
      path: '/',
      maxAge: 60 * 60 * 24,
    });

    return response;
  } catch (error) {
    console.error('Login error:', error);
    return NextResponse.json(
      { error: 'Server error during login' },
      { status: 500 }
    );
  }
}
