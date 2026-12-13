export function SiteLogo({ className = "" }: { className?: string }) {
  return <img className={`site-logo-image ${className}`} src="/images/taazivo/company/brand.webp"
    width={760} height={225} alt="Taazivo" />;
}
