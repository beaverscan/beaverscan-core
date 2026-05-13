/**
 * Locale-aware navigation helpers generated from the routing config.
 *
 * Import Link, redirect, usePathname, useRouter, and getPathname from this
 * module instead of 'next/link' or 'next/navigation' throughout the project.
 * This ensures all navigation is locale-aware and type-safe.
 */
import { createNavigation } from "next-intl/navigation";
import { routing } from "./routing";

export const { Link, redirect, usePathname, useRouter, getPathname } =
  createNavigation(routing);
