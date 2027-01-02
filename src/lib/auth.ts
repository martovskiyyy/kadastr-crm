import bcrypt from "bcryptjs";

export type SessionUser = {
  id: string;
  email: string;
  name: string;
  role: "ADMIN" | "BOSS" | "MANAGER" | "ENGINEER";
};

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 10);
}

export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  return bcrypt.compare(password, hash);
}
