import Image from "next/image";
import loginBg from "@/public/bg-peruri-login.webp";
import dashboardBg from "@/public/bg-peruri-dashboard.webp";

// Foto latar halaman. Pakai next/image: ukuran disesuaikan layar, dimuat lebih awal (priority),
// dan placeholder blur kecil tampil dulu selagi gambar penuh dimuat (penting di jaringan lambat).
const SOURCES = { login: loginBg, dashboard: dashboardBg } as const;

export function PageBackground({ variant }: { variant: keyof typeof SOURCES }) {
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 -z-10 bg-slate-100">
      <Image
        src={SOURCES[variant]}
        alt=""
        fill
        priority
        sizes="100vw"
        quality={60}
        placeholder="blur"
        className="object-cover object-center opacity-35"
      />
    </div>
  );
}
