"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { ArrowRight, BadgeCheck, CalendarHeart, Check, CircleAlert, Clock3, Copy, Gift, Heart, LoaderCircle, MapPin, RefreshCw, Sparkles, Star } from "lucide-react";
import { apiClient, apiErrorMessage } from "@/lib/management/api-client";
import type { Restaurant } from "@/lib/management/model";
import styles from "./customer-account.module.css";

const DIETS = ["Vegetarian", "Vegan", "Gluten-free", "Dairy-free", "Jain", "Pescatarian"];
const ALLERGENS = ["Peanuts", "Tree nuts", "Milk", "Eggs", "Wheat / gluten", "Soy", "Sesame", "Fish", "Shellfish"];
type Profile = { id: string; name: string; email: string; phone: string | null; dietaryPreferences: string[]; allergens: string[]; preferredRestaurant: string | null; preferredSeating: string | null; birthday: string | null; anniversary: string | null };
type Loyalty = { points: number; lifetimePoints: number; tier: string; nextTier: string | null; nextTierAt: number | null; progress: number };
type Reward = { id: string; code: string; type: string; title: string; description: string; validFrom: string; expiresAt: string };
type WaitlistEntry = { id: string; restaurantName: string; partySize: number; requestedFor: string; status: string };
type EventInquiry = { id: string; restaurantName: string; occasion: string; guestCount: number; requestedFor: string; status: string };
type GiftCard = { id: string; code?: string; amount: number; balance: number; recipientName: string; status: string };

function ToggleGroup({ label, choices, value, onChange }: { label: string; choices: string[]; value: string[]; onChange: (next: string[]) => void }) {
  return <fieldset className={styles.choiceGroup}><legend>{label}</legend><div>{choices.map((choice) => <label key={choice} className={value.includes(choice) ? styles.choiceActive : ""}><input type="checkbox" checked={value.includes(choice)} onChange={() => onChange(value.includes(choice) ? value.filter((item) => item !== choice) : [...value, choice])} />{choice}</label>)}</div></fieldset>;
}

export function CustomerAccountPanel({ restaurants, onSelectBranch }: { restaurants: Restaurant[]; onSelectBranch: (restaurant: Restaurant) => void }) {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loyalty, setLoyalty] = useState<Loyalty | null>(null);
  const [rewards, setRewards] = useState<Reward[]>([]);
  const [waitlist, setWaitlist] = useState<WaitlistEntry[]>([]);
  const [events, setEvents] = useState<EventInquiry[]>([]);
  const [giftCards, setGiftCards] = useState<GiftCard[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [copied, setCopied] = useState("");

  const load = useCallback(async () => {
    setLoading(true); setError("");
    const results = await Promise.allSettled([
      apiClient.get<{ profile: Profile }>("/customers/me/profile"),
      apiClient.get<{ account: Loyalty; rewards: Reward[] }>("/loyalty/me"),
      apiClient.get<{ entries: WaitlistEntry[] }>("/reservations/waitlist"),
      apiClient.get<{ inquiries: EventInquiry[] }>("/events/bookings"),
      apiClient.get<{ giftCards: GiftCard[] }>("/gift-cards/me"),
    ]);
    if (results[0].status === "fulfilled") setProfile(results[0].value.data.profile);
    if (results[1].status === "fulfilled") { setLoyalty(results[1].value.data.account); setRewards(results[1].value.data.rewards); }
    if (results[2].status === "fulfilled") setWaitlist(results[2].value.data.entries);
    if (results[3].status === "fulfilled") setEvents(results[3].value.data.inquiries);
    if (results[4].status === "fulfilled") setGiftCards(results[4].value.data.giftCards);
    const failure = results.find((result) => result.status === "rejected");
    if (failure?.status === "rejected") setError(apiErrorMessage(failure.reason, "Some account details could not be loaded."));
    setLoading(false);
  }, []);
  useEffect(() => {
    void load();
    const interval = window.setInterval(() => { if (document.visibilityState === "visible") void load(); }, 45_000);
    return () => window.clearInterval(interval);
  }, [load]);

  async function saveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!profile || saving) return;
    setSaving(true); setNotice(""); setError("");
    try {
      const { id, email, ...values } = profile;
      void id; void email;
      const { data } = await apiClient.patch<{ profile: Profile }>("/customers/me/profile", values);
      setProfile(data.profile); setNotice("Your Mise profile is up to date.");
    } catch (failure) { setError(apiErrorMessage(failure, "Your profile could not be saved.")); }
    finally { setSaving(false); }
  }

  async function changeStatus(path: string, id: string, status: string, update: (id: string) => void) {
    setBusyId(id); setError("");
    try { await apiClient.patch(path + "/" + id, { status }); update(id); }
    catch (failure) { setError(apiErrorMessage(failure, "That update could not be saved.")); }
    finally { setBusyId(""); }
  }

  async function copyCode(card: GiftCard) {
    if (!card.code) return;
    try { await navigator.clipboard.writeText(card.code); setCopied(card.id); window.setTimeout(() => setCopied(""), 1800); }
    catch { setError("Copy was unavailable. Select the code to copy it."); }
  }

  async function copyReward(reward: Reward) {
    try { await navigator.clipboard.writeText(reward.code); setCopied(reward.id); window.setTimeout(() => setCopied(""), 1800); }
    catch { setError("Copy was unavailable. Select the reward code to copy it."); }
  }

  function setList(field: "dietaryPreferences" | "allergens", next: string[]) {
    setProfile((current) => current ? { ...current, [field]: next } : current);
  }
  const activeWaitlist = waitlist.filter((entry) => ["WAITING", "NOTIFIED"].includes(entry.status));
  const openEvents = events.filter((entry) => entry.status !== "CANCELLED");
  const activeCards = giftCards.filter((card) => ["ACTIVE", "REDEEMED"].includes(card.status));

  return <section className={styles.section} id="your-mise" aria-labelledby="mise-account-title">
    <div className={styles.heading}><div><span className={styles.eyebrow}><Sparkles size={14} /> YOUR MISE · MADE PERSONAL</span><h2 id="mise-account-title">A little more <em>like you.</em></h2><p>Your preferences, rewards, and plans stay with your account.</p></div><button type="button" className={styles.refresh} onClick={() => void load()} disabled={loading}><RefreshCw size={15} /> Refresh updates</button></div>
    {error ? <p className={styles.alert} role="alert"><CircleAlert size={16} />{error}</p> : null}
    {notice ? <p className={styles.notice} role="status"><Check size={16} />{notice}</p> : null}
    {loading && !profile ? <p className={styles.loading} role="status"><LoaderCircle size={18} /> Loading your Mise details…</p> : null}
    {profile ? <div className={styles.grid}>
      <article className={styles.club}>
        <div className={styles.clubTop}><span><Star size={17} fill="currentColor" /></span><b>MISE CLUB</b><BadgeCheck size={17} /></div>
        <p>Your table has good taste.</p><strong>{loyalty?.points ?? 0}<small> points</small></strong>
        <div className={styles.tier}><span>{loyalty?.tier ?? "Mise Member"}</span><span>{loyalty?.nextTier ? (loyalty.lifetimePoints + " / " + loyalty.nextTierAt + " to " + loyalty.nextTier) : "Top tier"}</span></div>
        <div className={styles.progress}><i style={{ width: (loyalty?.progress ?? 0) + "%" }} /></div>
        <small className={styles.clubNote}>Earn at least 1 point per ₹100 on served or delivered orders, plus 5 points when a reservation is completed.</small>
        {rewards.map((reward) => <div className={styles.reward} key={reward.id}><strong>{reward.title}</strong><small>{reward.description} Valid through {new Date(reward.expiresAt).toLocaleDateString("en-IN", { dateStyle: "medium" })}.</small><button type="button" onClick={() => void copyReward(reward)}>{copied === reward.id ? "Copied" : "Copy treat code"}</button><code>{reward.code}</code></div>)}
      </article>
      <article className={styles.profile}>
        <div className={styles.cardHeading}><span><Heart size={17} /></span><div><h3>Your dining profile</h3><p>Remember the things that make a visit yours.</p></div></div>
        <form onSubmit={(event) => void saveProfile(event)}>
          <div className={styles.fields}>
            <label>Your name<input value={profile.name} onChange={(event) => setProfile({ ...profile, name: event.target.value })} minLength={2} maxLength={100} required /></label>
            <label>Phone<input value={profile.phone ?? ""} onChange={(event) => setProfile({ ...profile, phone: event.target.value || null })} type="tel" maxLength={24} placeholder="Optional" /></label>
            <label>Birthday<input type="date" value={profile.birthday ?? ""} onChange={(event) => setProfile({ ...profile, birthday: event.target.value || null })} /></label>
            <label>Anniversary<input type="date" value={profile.anniversary ?? ""} onChange={(event) => setProfile({ ...profile, anniversary: event.target.value || null })} /></label>
            <label>Preferred branch<select value={profile.preferredRestaurant ?? ""} onChange={(event) => setProfile({ ...profile, preferredRestaurant: event.target.value || null })}><option value="">Choose later</option>{restaurants.map((restaurant) => <option key={restaurant.id} value={restaurant.id}>{restaurant.name} · {restaurant.city}</option>)}</select></label>
            <label>Seating preference<select value={profile.preferredSeating ?? ""} onChange={(event) => setProfile({ ...profile, preferredSeating: event.target.value || null })}><option value="">No preference</option><option>Quiet corner</option><option>Window</option><option>Outdoor</option><option>Booth</option></select></label>
          </div>
          <ToggleGroup label="I usually enjoy" choices={DIETS} value={profile.dietaryPreferences} onChange={(value) => setList("dietaryPreferences", value)} />
          <ToggleGroup label="Please flag these allergens" choices={ALLERGENS} value={profile.allergens} onChange={(value) => setList("allergens", value)} />
          <p className={styles.privacy}>Allergen details are a guide. Please confirm ingredients with your branch before ordering.</p>
          <button className={styles.save} type="submit" disabled={saving}>{saving ? "Saving…" : "Save my preferences"}<ArrowRight size={15} /></button>
        </form>
      </article>
      <article className={styles.activity}>
        <div className={styles.cardHeading}><span><CalendarHeart size={17} /></span><div><h3>Plans &amp; updates</h3><p>Waitlist and private dining requests.</p></div></div>
        {activeWaitlist.length ? activeWaitlist.map((entry) => <div className={styles.row} key={entry.id}><span className={styles.rowIcon}><Clock3 size={15} /></span><div><strong>{entry.restaurantName} · {entry.partySize} guests</strong><small>{new Date(entry.requestedFor).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}</small><i className={entry.status === "NOTIFIED" ? styles.ready : styles.pending}>{entry.status === "NOTIFIED" ? "A table may be ready · book now" : "Waiting for a table"}</i></div>{entry.status === "WAITING" ? <button type="button" disabled={busyId === entry.id} onClick={() => void changeStatus("/reservations/waitlist", entry.id, "CANCELLED", (id) => setWaitlist((current) => current.map((item) => item.id === id ? { ...item, status: "CANCELLED" } : item)))}>Leave</button> : null}</div>) : <p className={styles.empty}>No active waitlist entries.</p>}
        {openEvents.length ? openEvents.slice(0, 4).map((inquiry) => <div className={styles.row} key={inquiry.id}><span className={styles.rowIcon}><Gift size={15} /></span><div><strong>{inquiry.occasion} · {inquiry.guestCount} guests</strong><small>{inquiry.restaurantName} · {new Date(inquiry.requestedFor).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}</small><i className={styles.pending}>{inquiry.status.toLowerCase()}</i></div>{inquiry.status === "REQUESTED" ? <button type="button" disabled={busyId === inquiry.id} onClick={() => void changeStatus("/events/bookings", inquiry.id, "CANCELLED", (id) => setEvents((current) => current.map((item) => item.id === id ? { ...item, status: "CANCELLED" } : item)))}>Cancel</button> : null}</div>) : <p className={styles.empty}>No event requests yet.</p>}
        {activeWaitlist.some((entry) => entry.status === "NOTIFIED") ? <button type="button" className={styles.branchLink} onClick={() => { const entry = activeWaitlist.find((item) => item.status === "NOTIFIED"); const branch = restaurants.find((item) => item.name === entry?.restaurantName); if (branch) onSelectBranch(branch); }}><MapPin size={14} /> View your branch update<ArrowRight size={14} /></button> : null}
      </article>
      <article className={styles.gifts}>
        <div className={styles.cardHeading}><span><Gift size={17} /></span><div><h3>Gift cards</h3><p>Share a Mise meal with someone you love.</p></div></div>
        {giftCards.some((card) => card.status === "PENDING") ? <p className={styles.pendingNote}>{giftCards.filter((card) => card.status === "PENDING").length} request(s) await payment confirmation.</p> : null}
        {activeCards.length ? activeCards.map((card) => <div className={styles.giftRow} key={card.id}><div><strong>₹{card.balance.toLocaleString("en-IN")} available</strong><small>For {card.recipientName} · ₹{card.amount.toLocaleString("en-IN")} value</small></div>{card.code ? <><button type="button" onClick={() => void copyCode(card)} disabled={card.status === "REDEEMED"}>{copied === card.id ? <><Check size={13} /> Copied</> : <><Copy size={13} /> Copy code</>}</button>{copied !== card.id ? <code>{card.code}</code> : null}</> : null}</div>) : <p className={styles.empty}>Activated cards will appear here.</p>}
      </article>
    </div> : null}
  </section>;
}
