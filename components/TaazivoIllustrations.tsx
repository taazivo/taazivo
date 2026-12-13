import React from "react";

export function TaazivoLogo({ className = "", size = "md" }: { className?: string; size?: "md" | "lg" | "sm" }) {
  const height = size === "lg" ? 48 : size === "sm" ? 30 : 38;
  return (
    <span className={`tz-logo ${size === "lg" ? "tz-logo-lg" : ""} ${className}`} style={{ display: "inline-flex", alignItems: "center" }}>
      <img
        src="/images/taazivo/taazivo-logo.jpg"
        alt="Taazivo"
        style={{
          height: `${height}px`,
          width: "auto",
          display: "block",
          mixBlendMode: "multiply",
          filter: "brightness(1.06) contrast(1.04)",
          objectFit: "contain",
        }}
      />
    </span>
  );
}

export function SparkLines({ className = "" }: { className?: string }) {
  return (
    <svg
      className={`tz-sparks ${className}`}
      width="24"
      height="22"
      viewBox="0 0 24 22"
      fill="none"
      aria-hidden="true"
    >
      <path d="M4 11L9 3" stroke="#39A81A" strokeWidth="2.3" strokeLinecap="round" />
      <path d="M9 14L17 7" stroke="#39A81A" strokeWidth="2.3" strokeLinecap="round" />
      <path d="M12 19L21 15" stroke="#39A81A" strokeWidth="2.3" strokeLinecap="round" />
    </svg>
  );
}

export function HeroUnderline() {
  return (
    <svg
      className="tz-hero-underline"
      viewBox="0 0 290 14"
      fill="none"
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      <path
        d="M3 10C75 3.5 185 2 287 6"
        stroke="#62BC26"
        strokeWidth="3.5"
        strokeLinecap="round"
        opacity="0.72"
      />
    </svg>
  );
}

export function StepBasketIllustration() {
  return (
    <svg width="62" height="58" viewBox="0 0 64 60" fill="none" aria-hidden="true">
      <path d="M21 26C17 19 20 12 25 14C27 9 34 9 36 15C41 11 47 16 44 25" fill="#4BA825" stroke="#145318" strokeWidth="2.2" strokeLinejoin="round" />
      <path d="M27 25L23 16M33 25V14M39 25L43 17" stroke="#145318" strokeWidth="1.8" strokeLinecap="round" />
      <ellipse cx="32" cy="24" rx="8" ry="5" fill="#F28C28" stroke="#145318" strokeWidth="2" />
      <rect x="11" y="25" width="42" height="6" rx="3" fill="#FFFDF6" stroke="#145318" strokeWidth="2.2" />
      <path d="M15 31L19 49C19.5 51 21.2 52 23 52H41C42.8 52 44.5 51 45 49L49 31H15Z" fill="#FFFDF6" stroke="#145318" strokeWidth="2.2" strokeLinejoin="round" />
      <path d="M23 36V47M32 36V47M41 36V47" stroke="#145318" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

export function StepCalendarIllustration() {
  return (
    <svg width="58" height="58" viewBox="0 0 60 60" fill="none" aria-hidden="true">
      <rect x="10" y="13" width="36" height="33" rx="6" fill="#FFFDF6" stroke="#145318" strokeWidth="2.2" />
      <path d="M10 22H46" stroke="#145318" strokeWidth="2.2" />
      <path d="M19 9V16M28 9V16M37 9V16" stroke="#145318" strokeWidth="2.4" strokeLinecap="round" />
      <rect x="16" y="27" width="4" height="4" rx="1" fill="#4BA825" />
      <rect x="24" y="27" width="4" height="4" rx="1" fill="#4BA825" />
      <rect x="16" y="35" width="4" height="4" rx="1" fill="#4BA825" />
      <rect x="24" y="35" width="4" height="4" rx="1" fill="#4BA825" />
      <circle cx="43" cy="41" r="10" fill="#EDF8D2" stroke="#145318" strokeWidth="2.2" />
      <path d="M43 36V41L46.5 43" stroke="#145318" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function StepFarmerIllustration() {
  return (
    <svg width="62" height="58" viewBox="0 0 64 60" fill="none" aria-hidden="true">
      <path d="M22 18C22 12 26.5 9 32 9C37.5 9 42 12 42 18H22Z" fill="#EDF8D2" stroke="#145318" strokeWidth="2.1" />
      <path d="M17 18H47" stroke="#145318" strokeWidth="2.3" strokeLinecap="round" />
      <path d="M25 18V23C25 26.8 28.1 30 32 30C35.9 30 39 26.8 39 23V18" fill="#FFFDF6" stroke="#145318" strokeWidth="2.1" />
      <path d="M20 35C22 31 27 30 32 30C37 30 42 31 44 35" stroke="#145318" strokeWidth="2.1" strokeLinecap="round" />
      <path d="M22 37C22 32 27 31 32 34C37 31 42 32 42 37" fill="#4BA825" stroke="#145318" strokeWidth="2" />
      <rect x="16" y="36" width="32" height="15" rx="3" fill="#FFFDF6" stroke="#145318" strokeWidth="2.2" />
      <path d="M16 42H48" stroke="#145318" strokeWidth="1.8" />
    </svg>
  );
}

export function StepTruckIllustration() {
  return (
    <svg width="66" height="58" viewBox="0 0 68 60" fill="none" aria-hidden="true">
      <path d="M5 24H12M3 30H11M6 36H12" stroke="#145318" strokeWidth="2" strokeLinecap="round" />
      <rect x="15" y="16" width="30" height="24" rx="3" fill="#FFFDF6" stroke="#145318" strokeWidth="2.2" />
      <path d="M25 32C25 26 29 22 35 22C35 28 31 32 25 32Z" fill="#4BA825" stroke="#145318" strokeWidth="1.8" strokeLinejoin="round" />
      <path d="M45 23H54L59 30V40H45V23Z" fill="#FFFDF6" stroke="#145318" strokeWidth="2.2" strokeLinejoin="round" />
      <path d="M48 26H53L56 30H48V26Z" fill="#EDF8D2" stroke="#145318" strokeWidth="1.6" />
      <circle cx="24" cy="42" r="5" fill="#FFFDF6" stroke="#145318" strokeWidth="2.2" />
      <circle cx="51" cy="42" r="5" fill="#FFFDF6" stroke="#145318" strokeWidth="2.2" />
    </svg>
  );
}
