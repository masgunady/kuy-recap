import Image from "next/image";

// Logo + nama aplikasi (sejajar kiri-kanan, sama seperti navbar) untuk kartu halaman login,
// lupa password, dan reset password.
export function AuthBrand() {
  return (
    <div className="flex items-center gap-2">
      <Image src="/ricap-logo.svg" alt="" width={36} height={36} unoptimized className="h-9 w-9 rounded-md shadow-sm" priority />
      <div className="flex flex-col">
        <span className="font-headline text-base font-semibold leading-none text-brand-900">RiCap</span>
        <span className="text-xs font-semibold leading-tight text-ink-soft">Peruri Recap</span>
      </div>
    </div>
  );
}
