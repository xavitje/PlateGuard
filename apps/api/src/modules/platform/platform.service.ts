import {
  ForbiddenException,
  HttpException,
  HttpStatus,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import type { PlatformLogin, PlatformLoginResponse, PlatformReset } from '@plateguard/contracts';
import { DUMMY_HASH } from '../auth/auth.service.js';
import { issuePlatformToken } from '../auth/token.js';
import { PlatformRepository } from './platform.repository.js';
import { matchTotp } from './totp.js';

/** After this many failed sign-ins in a row the account waits LOCK_MINUTES. */
export const MAX_PLATFORM_TRIES = 5;
export const LOCK_MINUTES = 15;

@Injectable()
export class PlatformService {
  constructor(private readonly repo: PlatformRepository) {}

  /**
   * Email, password and authenticator code, all three right. A failure never says which part
   * was wrong; the fifth in a row locks the account for a quarter of an hour.
   */
  async login(input: PlatformLogin, now = Date.now()): Promise<PlatformLoginResponse> {
    return this.signIn(input.email, input.code, now, (hash) =>
      this.repo.passwordMatches(input.password, hash),
    );
  }

  /**
   * A forgotten password: email and authenticator code set a new one and sign in. Same
   * lockout and one-use code as signing in, so it can't be used to guess codes.
   * shortcut: the code alone proves who it is, upgrade to an emailed link once mail exists.
   */
  async resetPassword(input: PlatformReset, now = Date.now()): Promise<PlatformLoginResponse> {
    const res = await this.signIn(input.email, input.code, now, () => Promise.resolve(true));
    await this.repo.setPassword(res.me.email, input.password);
    return res;
  }

  /**
   * A fresh authenticator code from a signed-in admin, before something that can't be undone
   * by them alone (removing a restaurant). Same tries, lockout and one-use rule as signing in.
   */
  async confirmCode(adminId: string, code: string, now = Date.now()): Promise<void> {
    const admin = await this.repo.codeOf(adminId);
    if (!admin) throw new UnauthorizedException({ code: 'AUTH_REQUIRED' });
    const step = await this.checkCode(
      admin,
      code,
      now,
      true,
      () =>
        // 403, not 401: a wrong code must not end the admin's session.
        new ForbiddenException({ code: 'CODE_INVALID' }),
    );
    await this.repo.codeUsed(admin.id, step);
  }

  private async signIn(
    email: string,
    code: string,
    now: number,
    passwordMatches: (hash: string) => Promise<boolean>,
  ): Promise<PlatformLoginResponse> {
    const admin = await this.repo.findByEmail(email);
    const passwordOk = await passwordMatches(admin?.passwordHash ?? DUMMY_HASH);
    if (!admin) throw new UnauthorizedException({ code: 'LOGIN_INVALID' });
    const step = await this.checkCode(
      admin,
      code,
      now,
      passwordOk,
      () => new UnauthorizedException({ code: 'LOGIN_INVALID' }),
    );
    await this.repo.signedIn(admin.id, step);
    return { ...issuePlatformToken(admin.id, now), me: { email: admin.email } };
  }

  /** Counts the try, then checks the code (and `ok`); the fifth failure in a row locks. */
  private async checkCode(
    admin: { id: string; totpSecret: string; totpLastStep: number | null },
    code: string,
    now: number,
    ok: boolean,
    invalid: () => HttpException,
  ): Promise<number> {
    const tries = await this.repo.reserveTry(admin.id, MAX_PLATFORM_TRIES, new Date(now));
    if (tries === null) throw new HttpException({ code: 'LOGIN_LOCKED' }, HttpStatus.LOCKED);
    const step = matchTotp(admin.totpSecret, code, now);
    if (!ok || step === null || step <= (admin.totpLastStep ?? -1)) {
      if (tries >= MAX_PLATFORM_TRIES) {
        await this.repo.failed(admin.id, 0, new Date(now + LOCK_MINUTES * 60_000));
        throw new HttpException({ code: 'LOGIN_LOCKED' }, HttpStatus.LOCKED);
      }
      throw invalid();
    }
    return step;
  }
}
