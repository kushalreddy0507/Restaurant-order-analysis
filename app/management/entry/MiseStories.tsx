"use client";

import Image from "next/image";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { useEffect, useRef } from "react";
import styles from "./stories.module.css";

const photos = [
  { file: "shared-table", tile: styles.spread, width: 547, height: 365,
    alt: "An overhead view of a table full of shared dishes" },
  { file: "first-bite", tile: styles.portrait, width: 408, height: 612,
    alt: "A diner enjoying a slice of pizza" },
  { file: "terrace-dining", tile: styles.terrace, width: 547, height: 365,
    alt: "Two diners sharing a meal on a terrace by the sea" },
  { file: "table-toast", tile: styles.toast, width: 547, height: 365,
    alt: "Guests raising glasses over a bright lunch table" },
  { file: "dinner-party", tile: styles.group, width: 547, height: 365,
    alt: "A large group around a candlelit dinner table" },
];

const REVEAL_THRESHOLD = 0.15;
const REVEAL_STAGGER_MS = 125;

export function MiseStories() {
  const sectionRef = useRef<HTMLElement>(null);

  useEffect(() => {
    if (!sectionRef.current || typeof IntersectionObserver === "undefined") return;

    const images = sectionRef.current.querySelectorAll<HTMLImageElement>("[data-mise-photo]");
    const observer = new IntersectionObserver((entries) => {
      let index = 0;
      for (const { intersectionRatio, isIntersecting, target } of entries) {
        if (!isIntersecting || intersectionRatio < REVEAL_THRESHOLD) continue;
        const image = target as HTMLImageElement;
        image.style.setProperty("--mise-reveal-delay", `${index * REVEAL_STAGGER_MS}ms`);
        image.dataset.misePhoto = "revealed";
        observer.unobserve(image);
        index += 1;
      }
    }, { threshold: REVEAL_THRESHOLD });

    for (const image of images) {
      image.dataset.misePhoto = "pending";
      observer.observe(image);
    }

    return () => {
      observer.disconnect();
      for (const image of images) {
        image.dataset.misePhoto = "";
        image.style.removeProperty("--mise-reveal-delay");
      }
    };
  }, []);

  return (
    <section ref={sectionRef} className={styles.about} id="about-mise" aria-labelledby="about-mise-title">
      <div className={styles.overview}>
        <div className={styles.copy}>
          <p className={styles.label}>About Mise</p>
          <h2 id="about-mise-title">Good meals start before the first bite.</h2>
          <p>
            There’s the table you book, the dishes you choose, and the team that gets it all ready.
            Mise brings reservations and ordering together with the tools restaurants use to run service.
          </p>
        </div>

        <div className={styles.collage}>
          {photos.map(({ file, tile, width, height, alt }) => (
            <Image key={file} className={tile} src={`/mise/stories/${file}.webp`}
              alt={alt} width={width} height={height} unoptimized data-mise-photo="" />
          ))}
        </div>
      </div>

      <div className={styles.story}>
        <Image className={styles.storyImage} src="/mise/stories/terrace-dining.webp"
          alt="" width={547} height={365} unoptimized data-mise-photo="" />
        <div className={styles.copy}>
          <p className={styles.label}>For diners</p>
          <h3>Make a night of it, or bring dinner home.</h3>
          <p>
            Choose a restaurant and browse its menu. If you’re eating out, check table availability and
            reserve for your group. If you’re staying in, order for pickup or delivery and see the status
            of your order in one place.
          </p>
          <Link className={styles.storyLink} href="/management/sign-in">
            Customer sign-in <ArrowRight size={17} aria-hidden="true" />
          </Link>
        </div>
      </div>

      <div className={`${styles.story} ${styles.manager}`}>
        <Image className={styles.storyImage} src="/mise/kitchen-pass.webp"
          alt="A chef finishing a plated dish at the kitchen pass" width={1200} height={800} unoptimized data-mise-photo="" />
        <div className={styles.copy}>
          <p className={styles.label}>For managers</p>
          <h3>See what’s happening across service.</h3>
          <p>
            Update menus, manage reservations, and keep track of orders and payments. Open Revenue &amp;
            Analytics to see how each location performed, then use the manager demo to try those tools with sample data.
          </p>
          <Link className={styles.storyLink} href="/management/manager-entry">
            Manager workspace <ArrowRight size={17} aria-hidden="true" />
          </Link>
        </div>
      </div>
    </section>
  );
}
