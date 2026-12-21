// Watermark garis tipis bergaya arsitektur (pengganti foto latar). Murni dekoratif.
export function GridWatermark() {
  return (
    <div
      aria-hidden
      className="pointer-events-none fixed inset-0 -z-10 overflow-hidden text-brand-900 opacity-[0.035]"
    >
      <svg
        className="h-full w-full"
        viewBox="0 0 1280 800"
        fill="none"
        preserveAspectRatio="xMidYMid slice"
      >
        <path
          d="M0 160H1280M0 320H1280M0 480H1280M0 640H1280M160 0V800M320 0V800M480 0V800M640 0V800M800 0V800M960 0V800M1120 0V800"
          stroke="currentColor"
          strokeWidth="1"
        />
        <rect x="160" y="160" width="960" height="480" stroke="currentColor" strokeWidth="2" />
        <path d="M160 280L640 120L1120 280" stroke="currentColor" strokeWidth="2" />
      </svg>
    </div>
  );
}
