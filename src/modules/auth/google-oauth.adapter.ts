import type { ConfigService } from '@nestjs/config';

export interface GoogleIdentity {
  subject: string;
  email: string;
  emailVerified: boolean;
}

interface GoogleTokenInfo {
  aud?: string;
  sub?: string;
  email?: string;
  email_verified?: string;
}

export class GoogleOAuthAdapter {
  private readonly clientId: string | undefined;

  public constructor(config: ConfigService) {
    this.clientId = config.get<string>('GOOGLE_OAUTH_CLIENT_ID');
  }

  public configured(): boolean {
    return Boolean(this.clientId);
  }

  public async verifyIdToken(idToken: string): Promise<GoogleIdentity> {
    if (!this.clientId) throw new Error('Google OAuth is not configured');
    const url = new URL('https://oauth2.googleapis.com/tokeninfo');
    url.searchParams.set('id_token', idToken);
    const response = await fetch(url, { signal: AbortSignal.timeout(5_000) });
    if (!response.ok) throw new Error('Google identity token is invalid');
    const claims = (await response.json()) as GoogleTokenInfo;
    if (
      claims.aud !== this.clientId ||
      !claims.sub ||
      !claims.email ||
      claims.email_verified !== 'true'
    ) {
      throw new Error('Google identity token claims are invalid');
    }
    return { subject: claims.sub, email: claims.email.toLowerCase(), emailVerified: true };
  }
}
