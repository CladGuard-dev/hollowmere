import { SignJWT, jwtVerify } from 'jose';

export type Role = 'player' | 'moderator' | 'admin';
export interface AccessClaims { sub: string; name: string; role: Role; verified: boolean; issuedAt?: number }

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
        const role: Role = payload.role === 'moderator' || payload.role === 'admin' ? payload.role : 'player';
        return { sub: payload.sub, name: String(payload.name), role, verified: payload.verified === true, issuedAt: payload.iat };
      } catch {
        return null;
      }
    },
  };
}
export type TokenService = ReturnType<typeof createTokenService>;
