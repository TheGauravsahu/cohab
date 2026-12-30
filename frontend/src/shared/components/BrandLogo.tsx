export function BrandLogo({ size = 36 }: { readonly size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 128 128"
      fill="none"
      aria-hidden="true"
      className="shrink-0"
    >
      <rect width="128" height="128" rx="32" fill="#17171a" />
      <path
        d="M34 62L64 36L94 62V90C94 93.3137 91.3137 96 88 96H40C36.6863 96 34 93.3137 34 90V62Z"
        stroke="#b8eed0"
        strokeWidth="8"
        strokeLinejoin="round"
      />
      <path
        d="M54 96V72C54 68.6863 56.6863 66 60 66H68C71.3137 66 74 68.6863 74 72V96"
        stroke="#ffffff"
        strokeWidth="8"
        strokeLinecap="round"
      />
    </svg>
  );
}
