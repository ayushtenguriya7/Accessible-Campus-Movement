import { SignJWT, jwtVerify } from 'jose';

const secretKey = new TextEncoder().encode(
  process.env.JWT_SECRET || 'my_super_secret_jwt_key_123'
);

export const COOKIE_NAME = 'user_token';

// Create a signed JWT token with user info and role
export async function createToken(userData) {
  return await new SignJWT(userData)
    .setProtectedHeader({ alg: 'HS256' })
    .setExpirationTime('24h')
    .sign(secretKey);
}

// Read and verify the JWT token
export async function verifyToken(token) {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secretKey);
    return payload; // Returns decoded user: { id, registrationNo, name, role }
  } catch {
    return null;
  }
}
