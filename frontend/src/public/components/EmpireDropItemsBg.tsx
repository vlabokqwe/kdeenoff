/**
 * Ambient backdrop of official EmpireDrop IRL item cutouts arranged along the left and right sides.
 */

interface EmpireDropBgItem {
  slot: number;
  src: string;
}

const HERO_ITEMS: readonly EmpireDropBgItem[] = [
  { slot: 1, src: "/img/partners/empiredrop-items/rolex-skydweller.png" },
  { slot: 2, src: "/img/partners/empiredrop-items/lv-keepall.webp" },
  { slot: 3, src: "/img/partners/empiredrop-items/dunk-chunky.webp" },
  { slot: 4, src: "/img/partners/empiredrop-items/dunk-offwhite.webp" },
  { slot: 5, src: "/img/partners/empiredrop-items/iphone-17-pro-max.webp" },
  { slot: 6, src: "/img/partners/empiredrop-items/ps5-console.webp" },
];

const FLANK_ITEMS: readonly EmpireDropBgItem[] = [
  { slot: 7, src: "/img/partners/empiredrop-items/ap-royaloak.webp" },
  { slot: 8, src: "/img/partners/empiredrop-items/vision-pro.png" },
  { slot: 9, src: "/img/partners/empiredrop-items/macbook-pro.webp" },
  { slot: 10, src: "/img/partners/empiredrop-items/rtx-5080.webp" },
  { slot: 11, src: "/img/partners/empiredrop-items/lv-christopher.webp" },
  { slot: 12, src: "/img/partners/empiredrop-items/richard-mille.webp" },
];

export function EmpireDropItemsBg({ compact = false }: { compact?: boolean }) {
  const items = compact ? HERO_ITEMS : [...HERO_ITEMS, ...FLANK_ITEMS];

  return (
    <div
      className={`empire-items-bg${compact ? " empire-items-bg--compact" : ""}`}
      aria-hidden="true"
    >
      {items.map((item) => (
        <span
          key={item.slot}
          className={`empire-items-bg__slot empire-items-bg__slot--${item.slot}`}
        >
          <img src={item.src} alt="" width={536} height={303} decoding="async" />
        </span>
      ))}
    </div>
  );
}
