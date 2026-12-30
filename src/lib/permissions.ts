import type { Role } from "@prisma/client";

export function canCreateOrder(role: Role): boolean {
  return role === "ADMIN" || role === "MANAGER" || role === "ENGINEER";
}

export function canAssign(role: Role): boolean {
  return role === "ADMIN" || role === "MANAGER";
}

export function canEditOrder(
  role: Role,
  isOwner: boolean,
  isEngineer: boolean
): boolean {
  if (role === "ADMIN" || role === "MANAGER") return true;
  if (role === "ENGINEER") return isOwner || isEngineer;
  return false;
}

export function canDeleteOrder(role: Role): boolean {
  return role === "ADMIN";
}

export function canManageClients(role: Role): boolean {
  return role === "ADMIN" || role === "MANAGER";
}

export function canViewAllOrders(role: Role): boolean {
  return role === "ADMIN" || role === "BOSS" || role === "MANAGER";
}

export function canManageUsers(role: Role): boolean {
  return role === "ADMIN";
}

export function canViewArchive(role: Role): boolean {
  return role !== "ENGINEER" ? true : true;
}