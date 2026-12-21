// Template (bukan layout) dibuat ulang di setiap perpindahan halaman, jadi animasi masuk ini
// berjalan tiap navigasi sementara Navbar dan Footer di layout tetap diam.
export default function DashboardTemplate({ children }: { children: React.ReactNode }) {
  return (
    <div className="animate-in fade-in-0 slide-in-from-bottom-2 duration-300 ease-out motion-reduce:animate-none">
      {children}
    </div>
  );
}
