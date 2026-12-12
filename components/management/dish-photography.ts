import foodSprite from "@/app/management/food-photos/mise-food-sprite.webp";
import type { CSSProperties } from "react";

const columns = 5;
const rows = 5;

function stableIndex(value: string, size: number) {
  let hash = 0;
  for (const character of value.toLowerCase()) hash = (hash * 31 + character.charCodeAt(0)) >>> 0;
  return hash % size;
}

function photoIndex(name: string, category: string) {
  const normalized = category.toLowerCase();
  let row = 2;
  let firstSlot = 0;
  let slotCount = columns;

  if (normalized.includes("breakfast")) row = 0;
  else if (normalized.includes("starter")) row = 1;
  else if (normalized.includes("dessert")) row = 3;
  else if (normalized.includes("drink") || normalized.includes("bar")) {
    row = 4;
    slotCount = 3;
  } else if (normalized.includes("healthy") || normalized.includes("plant")) {
    row = 4;
    firstSlot = 3;
    slotCount = 2;
  }

  return row * columns + firstSlot + stableIndex(name, slotCount);
}

export function dishPhotoStyle(name: string, category: string): CSSProperties {
  const index = photoIndex(name, category);
  const column = index % columns;
  const row = Math.floor(index / columns);
  const positionX = ((column * 1.04 + 0.02) / (columns * 1.04 - 1)) * 100;
  const positionY = ((row * 1.04 + 0.02) / (rows * 1.04 - 1)) * 100;

  return {
    backgroundImage: `url("${foodSprite.src}")`,
    backgroundPosition: `${positionX}% ${positionY}%`,
    backgroundSize: "520% 520%",
  };
}
