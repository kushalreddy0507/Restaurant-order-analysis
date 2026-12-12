import dish01 from "@/app/management/food-photos/dishes/dishes-01.webp";
import dish02 from "@/app/management/food-photos/dishes/dishes-02.webp";
import dish03 from "@/app/management/food-photos/dishes/dishes-03.webp";
import dish04 from "@/app/management/food-photos/dishes/dishes-04.webp";
import dish05 from "@/app/management/food-photos/dishes/dishes-05.webp";
import dish06 from "@/app/management/food-photos/dishes/dishes-06.webp";
import dish07 from "@/app/management/food-photos/dishes/dishes-07.webp";
import dish08 from "@/app/management/food-photos/dishes/dishes-08.webp";
import dish09 from "@/app/management/food-photos/dishes/dishes-09.webp";
import dish10 from "@/app/management/food-photos/dishes/dishes-10.webp";
import dish11 from "@/app/management/food-photos/dishes/dishes-11.webp";
import dish12 from "@/app/management/food-photos/dishes/dishes-12.webp";
import dish13 from "@/app/management/food-photos/dishes/dishes-13.webp";
import dish14 from "@/app/management/food-photos/dishes/dishes-14.webp";
import dish15 from "@/app/management/food-photos/dishes/dishes-15.webp";
import dish16 from "@/app/management/food-photos/dishes/dishes-16.webp";
import dish17 from "@/app/management/food-photos/dishes/dishes-17.webp";
import dish18 from "@/app/management/food-photos/dishes/dishes-18.webp";
import dish19 from "@/app/management/food-photos/dishes/dishes-19.webp";
import dish20 from "@/app/management/food-photos/dishes/dishes-20.webp";
import dish21 from "@/app/management/food-photos/dishes/dishes-21.webp";
import dish22 from "@/app/management/food-photos/dishes/dishes-22.webp";
import dish23 from "@/app/management/food-photos/dishes/dishes-23.webp";
import dish24 from "@/app/management/food-photos/dishes/dishes-24.webp";
import dish25 from "@/app/management/food-photos/dishes/dishes-25.webp";
import bar01 from "@/app/management/food-photos/bar/bar-01.webp";
import bar02 from "@/app/management/food-photos/bar/bar-02.webp";
import bar03 from "@/app/management/food-photos/bar/bar-03.webp";
import bar04 from "@/app/management/food-photos/bar/bar-04.webp";
import bar05 from "@/app/management/food-photos/bar/bar-05.webp";
import bar06 from "@/app/management/food-photos/bar/bar-06.webp";
import shop01 from "@/app/management/food-photos/shop/shop-01.webp";
import shop02 from "@/app/management/food-photos/shop/shop-02.webp";
import shop03 from "@/app/management/food-photos/shop/shop-03.webp";
import shop04 from "@/app/management/food-photos/shop/shop-04.webp";
import shop05 from "@/app/management/food-photos/shop/shop-05.webp";
import shop06 from "@/app/management/food-photos/shop/shop-06.webp";
import event01 from "@/app/management/food-photos/events/events-01.webp";
import event02 from "@/app/management/food-photos/events/events-02.webp";
import event03 from "@/app/management/food-photos/events/events-03.webp";
import event04 from "@/app/management/food-photos/events/events-04.webp";
import type { CSSProperties } from "react";

const dishPhotos = [dish01, dish02, dish03, dish04, dish05, dish06, dish07, dish08, dish09, dish10, dish11, dish12, dish13, dish14, dish15, dish16, dish17, dish18, dish19, dish20, dish21, dish22, dish23, dish24, dish25];
const barPhotos = [bar01, bar02, bar03, bar04, bar05, bar06];
const shopPhotos = [shop01, shop02, shop03, shop04, shop05, shop06];
const eventPhotos = [event01, event02, event03, event04];

function stableIndex(value: string, size: number) {
  let hash = 0;
  for (const character of value.toLowerCase()) hash = (hash * 31 + character.charCodeAt(0)) >>> 0;
  return hash % size;
}

function photoStyle(source: { src: string }, position = "center"): CSSProperties {
  return {
    backgroundImage: `url("${source.src}")`,
    backgroundPosition: position,
    backgroundSize: "cover",
    backgroundRepeat: "no-repeat",
  };
}

function barPhotoIndex(name: string) {
  const normalized = name.toLowerCase();
  if (/kingfisher|lager|beer/.test(normalized)) return 0;
  if (/cabernet|wine/.test(normalized)) return 1;
  if (/gin\s*(?:&|and)\s*tonic/.test(normalized)) return 2;
  if (/old fashioned|bourbon|whisk(?:e)?y/.test(normalized)) return 3;
  if (/negroni/.test(normalized)) return 4;
  if (/gin fizz|rose/.test(normalized)) return 5;
  return stableIndex(name, barPhotos.length);
}

export function dishPhotoStyle(name: string, category: string): CSSProperties {
  const normalized = category.toLowerCase();
  if (normalized.includes("bar") || /kingfisher|cabernet|wine|gin\s*(?:&|and)\s*tonic|old fashioned|negroni|gin fizz/i.test(name)) {
    return photoStyle(barPhotos[barPhotoIndex(name)]);
  }

  let row = 2;
  let firstSlot = 0;
  let slotCount = 5;
  if (normalized.includes("breakfast")) row = 0;
  else if (normalized.includes("starter")) row = 1;
  else if (normalized.includes("dessert")) row = 3;
  else if (normalized.includes("drink")) {
    row = 4;
    slotCount = 3;
  } else if (normalized.includes("healthy") || normalized.includes("plant")) {
    row = 4;
    firstSlot = 3;
    slotCount = 2;
  }
  return photoStyle(dishPhotos[row * 5 + firstSlot + stableIndex(name, slotCount)]);
}

export function merchandisePhotoStyle(index: number): CSSProperties {
  return photoStyle(shopPhotos[Math.max(0, Math.min(shopPhotos.length - 1, index))]);
}

export function eventPhotoStyle(index: number): CSSProperties {
  return photoStyle(eventPhotos[Math.max(0, Math.min(eventPhotos.length - 1, index))]);
}
