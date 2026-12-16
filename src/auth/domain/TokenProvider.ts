export interface TokenProvider {
  readonly accessTokenExpirationSeconds: number;
  createAccessToken(memberId: number): string;
  extractMemberId(accessToken: string): number;
}
