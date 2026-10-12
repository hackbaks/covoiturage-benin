import { Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { PrismaService } from '../prisma/prisma.service';

export interface AuthUser {
  id: string;
  sessionId: string;
}

/** Vérifie un jeton d'accès (HTTP ou WebSocket) : signature, session non révoquée, compte actif. */
@Injectable()
export class TokenVerifier {
  constructor(
    private readonly jwt: JwtService,
    private readonly prisma: PrismaService,
  ) {}

  async verify(token: string): Promise<AuthUser> {
    try {
      const payload = await this.jwt.verifyAsync<{ sub: string; sid: string }>(token, { algorithms: ['HS256'] });
      const session = await this.prisma.authSession.findUnique({ where: { id: payload.sid } });
      if (!session || session.revokedAt) throw new UnauthorizedException();
      const user = await this.prisma.user.findUnique({ where: { id: payload.sub }, select: { status: true } });
      if (!user || user.status !== 'ACTIVE') throw new UnauthorizedException();
      return { id: payload.sub, sessionId: payload.sid };
    } catch {
      throw new UnauthorizedException();
    }
  }
}
