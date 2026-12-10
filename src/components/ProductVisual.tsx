import React, {useState} from 'react';
import {Product} from '../types';

interface ProductVisualProps {
  product: Product;
  unitDisplay?: string;
  className?: string;
}

const StudioIllustration: React.FC<{
  kind: Product['svgKind'];
  label: string;
}> = ({kind, label}) => {
  return (
    <svg viewBox="0 0 240 180" className="w-full h-full" fill="none" aria-hidden="true">
      <defs>
        <linearGradient id={`bg-${kind}`} x1="0" y1="0" x2="240" y2="180" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FAF8F4" />
          <stop offset="100%" stopColor="#EFECE4" />
        </linearGradient>
        <radialGradient id={`shadow-${kind}`} cx="0.5" cy="0.5" r="0.5">
          <stop offset="0%" stopColor="#0F172A" stopOpacity="0.16" />
          <stop offset="100%" stopColor="#0F172A" stopOpacity="0" />
        </radialGradient>
      </defs>

      {/* Studio Travertine Backdrop */}
      <rect width="240" height="180" fill={`url(#bg-${kind})`} />
      <rect y="128" width="240" height="52" fill="#E6E1D6" fillOpacity="0.55" />
      <ellipse cx="120" cy="142" rx="64" ry="12" fill={`url(#shadow-${kind})`} />

      {(kind === 'teff' || kind === 'flour' || kind === 'lentils' || kind === 'rice' || kind === 'sugar' || kind === 'salt') && (
        <g>
          {/* Woven Sack / Sealed Pantry Pouch */}
          <path
            d="M72 52C72 44 82 38 120 38C158 38 168 44 168 52L176 130C177 138 170 144 162 144H78C70 144 63 138 64 130L72 52Z"
            fill={
              kind === 'flour' || kind === 'sugar' || kind === 'salt'
                ? '#FFFFFF'
                : kind === 'rice'
                  ? '#F8FAFC'
                  : kind === 'lentils'
                    ? '#F3E5D0'
                    : '#E7DEC8'
            }
            stroke={kind === 'salt' ? '#0284C7' : kind === 'sugar' ? '#059669' : '#A89375'}
            strokeWidth="2"
          />
          <path
            d="M84 38C90 26 150 26 156 38"
            stroke={kind === 'salt' ? '#0284C7' : kind === 'sugar' ? '#059669' : '#A89375'}
            strokeWidth="2.5"
            strokeLinecap="round"
          />
          <path d="M74 52H166" stroke="#CBD5E1" strokeWidth="3" strokeLinecap="round" />
          {/* Kraft Label Panel */}
          <rect x="86" y="70" width="68" height="48" rx="6" fill="#FFFFFF" stroke="#D6C7B2" strokeWidth="1.5" />
          <circle
            cx="120"
            cy="88"
            r="10"
            fill={
              kind === 'lentils'
                ? '#D97706'
                : kind === 'salt'
                  ? '#0284C7'
                  : kind === 'sugar'
                    ? '#059669'
                    : kind === 'rice' || kind === 'flour'
                      ? '#64748B'
                      : '#991B1B'
            }
            fillOpacity="0.18"
          />
          <path
            d="M115 90C115 84 120 80 125 80C125 86 120 90 115 90Z"
            fill={
              kind === 'lentils'
                ? '#D97706'
                : kind === 'salt'
                  ? '#0284C7'
                  : kind === 'sugar'
                    ? '#059669'
                    : kind === 'rice' || kind === 'flour'
                      ? '#475569'
                      : '#991B1B'
            }
          />
          <text
            x="120"
            y="110"
            textAnchor="middle"
            fill="#334155"
            fontSize="10"
            fontWeight="700"
            fontFamily="sans-serif"
          >
            {label}
          </text>
        </g>
      )}

      {kind === 'pasta' && (
        <g>
          {/* Clear Window Pasta Box */}
          <rect x="78" y="34" width="84" height="108" rx="8" fill="#FEF3C7" stroke="#D97706" strokeWidth="2" />
          <rect x="88" y="48" width="64" height="46" rx="5" fill="#FDE68A" stroke="#F59E0B" strokeWidth="1.5" />
          <line x1="98" y1="52" x2="98" y2="90" stroke="#B45309" strokeWidth="2.2" strokeLinecap="round" />
          <line x1="108" y1="52" x2="108" y2="90" stroke="#B45309" strokeWidth="2.2" strokeLinecap="round" />
          <line x1="120" y1="52" x2="120" y2="90" stroke="#B45309" strokeWidth="2.2" strokeLinecap="round" />
          <line x1="132" y1="52" x2="132" y2="90" stroke="#B45309" strokeWidth="2.2" strokeLinecap="round" />
          <line x1="142" y1="52" x2="142" y2="90" stroke="#B45309" strokeWidth="2.2" strokeLinecap="round" />
          <rect x="88" y="102" width="64" height="28" rx="5" fill="#FFFFFF" />
          <text x="120" y="120" textAnchor="middle" fill="#92400E" fontSize="10" fontWeight="700" fontFamily="sans-serif">
            {label}
          </text>
        </g>
      )}

      {kind === 'eggs' && (
        <g>
          {/* Molded Pulp Egg Tray */}
          <path d="M52 104H188L178 140H62L52 104Z" fill="#D6C7B2" stroke="#A89375" strokeWidth="2" />
          <ellipse cx="80" cy="94" rx="14" ry="19" fill="#FFF7ED" stroke="#D6B89C" strokeWidth="1.8" />
          <ellipse cx="107" cy="92" rx="14" ry="19" fill="#FDE6D2" stroke="#D6B89C" strokeWidth="1.8" />
          <ellipse cx="133" cy="92" rx="14" ry="19" fill="#FFF7ED" stroke="#D6B89C" strokeWidth="1.8" />
          <ellipse cx="160" cy="94" rx="14" ry="19" fill="#FDE6D2" stroke="#D6B89C" strokeWidth="1.8" />
          <rect x="86" y="114" width="68" height="20" rx="4" fill="#FFFFFF" />
          <text x="120" y="128" textAnchor="middle" fill="#78350F" fontSize="9.5" fontWeight="700" fontFamily="sans-serif">
            {label}
          </text>
        </g>
      )}

      {kind === 'berbere' && (
        <g>
          {/* Matte Ceramic Spice Bowl + Wooden Scoop */}
          <path
            d="M64 84H176L160 132C157 139 149 144 140 144H100C91 144 83 139 80 132L64 84Z"
            fill="#F5F2EB"
            stroke="#78716C"
            strokeWidth="2"
          />
          <path
            d="M69 84C82 58 158 58 171 84H69Z"
            fill="#B91C1C"
          />
          <path
            d="M84 80C98 66 142 66 156 80"
            stroke="#DC2626"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeOpacity="0.6"
          />
          {/* Wooden Spice Spoon */}
          <path d="M138 74L168 42" stroke="#92400E" strokeWidth="5" strokeLinecap="round" />
          <ellipse cx="133" cy="77" rx="10" ry="6" fill="#B45309" transform="rotate(-25 133 77)" />
        </g>
      )}

      {(kind === 'oil' || kind === 'juice' || kind === 'water') && (
        <g>
          {/* Studio Bottle */}
          <rect
            x="92"
            y="50"
            width="56"
            height="92"
            rx="12"
            fill={kind === 'water' ? '#E0F2FE' : kind === 'juice' ? '#FDE68A' : '#FEF3C7'}
            stroke={kind === 'water' ? '#0284C7' : '#D97706'}
            strokeWidth="2"
          />
          <path
            d="M106 50V32C106 28 110 26 114 26H126C130 26 134 28 134 32V50"
            fill={kind === 'water' ? '#BAE6FD' : '#FDE68A'}
            stroke={kind === 'water' ? '#0284C7' : '#D97706'}
            strokeWidth="2"
          />
          <rect x="108" y="20" width="24" height="8" rx="3" fill="#059669" />
          {/* Bottle Label */}
          <rect x="98" y="72" width="44" height="44" rx="5" fill="#FFFFFF" stroke="#E2E8F0" strokeWidth="1.2" />
          <circle
            cx="120"
            cy="88"
            r="8"
            fill={kind === 'water' ? '#0284C7' : kind === 'juice' ? '#EA580C' : '#D97706'}
            fillOpacity="0.22"
          />
          <text x="120" y="108" textAnchor="middle" fill="#0F172A" fontSize="9.5" fontWeight="700" fontFamily="sans-serif">
            {label}
          </text>
        </g>
      )}

      {kind === 'milk' && (
        <g>
          <path
            d="M90 58L98 32H142L150 58V134C150 140 145 144 139 144H101C95 144 90 140 90 134V58Z"
            fill="#FFFFFF"
            stroke="#059669"
            strokeWidth="2"
          />
          <rect x="92" y="76" width="56" height="42" fill="#ECFDF5" />
          <rect x="96" y="24" width="48" height="10" rx="3" fill="#059669" />
          <text x="120" y="101" textAnchor="middle" fill="#065F46" fontSize="11" fontWeight="700" fontFamily="sans-serif">
            {label}
          </text>
        </g>
      )}

      {kind === 'bread' && (
        <g>
          <path d="M58 106H182L168 140C165 144 160 146 154 146H86C80 146 75 144 72 140L58 106Z" fill="#78350F" />
          <ellipse cx="96" cy="96" rx="30" ry="22" fill="#F59E0B" stroke="#B45309" strokeWidth="2" />
          <ellipse cx="144" cy="96" rx="30" ry="22" fill="#FBBF24" stroke="#B45309" strokeWidth="2" />
          <ellipse cx="120" cy="84" rx="28" ry="20" fill="#FCD34D" stroke="#B45309" strokeWidth="2" />
          <circle cx="114" cy="78" r="1.8" fill="#FEF3C7" />
          <circle cx="126" cy="82" r="1.8" fill="#FEF3C7" />
          <circle cx="118" cy="88" r="1.8" fill="#78350F" />
          <circle cx="94" cy="92" r="1.8" fill="#FEF3C7" />
          <circle cx="144" cy="92" r="1.8" fill="#FEF3C7" />
        </g>
      )}

      {(kind === 'tomato' || kind === 'onion') && (
        <g>
          <circle
            cx="104"
            cy="104"
            r="32"
            fill={kind === 'tomato' ? '#EF4444' : '#9D174D'}
            stroke={kind === 'tomato' ? '#B91C1C' : '#831843'}
            strokeWidth="2"
          />
          <circle
            cx="144"
            cy="110"
            r="26"
            fill={kind === 'tomato' ? '#DC2626' : '#BE185D'}
            stroke={kind === 'tomato' ? '#991B1B' : '#831843'}
            strokeWidth="2"
          />
          {/* Botanical Stem */}
          <path d="M104 72C110 60 120 58 124 66C116 70 110 74 104 72Z" fill="#059669" />
          <path d="M104 72C98 60 88 58 84 66C92 70 98 74 104 72Z" fill="#059669" />
          <ellipse cx="94" cy="94" rx="8" ry="4" fill="#FFFFFF" fillOpacity="0.22" transform="rotate(-30 94 94)" />
        </g>
      )}

      {kind === 'coffee' && (
        <g>
          <rect x="78" y="42" width="84" height="100" rx="10" fill="#D6C0A5" stroke="#78350F" strokeWidth="2" />
          <rect x="90" y="64" width="60" height="54" rx="5" fill="#FAF7F2" stroke="#92400E" strokeWidth="1.5" />
          <ellipse cx="120" cy="84" rx="10" ry="6" fill="#451A03" transform="rotate(-20 120 84)" />
          <text x="120" y="106" textAnchor="middle" fill="#451A03" fontSize="10" fontWeight="700" fontFamily="sans-serif">
            {label}
          </text>
        </g>
      )}

      {(kind === 'detergent' || kind === 'soap' || kind === 'tissue') && (
        <g>
          {kind === 'detergent' ? (
            <>
              <path d="M72 44H168L174 136C174 141 169 144 164 144H76C71 144 66 141 66 136L72 44Z" fill="#ECFDF5" stroke="#059669" strokeWidth="2" />
              <rect x="84" y="64" width="72" height="56" rx="8" fill="#FFFFFF" stroke="#A7F3D0" strokeWidth="1.5" />
              <circle cx="120" cy="84" r="12" fill="#FDE047" />
              <text x="120" y="111" textAnchor="middle" fill="#065F46" fontSize="10" fontWeight="700" fontFamily="sans-serif">
                {label}
              </text>
            </>
          ) : (
            <>
              <rect x="64" y="62" width="112" height="72" rx="12" fill="#FFFFFF" stroke="#059669" strokeWidth="2" />
              <rect x="74" y="72" width="92" height="52" rx="8" fill="#ECFDF5" />
              <path d="M120 80C128 80 134 86 134 94C134 102 128 108 120 108C112 108 106 102 106 94C106 86 112 80 120 80Z" fill="#059669" fillOpacity="0.2" />
              <text x="120" y="116" textAnchor="middle" fill="#065F46" fontSize="10" fontWeight="700" fontFamily="sans-serif">
                {label}
              </text>
            </>
          )}
        </g>
      )}
    </svg>
  );
};

export const ProductVisual: React.FC<ProductVisualProps> = ({
  product,
  unitDisplay,
  className = '',
}) => {
  const [imgFailed, setImgFailed] = useState(false);

  if (product.image && !imgFailed) {
    return (
      <div className={`relative w-full aspect-[4/3] overflow-hidden bg-slate-100 ${className}`}>
        <img
          src={product.image}
          alt={product.nameEn}
          width={640}
          height={480}
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
        />
      </div>
    );
  }

  return (
    <div className={`relative w-full aspect-[4/3] overflow-hidden bg-[#F5F3EE] ${className}`}>
      <StudioIllustration kind={product.svgKind} label={unitDisplay || product.unitAmount} />
    </div>
  );
};
