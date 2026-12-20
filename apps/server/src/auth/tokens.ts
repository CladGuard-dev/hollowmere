import { SignJWT, jwtVerify } from 'jose';

export interface AccessClaims { sub: string; name: string; role: string; verified: boolean }

export function createTokenService(secret: string, accessTtlS: number) {
  const key = new TextEncoder().encode(secret);
  return {
    async signAccess(c: AccessClaims) {
      return new SignJWT({ name: c.name, role: c.role, verified: c.verified })
        .setProtectedHeader({ alg: 'HS256' })
        .setSubject(c.sub)
        .setIssuer('hollowmere')
        .setAudience('hollowmere-game')
        .setIssuedAt()
        .setExpirationTime(`${accessTtlS}s`)
        .sign(key);
    },
    async verifyAccess(token: string): Promise<AccessClaims | null> {
      try {
        const { payload } = await jwtVerify(token, key, { issuer: 'hollowmere', audience: 'hollowmere-game', algorithms: ['HS256'] });
        if (typeof payload.sub !== 'string') return null;
        return { sub: payload.sub, name: String(payload.name), role: String(payload.role), verified: payload.verified === true };
      } catch {
        return null;
      }
    },
  };
}
export type TokenService = ReturnType<typeof createTokenService>;
