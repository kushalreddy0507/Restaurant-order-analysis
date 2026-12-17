import type { ReactNode } from "react";
import Image from "next/image";
import clsx from "clsx";
import { ArrowRight, Check, CircleAlert, Heart, Leaf, Wine } from "lucide-react";
import type { MenuItem } from "@/lib/management/model";
import { dishPhoto, dishPhotoCredit } from "./dish-photography";

export function Panel({ children, className }: { children: ReactNode; className?: string }) {
  return <section className={clsx("mg-panel", className)}>{children}</section>;
}

export function PanelHeading({ title, hint, action }: { title: string; hint?: string; action?: ReactNode }) {
  return (
    <div className="mg-panel-heading">
      <div><h2>{title}</h2>{hint ? <p>{hint}</p> : null}</div>
      {action}
    </div>
  );
}

export function StatusPill({ children, tone = "neutral" }: { children: ReactNode; tone?: "neutral" | "green" | "amber" | "blue" | "red" | "purple" }) {
  return <span className={`mg-pill mg-pill-${tone}`}>{children}</span>;
}

export function VegMark({ isVeg }: { isVeg: boolean }) {
  return <span className={`mg-veg ${isVeg ? "is-veg" : "is-nonveg"}`} title={isVeg ? "Vegetarian" : "Non-vegetarian"}><span /></span>;
}

export function ItemCard({ item, countSold, ribbon, countInCart = 0, isFavourite, onToggleFavourite, onAdd, onRemove }: {
  item: MenuItem;
  countSold?: number;
  ribbon?: string;
  countInCart?: number;
  isFavourite: boolean;
  onToggleFavourite: () => void;
  onAdd: () => void;
  onRemove: () => void;
}) {
  const outOfStock = item.stockQuantity <= 0;
  const cartAtStockLimit = countInCart >= item.stockQuantity;
  const photo = dishPhoto(item.name);
  const photoCredit = dishPhotoCredit(item.name);
  return (
    <article className={`mg-item-card ${outOfStock ? "is-out-of-stock" : ""}`}>
      <div className="mg-item-art">
        {photo ? <Image className="mg-item-photo" src={photo} alt={item.name} fill unoptimized loading="lazy" /> : <span className="mg-item-emoji" aria-hidden="true">{item.emoji}</span>}
        {photoCredit ? <div className="mg-photo-credit"><a href={photoCredit.sourceUrl} target="_blank" rel="noreferrer" title={`${photoCredit.title} · ${photoCredit.creator}`}>Photo: {photoCredit.creator}</a>{photoCredit.licenseUrl ? <a href={photoCredit.licenseUrl} target="_blank" rel="noreferrer" title={photoCredit.license}>{photoCredit.licenseLabel}</a> : <span>{photoCredit.licenseLabel}</span>}</div> : null}
        <button className={`mg-heart ${isFavourite ? "is-active" : ""}`} onClick={onToggleFavourite} aria-label={isFavourite ? "Remove from favourites" : "Add to favourites"}>
          <Heart size={17} fill={isFavourite ? "currentColor" : "none"} />
        </button>
        {ribbon ? <span className={`mg-item-ribbon ${ribbon.includes("Special") ? "chef" : "favourite"}`}>{ribbon}</span> : null}
        {item.isBar ? <span className="mg-item-kind"><Wine size={12} /> Bar</span> : null}
      </div>
      <div className="mg-item-info">
        <div className="mg-item-title-row"><VegMark isVeg={item.isVeg} /><h3>{item.name}</h3></div>
        <div className="mg-item-meta"><span>{item.category}</span>{typeof countSold === "number" ? <span>{countSold} sold</span> : null}</div>
        {item.description ? <p className="mg-item-description">{item.description}</p> : null}
        <div className="mg-item-tags">{item.tags.map((tag) => <span key={tag}>{tag}</span>)}</div>
        {(item.dietaryTags ?? []).length ? <div className="mg-item-diet-tags">{item.dietaryTags.map((tag) => <span key={tag}>{tag}</span>)}</div> : null}
        <p className={`mg-allergen-status ${item.allergenInfoVerified ? "is-verified" : ""}`}>{item.allergenInfoVerified ? (item.allergens?.length ? `Contains: ${item.allergens.join(", ")}` : "Allergen details checked") : "Allergen details not yet confirmed"}</p>
        <div className="mg-item-buy">
          <div><strong>₹{item.price}</strong><small className={outOfStock ? "mg-out" : ""}>{outOfStock ? "Out of stock" : `${item.stockQuantity} available`}</small></div>
          {countInCart > 0 && !outOfStock ? <div className="mg-card-quantity" aria-label={`${countInCart} ${item.name} in cart`}><button onClick={onRemove} aria-label={`Remove one ${item.name}`}>−</button><span>{countInCart}</span><button onClick={onAdd} disabled={cartAtStockLimit} aria-label={`Add one ${item.name}`}>+</button></div> : <button className="mg-btn mg-btn-primary mg-add-btn" onClick={onAdd} disabled={outOfStock}>{outOfStock ? "Sold out" : <><span>Add</span><ArrowRight size={15} /></>}</button>}
        </div>
      </div>
    </article>
  );
}

export function MetricCard({ label, value, note, icon, tone = "green" }: { label: string; value: string; note: string; icon: ReactNode; tone?: string }) {
  return <article className="mg-metric-card"><div className={`mg-metric-icon ${tone}`}>{icon}</div><p>{label}</p><strong>{value}</strong><small>{note}</small></article>;
}

export function Notice({ children, tone = "info" }: { children: ReactNode; tone?: "info" | "success" | "warning" }) {
  return <div className={`mg-notice mg-notice-${tone}`}>{tone === "success" ? <Check size={17} /> : <CircleAlert size={17} />}{children}</div>;
}

export function VegLegend() {
  return <span className="mg-legend"><Leaf size={14} /> Veg mark shown on each dish</span>;
}
