export interface TokenSet {
  accessToken: string;
  refreshToken?: string;
  expiresInSeconds: number;
}

export interface SignUpInput {
  username: string;
  password: string;
  email?: string;
  phoneNumber?: string;
}
