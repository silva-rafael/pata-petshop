import React, { useState } from 'react';
import { Bone, Bird, Droplets, HeartPulse, Home, Package, Sparkles } from 'lucide-react';

interface ProductMediaProps {
  src?: string;
  alt: string;
  categoryName?: string;
  brandName?: string;
  className?: string;
}

function getCategoryVisual(categoryName = '') {
  const lower = categoryName.toLowerCase();
  if (lower.includes('petisco') || lower.includes('snack')) {
    return { Icon: Bone, tint: 'bg-[#F3EFE6] text-[#8A5A2B]' };
  }
  if (lower.includes('medicamento') || lower.includes('cuidado')) {
    return { Icon: HeartPulse, tint: 'bg-[#EEF4F1] text-[#1E6B52]' };
  }
  if (lower.includes('higiene') || lower.includes('areia')) {
    return { Icon: Droplets, tint: 'bg-[#EFF3F6] text-[#355C7D]' };
  }
  if (lower.includes('ave') || lower.includes('outro')) {
    return { Icon: Bird, tint: 'bg-[#F4F1EA] text-[#5C6B43]' };
  }
  if (lower.includes('cama') || lower.includes('casa')) {
    return { Icon: Home, tint: 'bg-[#F2EFE9] text-[#6B5B45]' };
  }
  if (lower.includes('coleira') || lower.includes('acessório') || lower.includes('acessorio')) {
    return { Icon: Sparkles, tint: 'bg-[#F1F0EC] text-[#3E4E46]' };
  }
  return { Icon: Package, tint: 'bg-[#F2F1EC] text-[#1E6B52]' };
}

export const ProductMedia: React.FC<ProductMediaProps> = ({
  src,
  alt,
  categoryName = '',
  brandName = '',
  className = '',
}) => {
  const [failed, setFailed] = useState(false);
  const { Icon, tint } = getCategoryVisual(categoryName);

  if (!src || failed) {
    return (
      <div
        className={`w-full h-full flex flex-col items-center justify-center p-6 text-center select-none ${tint} ${className}`}
        aria-label={alt}
      >
        <div className="w-16 h-16 rounded-2xl bg-white/80 border border-black/5 flex items-center justify-center mb-3">
          <Icon className="w-8 h-8 stroke-[1.5]" />
        </div>
        {brandName && (
          <span className="text-[11px] font-medium tracking-wide uppercase opacity-75">
            {brandName}
          </span>
        )}
        <span className="text-xs font-medium mt-1 line-clamp-2 max-w-[180px] opacity-90">
          {categoryName || alt}
        </span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      loading="lazy"
      className={`w-full h-full object-cover ${className}`}
    />
  );
};
