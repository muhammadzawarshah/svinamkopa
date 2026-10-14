import { Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AccessCodeEntity } from '../../database/entities';
import { UserRole } from '../../common/enums';
@Injectable()
export class AuthService {
  constructor(
    @InjectRepository(AccessCodeEntity) private readonly codes: Repository<AccessCodeEntity>,
    private readonly jwt: JwtService,
  ) {}
  async login(code: string) {
    const seeded = this.seededCode(code);
    const stored = await this.codes.findOne({ where: { code, active: true } }).catch(() => null);
    const access = stored ?? seeded;
    if (!access) throw new UnauthorizedException('Invalid wedding access code');
    const payload = { sub: access.label, role: access.role };
    return { accessToken: await this.jwt.signAsync(payload), user: payload };
  }
  private seededCode(code: string): Pick<AccessCodeEntity, 'label' | 'role'> | null {
    const codes: Record<string, { label: string; role: UserRole }> = {
      '1234': { label: 'Wedding Guest', role: UserRole.Guest },
      '9001': { label: 'Wedding Organizer', role: UserRole.Organizer },
      '1001': { label: 'Aija', role: UserRole.SuperAdmin },
      '1002': { label: 'Abhi', role: UserRole.SuperAdmin },
    };
    return codes[code] ?? null;
  }
}
