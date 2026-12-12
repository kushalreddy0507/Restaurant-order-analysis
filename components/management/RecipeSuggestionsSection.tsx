"use client";

import { useCallback, useEffect, useState } from "react";
import { ChefHat, LoaderCircle, RefreshCw } from "lucide-react";
import { apiClient, apiErrorMessage } from "@/lib/management/api-client";
import styles from "./recipe-suggestions.module.css";

type RecipeSuggestion = { id: string; customerName: string; city: string; recipeName: string; phone: string; createdAt: string };

export function RecipeSuggestionsSection() {
  const [suggestions, setSuggestions] = useState<RecipeSuggestion[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadSuggestions = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const { data } = await apiClient.get<{ suggestions: RecipeSuggestion[] }>("/recipe-suggestions");
      setSuggestions(data.suggestions);
    } catch (requestError) {
      setError(apiErrorMessage(requestError, "Could not load customer recipe ideas."));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void loadSuggestions(); }, [loadSuggestions]);

  return (
    <section className={styles.page} aria-labelledby="recipe-suggestions-title">
      <header className={styles.header}>
        <span><ChefHat size={17} aria-hidden="true" /> CUSTOMER FEEDBACK</span>
        <h1 id="recipe-suggestions-title">Recipe ideas</h1>
        <p>New dishes customers would like to see on the Mise menu.</p>
      </header>
      {loading ? <div className={styles.state} role="status"><LoaderCircle size={19} /> Loading suggestions…</div> : null}
      {error ? <div className={styles.error} role="alert"><span>{error}</span><button type="button" onClick={() => void loadSuggestions()}><RefreshCw size={15} /> Retry</button></div> : null}
      {!loading && !error && !suggestions.length ? <div className={styles.state}>No recipe ideas have been submitted yet.</div> : null}
      {!loading && !error && suggestions.length ? (
        <>
          <p className={styles.count}>{suggestions.length} recent {suggestions.length === 1 ? "suggestion" : "suggestions"}</p>
          <div className={styles.grid}>
            {suggestions.map((suggestion) => <article className={styles.card} key={suggestion.id}>
              <div className={styles.cardTitle}><ChefHat size={18} aria-hidden="true" /><h2>{suggestion.recipeName}</h2></div>
              <p className={styles.customer}>{suggestion.customerName} <span>·</span> {suggestion.city}</p>
              <a className={styles.phone} href={`tel:${suggestion.phone.replace(/[^+\d]/g, "")}`}>{suggestion.phone}</a>
              <time dateTime={suggestion.createdAt}>{new Date(suggestion.createdAt).toLocaleString()}</time>
            </article>)}
          </div>
        </>
      ) : null}
    </section>
  );
}
