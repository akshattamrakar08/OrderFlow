export interface TokenSet {
  accessToken: string;
  refreshToken?: string;
  expiresInSeconds: number;
}

export interface CreateUserInput {
  username: string;
  password: string;
  email: string;
  phoneNumber?: string;
}
