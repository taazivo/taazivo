"use client";

import { StoreLoader } from "./StoreLoader";
import Link, { useLinkStatus } from "next/link";
import { type ComponentProps } from "react";
import { createPortal } from "react-dom";

function NavigationProgress() {
  const { pending } = useLinkStatus();
  return pending
    ? createPortal(
        <>
        <StoreLoader />
        <div
          className="taazivo-navigation-progress"
          role="status"
          aria-label="Loading page"
        />
        </>,
        document.body,
      )
    : null;
}

export function NavigationLink({
  children,
  ...props
}: ComponentProps<typeof Link>) {
  return (
    <Link {...props}>
      {children}
      <NavigationProgress />
    </Link>
  );
}
