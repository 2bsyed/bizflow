export function BizFlowMark({ size = 20 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" aria-hidden="true">
      <path d="M4 6C4 4.89543 4.89543 4 6 4H20V9.5H9.5V20H4V6Z" fill="currentColor" />
      <path d="M28 26C28 27.1046 27.1046 28 26 28H12V22.5H22.5V12H28V26Z" fill="currentColor" />
      <rect x="12.5" y="12.5" width="7" height="7" rx="1.5" fill="currentColor" />
    </svg>
  );
}
