export type Role = 'user' | 'admin';

/** The user as the API returns it (never a password hash). */
export interface User {
  id: string;
  name: string;
  email: string;
  role: Role;
}

/** What login and register return, and what is kept in localStorage. */
export interface Session {
  token: string;
  user: User;
}

export interface LoginInput {
  email: string;
  password: string;
}

export interface RegisterInput {
  name: string;
  email: string;
  password: string;
}
