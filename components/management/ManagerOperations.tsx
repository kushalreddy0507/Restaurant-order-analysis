"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { AlertTriangle, ArrowDownToLine, CalendarDays, Check, CircleAlert, Gift, LoaderCircle, RefreshCw, Users } from "lucide-react";
import { apiClient, apiErrorMessage } from "@/lib/management/api-client";
import { currency } from "@/lib/management/analytics";
import { Panel, PanelHeading, StatusPill } from "./ManagementShared";

type Outlet = { id: string; name: string };
type LowStockItem = { id: string; name: string; restaurantId: string; stockQuantity: number; lowStockAt: number; isActive: boolean };
type WaitlistEntry = { id: string; guestName: string; partySize: number; requestedFor: string; status: string; restaurantId: string; restaurantName: string };
type EventInquiry = { id: string; eventType: string; occasion: string; guestCount: number; requestedFor: string; status: string; restaurantId: string; restaurantName: string; notes: string };
type GiftCard = { id: string; amount: number; balance: number; recipientName: string; recipientEmail?: string | null; message?: string; purchaserName: string; status: string; createdAt: string };
type LoyaltySummary = { members: number; pointsOutstanding: number; lifetimePoints: number };
type LoyaltyReward = { id: string; code: string; title: string; customerName: string; description: string; expiresAt: string };

function formattedDate(value: string) {
  return new Date(value).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" });
}

export function ManagerOperations({ demo = false }: { demo?: boolean }) {
  const [outlets, setOutlets] = useState<Outlet[]>([]);
  const [outletId, setOutletId] = useState("");
  const [stock, setStock] = useState<LowStockItem[]>([]);
  const [waitlist, setWaitlist] = useState<WaitlistEntry[]>([]);
  const [events, setEvents] = useState<EventInquiry[]>([]);
  const [giftCards, setGiftCards] = useState<GiftCard[]>([]);
  const [loyalty, setLoyalty] = useState<LoyaltySummary | null>(null);
  const [rewards, setRewards] = useState<LoyaltyReward[]>([]);
  const [rewardCode, setRewardCode] = useState("");
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const load = useCallback(async () => {
    if (demo) { setLoading(false); return; }
    setLoading(true); setError("");
    try {
      const { data } = await apiClient.get<{ restaurants: Outlet[] }>("/restaurants", { params: { limit: 100 } });
      setOutlets(data.restaurants);
      setOutletId((current) => data.restaurants.some((outlet) => outlet.id === current) ? current : data.restaurants[0]?.id ?? "");
    } catch (failure) { setError(apiErrorMessage(failure, "Restaurant operations could not be loaded.")); }
    finally { setLoading(false); }
  }, [demo]);
  useEffect(() => { void load(); }, [load]);

  useEffect(() => {
    if (demo || !outletId) return;
    let active = true;
    setLoading(true); setError("");
    Promise.all([
      apiClient.get<{ items: LowStockItem[] }>("/admin/menu-items", { params: { restaurantId: outletId, limit: 200 } }),
      apiClient.get<{ entries: WaitlistEntry[] }>("/reservations/waitlist", { params: { restaurantId: outletId } }),
      apiClient.get<{ inquiries: EventInquiry[] }>("/events/bookings", { params: { restaurantId: outletId } }),
      apiClient.get<{ giftCards: GiftCard[] }>("/gift-cards"),
      apiClient.get<{ summary: LoyaltySummary }>("/loyalty/members"),
      apiClient.get<{ rewards: LoyaltyReward[] }>("/loyalty/rewards"),
    ]).then(([menuResult, waitlistResult, eventsResult, cardsResult, loyaltyResult, rewardResult]) => {
      if (!active) return;
      setStock(menuResult.data.items.filter((item) => item.isActive && item.stockQuantity <= item.lowStockAt).sort((a, b) => a.stockQuantity - b.stockQuantity));
      setWaitlist(waitlistResult.data.entries.filter((entry) => ["WAITING", "NOTIFIED"].includes(entry.status)));
      setEvents(eventsResult.data.inquiries.filter((inquiry) => inquiry.status === "REQUESTED"));
      setGiftCards(cardsResult.data.giftCards.filter((card) => card.status === "PENDING"));
      setLoyalty(loyaltyResult.data.summary);
      setRewards(rewardResult.data.rewards);
    }).catch((failure) => { if (active) setError(apiErrorMessage(failure, "Some guest or stock information could not be loaded.")); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [demo, outletId]);

  async function act(id: string, path: string, body: unknown, message: string, refresh = true) {
    setBusyId(id); setError(""); setNotice("");
    try {
      await apiClient.patch(path, body);
      setNotice(message);
      if (refresh) await reloadRecords();
    } catch (failure) { setError(apiErrorMessage(failure, "That operation could not be saved.")); }
    finally { setBusyId(""); }
  }

  async function reloadRecords() {
    if (!outletId) return;
    const results = await Promise.allSettled([
      apiClient.get<{ items: LowStockItem[] }>("/admin/menu-items", { params: { restaurantId: outletId, limit: 200 } }),
      apiClient.get<{ entries: WaitlistEntry[] }>("/reservations/waitlist", { params: { restaurantId: outletId } }),
      apiClient.get<{ inquiries: EventInquiry[] }>("/events/bookings", { params: { restaurantId: outletId } }),
      apiClient.get<{ giftCards: GiftCard[] }>("/gift-cards"),
      apiClient.get<{ summary: LoyaltySummary }>("/loyalty/members"),
      apiClient.get<{ rewards: LoyaltyReward[] }>("/loyalty/rewards"),
    ]);
    if (results[0].status === "fulfilled") setStock(results[0].value.data.items.filter((item) => item.isActive && item.stockQuantity <= item.lowStockAt).sort((a, b) => a.stockQuantity - b.stockQuantity));
    if (results[1].status === "fulfilled") setWaitlist(results[1].value.data.entries.filter((entry) => ["WAITING", "NOTIFIED"].includes(entry.status)));
    if (results[2].status === "fulfilled") setEvents(results[2].value.data.inquiries.filter((inquiry) => inquiry.status === "REQUESTED"));
    if (results[3].status === "fulfilled") setGiftCards(results[3].value.data.giftCards.filter((card) => card.status === "PENDING"));
    if (results[4].status === "fulfilled") setLoyalty(results[4].value.data.summary);
    if (results[5].status === "fulfilled") setRewards(results[5].value.data.rewards);
  }

  async function restock(item: LowStockItem) {
    setBusyId(item.id); setError(""); setNotice("");
    try {
      await apiClient.patch("/admin/menu-items/" + item.id + "/stock", { delta: 10, kind: "PURCHASE", reason: "Manager restock from low-stock alert" });
      setNotice(item.name + " restocked by 10 units.");
      await reloadRecords();
    } catch (failure) { setError(apiErrorMessage(failure, "Stock could not be updated.")); }
    finally { setBusyId(""); }
  }

  async function redeemReward(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!rewardCode.trim()) return;
    setBusyId("reward"); setError(""); setNotice("");
    try {
      const { data } = await apiClient.post<{ reward: { customerName: string; title: string } }>("/loyalty/rewards/redeem", { code: rewardCode.trim() });
      setNotice(data.reward.title + " redeemed for " + data.reward.customerName + ".");
      setRewardCode("");
      await reloadRecords();
    } catch (failure) { setError(apiErrorMessage(failure, "That reward code could not be redeemed.")); }
    finally { setBusyId(""); }
  }

  return <div className="mg-content-page">
    <div className="mg-page-heading"><div><span className="mg-kicker">THE DETAILS THAT KEEP MISE IN MOTION</span><h1>Guest &amp; stock</h1><p>Take care of kitchen availability, guest requests, and Mise Club activity.</p></div><button type="button" className="mg-btn mg-btn-ghost" onClick={() => { void load(); void reloadRecords(); }} disabled={loading}><RefreshCw size={15} /> Refresh</button></div>
    {demo ? <Panel><PanelHeading title="Live guest operations" hint="Sign in with a manager account to review real branch inventory, requests, and gift card payments." /><p className="px-5 pb-5 text-sm text-[var(--muted)]">This demo workspace uses sample analytics. Guest details and gift card requests are only available in the live manager window.</p></Panel> : <>
      {outlets.length ? <label className="mg-operation-outlet">Branch<select className="mg-simple-select" value={outletId} onChange={(event) => setOutletId(event.target.value)}>{outlets.map((outlet) => <option key={outlet.id} value={outlet.id}>{outlet.name}</option>)}</select></label> : null}
      {notice ? <p className="mg-inline-success" role="status"><Check size={15} />{notice}</p> : null}
      {error ? <p className="mg-error-message" role="alert"><CircleAlert size={15} />{error}<button type="button" className="mg-btn mg-btn-ghost" onClick={() => { void load(); void reloadRecords(); }}>Retry</button></p> : null}
      {loading ? <p className="mg-loading" role="status"><LoaderCircle size={18} /> Loading guest and stock details…</p> : <>
        <div className="mg-operations-summary">
          <article><span><Users size={16} /></span><small>Mise Club members</small><strong>{loyalty?.members ?? 0}</strong></article>
          <article><span><Gift size={16} /></span><small>Points outstanding</small><strong>{(loyalty?.pointsOutstanding ?? 0).toLocaleString("en-IN")}</strong></article>
          <article><span><AlertTriangle size={16} /></span><small>Stock alerts</small><strong>{stock.length}</strong></article>
        </div>
        <div className="mg-operations-grid">
          <Panel><PanelHeading title="Low-stock watch" hint="Menu items at or below their restock level." />
            {stock.length ? <div className="mg-operation-list">{stock.map((item) => <article key={item.id}><span className="mg-operation-icon warning"><ArrowDownToLine size={16} /></span><div><strong>{item.name}</strong><small>{item.stockQuantity} in stock · alert at {item.lowStockAt}</small></div><button type="button" className="mg-btn mg-btn-ghost" disabled={busyId === item.id} onClick={() => void restock(item)}>{busyId === item.id ? "Saving…" : "Restock +10"}</button></article>)}</div> : <p className="mg-operations-empty">All active menu items are above their low-stock levels.</p>}
          </Panel>
          <Panel><PanelHeading title="Guest waitlist" hint="Notify the next guest when a suitable table opens." />
            {waitlist.length ? <div className="mg-operation-list">{waitlist.map((entry) => <article key={entry.id}><span className="mg-operation-icon"><Users size={16} /></span><div><strong>{entry.guestName} · {entry.partySize} guests</strong><small>{formattedDate(entry.requestedFor)} · {entry.status}</small></div>{entry.status === "WAITING" ? <button type="button" className="mg-btn mg-btn-ghost" disabled={busyId === entry.id} onClick={() => void act(entry.id, "/reservations/waitlist/" + entry.id, { status: "NOTIFIED" }, "Guest notified from the waitlist.")}>Notify</button> : <StatusPill tone="green">Notified</StatusPill>}</article>)}</div> : <p className="mg-operations-empty">No guests are waiting for a table at this branch.</p>}
          </Panel>
          <Panel><PanelHeading title="Private dining & events" hint="Review and confirm guest event requests." />
            {events.length ? <div className="mg-operation-list">{events.map((inquiry) => <article key={inquiry.id}><span className="mg-operation-icon"><CalendarDays size={16} /></span><div><strong>{inquiry.occasion} · {inquiry.guestCount} guests</strong><small>{inquiry.eventType.replaceAll("_", " ")} · {formattedDate(inquiry.requestedFor)}</small>{inquiry.notes ? <small>{inquiry.notes}</small> : null}</div><div className="mg-operation-actions"><button type="button" className="mg-btn mg-btn-primary" disabled={busyId === inquiry.id} onClick={() => void act(inquiry.id, "/events/bookings/" + inquiry.id, { status: "CONFIRMED" }, "Event request confirmed.")}>Confirm</button><button type="button" className="mg-btn mg-btn-ghost" disabled={busyId === inquiry.id} onClick={() => void act(inquiry.id, "/events/bookings/" + inquiry.id, { status: "DECLINED" }, "Event request declined.")}>Decline</button></div></article>)}</div> : <p className="mg-operations-empty">There are no event requests to review.</p>}
          </Panel>
          <Panel><PanelHeading title="Gift card requests" hint="Confirm payment before activating a stored-value code." />
            {giftCards.length ? <div className="mg-operation-list">{giftCards.map((card) => <article key={card.id}><span className="mg-operation-icon"><Gift size={16} /></span><div><strong>{currency(card.amount)} for {card.recipientName}</strong><small>Requested by {card.purchaserName} · {formattedDate(card.createdAt)}</small>{card.recipientEmail ? <small>Recipient: {card.recipientEmail}</small> : null}{card.message ? <small>“{card.message}”</small> : null}</div><button type="button" className="mg-btn mg-btn-primary" disabled={busyId === card.id} onClick={() => void act(card.id, "/gift-cards/" + card.id + "/activate", {}, "Gift card activated. The code is now available in the purchaser’s Mise account.")}>Confirm paid &amp; activate</button></article>)}</div> : <p className="mg-operations-empty">No gift cards are waiting for payment confirmation.</p>}
          </Panel>
          <Panel><PanelHeading title="Mise Club" hint="Your guests are building a reason to come back." />
            <div className="mg-loyalty-total"><strong>{loyalty?.lifetimePoints.toLocaleString("en-IN") ?? 0}</strong><span> lifetime points earned by your members</span></div>
            {loyalty?.members ? <LoyaltyMembers /> : <p className="mg-operations-empty">Mise Club activity will appear after your first customer order is completed.</p>}
            <form className="mg-reward-redeem" onSubmit={(event) => void redeemReward(event)}><label>Redeem a birthday or anniversary treat<input value={rewardCode} onChange={(event) => setRewardCode(event.target.value)} placeholder="MISE-BDAY-XXXXXXXX" maxLength={40} /></label><button type="submit" className="mg-btn mg-btn-primary" disabled={busyId === "reward" || !rewardCode.trim()}>{busyId === "reward" ? "Checking…" : "Redeem treat"}</button></form>
            {rewards.length ? <div className="mg-loyalty-rewards"><strong>Available celebration treats</strong>{rewards.slice(0, 8).map((reward) => <div key={reward.id}><span>{reward.customerName} · {reward.title}<small>Expires {new Date(reward.expiresAt).toLocaleDateString("en-IN", { dateStyle: "medium" })}</small></span><code>{reward.code}</code></div>)}</div> : <p className="mg-operations-empty">No celebration treats are waiting to be used.</p>}
          </Panel>
        </div>
      </>}
    </>}
  </div>;
}

function LoyaltyMembers() {
  const [members, setMembers] = useState<Array<{ id: string; name: string; points: number; lifetimePoints: number; tier: string }>>([]);
  useEffect(() => { let active = true; apiClient.get<{ members: typeof members }>("/loyalty/members").then(({ data }) => { if (active) setMembers(data.members.slice(0, 8)); }).catch(() => undefined); return () => { active = false; }; }, []);
  return <div className="mg-loyalty-members">{members.map((member) => <div key={member.id}><span>{member.name}</span><small>{member.tier} · {member.lifetimePoints.toLocaleString("en-IN")} lifetime</small><strong>{member.points}</strong></div>)}</div>;
}
