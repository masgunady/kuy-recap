import Image from "next/image";
import loginBg from "@/public/bg-peruri-login.webp";
import dashboardBg from "@/public/bg-peruri-dashboard.webp";

// Foto latar halaman. Pakai next/image: ukuran disesuaikan layar, dimuat lebih awal (priority),
// dan placeholder blur kecil tampil dulu selagi gambar penuh dimuat (penting di jaringan lambat).
const VARIANTS = {
  login: {
    src: loginBg,
    box: "inset-0",
    position: "object-center",
  },
  // Area kerja: logo PERURI ada di bagian bawah foto (sekitar 70-92% tinggi, 56-74% lebar).
  // Foto dirapatkan ke bawah dan area latar berhenti di atas footer (h-16 / 4,5rem di mobile),
  // supaya footer yang opaque tidak menutup logo. Di layar potret, fokus digeser ke kanan
  // agar logo tetap masuk ke bingkai.
  dashboard: {
    src: dashboardBg,
    box: "inset-x-0 top-0 bottom-[4.5rem] md:bottom-16",
    position: "object-[70%_100%]",
  },
} as const;

export function PageBackground({ variant }: { variant: keyof typeof VARIANTS }) {
  const v = VARIANTS[variant];
  return (
    <div aria-hidden className={`pointer-events-none fixed ${v.box} -z-10 bg-slate-100`}>
      <Image
        src={v.src}
        alt=""
        fill
        priority
        sizes="100vw"
        quality={60}
        placeholder="blur"
        className={`object-cover ${v.position} opacity-35`}
      />
    </div>
  );
}
