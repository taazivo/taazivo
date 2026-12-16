"use client";

import { StoreLoader } from "@/components/StoreLoader";

import { NavigationLink as Link } from "@/components/NavigationLink";

import { CmsOptionalActions, CmsHeroPhoto, CmsText } from "@/components/WebsiteCms";
import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from "react";
import {
  ArrowDown, ArrowRight, ArrowUp, BarChart3, Bell, CalendarDays, ChevronDown, CircleHelp, Clock3,
  LayoutGrid, Package, Search, ShieldCheck, ShoppingCart, Tag, TrendingUp, Trophy,
} from "lucide-react";
import { PriceSparkline, PriceTrendChart } from "@/components/PriceTrendChart";
import { StorefrontService } from "@/components/StorefrontParts";
import { HeroUnderline } from "@/components/TaazivoIllustrations";
import { TrackerAlerts } from "@/components/TrackerAlerts";
import { useStorefrontCatalog } from "@/components/useStorefrontCatalog";
import { currentMoves, priceInsights, weekdays } from "@/lib/priceInsights";
import {
  dateLabel, matchesProduce, money, priceChange, priceSeries, productName, productPhoto,
  productUrl, unitName, type PriceHistoryRow, type StorefrontProduct,
} from "@/lib/storefrontCatalog";
import "../home.css";
import "./tracker.css";

const featuredIds = ["tomato", "onion", "potato", "banana", "apple", "coriander"];
const watchlistKey = "taazivo-price-watchlist-v1";
const ranges = [7, 30, 90];
const how = [
  { Icon: Search, title: "Search Produce", text: "Find any fruit or vegetable you want to track." },
  { Icon: TrendingUp, title: "View Trend", text: "See price changes and compare time ranges." },
  { Icon: BarChart3, title: "Compare Prices", text: "Check category trends and find the biggest drops." },
  { Icon: Bell, title: "Set Alerts", text: "Save a target price for your regular items." },
];
const faqs = [
  ["How often are prices updated?", "The tracker displays the latest date available in the catalog. The update card shows that date when it is available."],
  ["Are prices market-linked?", "Taazivo’s price changes reflect market rates, seasonality, and availability."],
  ["Can I track multiple items?", "Yes. Use Track on any product to add it to your personal price watchlist."],
  ["When are alerts checked?", "Saved alerts are checked at your selected frequency while this page is open on this device. Matches appear in the alert panel."],
];

export default function PriceTracker() {
  const { items, rows, loading, error } = useStorefrontCatalog({ history: true, refreshMs: 60_000 });
  const [selectedId, setSelectedId] = useState("tomato");
  const [range, setRange] = useState(7);
  const [query, setQuery] = useState("");
  const [searchMessage, setSearchMessage] = useState("");
  const [watchlist, setWatchlist] = useState<string[]>([]);
  const searchField = useRef<HTMLInputElement>(null);
  const item = items.find((entry) => entry.id === selectedId) ?? items[0];
  const stats = useMemo(() => currentMoves(items), [items]);
  const insight = useMemo(() => priceInsights(items, rows), [items, rows]);
  const trend = item ? priceSeries(item, rows, range) : null;
  const timeWindow = trend?.points.map((point) => point.price) ?? [];
  const average = timeWindow.reduce((sum, price) => sum + price, 0) / timeWindow.length;
  const featured = featuredIds.flatMap((id) => items.find((entry) => entry.id === id) ?? []);
  const saved = watchlist.flatMap((id) => items.find((entry) => entry.id === id) ?? []);
  const newest = items.flatMap((entry) => entry.updatedOn ? [entry.updatedOn] : []).sort().at(-1);
  const popular = [...new Map([...featured, ...items].map((entry) => [entry.id, entry])).values()];
  const lookup = query.trim().toLowerCase();
  const matches = lookup ? popular.filter((entry) => matchesProduce(entry, lookup)) : [];
  const onions = items.find((entry) => entry.id === "onion");
  const potatoes = items.find((entry) => entry.id === "potato");
  const compare = onions && potatoes && unitName(onions) === unitName(potatoes) ? [onions, potatoes] : [];

  useEffect(() => {
    const requested = new URLSearchParams(window.location.search).get("product");
    if (requested) setSelectedId(requested);
    try {
      const ids = JSON.parse(localStorage.getItem(watchlistKey) ?? "[]");
      if (Array.isArray(ids)) setWatchlist(ids.filter((id) => typeof id === "string"));
    } catch { /* An empty watchlist is available in this tab. */ }
  }, []);

  function choose(product: StorefrontProduct) {
    setSelectedId(product.id);
    setQuery("");
    setSearchMessage("");
    const url = new URL(window.location.href);
    url.searchParams.set("product", product.id);
    window.history.replaceState(null, "", url);
    document.getElementById("price-trend")?.scrollIntoView({ block: "start" });
  }

  function submitSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!matches.length) { setSearchMessage("No produce matches that search."); return; }
    choose(matches[0]);
  }

  function track(id: string) {
    const next = watchlist.includes(id) ? watchlist.filter((entry) => entry !== id) : [...watchlist, id];
    setWatchlist(next);
    try { localStorage.setItem(watchlistKey, JSON.stringify(next)); } catch { /* Keep the watchlist available in this tab. */ }
  }

  return <div className="taazivo-home tracker-page">
    <StorefrontService />
    <main>
        {loading && <StoreLoader label="Loading prices" />}
      <section className="tracker-lead" aria-labelledby="tracker-title">
        <div className="tracker-lead-copy">
          <span className="home-eyebrow"><TrendingUp aria-hidden="true" /><CmsText page="tracker" field="label">Track Daily Prices</CmsText></span>
          <h1 id="tracker-title" className="feature-hero-title"><CmsText page="tracker" field="heading">Smart Price Tracker<br />for <em>Fresh Produce<HeroUnderline /></em></CmsText></h1>
          <p><CmsText page="tracker" field="description">Track daily price changes, compare trends, and find the best time to buy your favourite fruits and vegetables.</CmsText></p>
          <CmsOptionalActions page="tracker" />
        </div>
        <CmsHeroPhoto page="tracker" pictureClassName="tracker-lead-image" mobileSrc="/images/taazivo/tracker/banner-mobile.webp" src="/images/taazivo/tracker/banner-desktop.webp" />
        <div className="tracker-lead-search">
          <form className="tracker-search" onSubmit={submitSearch} role="search">
            <label htmlFor="tracker-search"><Search /><span className="tracker-sr">Search produce</span></label>
            <input autoComplete="off" id="tracker-search" ref={searchField} type="search" placeholder="Search produce (e.g. Tomato, Onion, Potato…)" value={query}
              onChange={(event) => { setQuery(event.target.value); setSearchMessage(""); }} required />
            <button type="submit" className="home-button home-primary">Search</button>
            {matches.length > 0 && <ul className="tracker-search-results" aria-label="Matching produce">
              {matches.slice(0, 5).map((entry) => <li key={entry.id}><button type="button" onClick={() => choose(entry)}>
                <img src={productPhoto(entry)} alt="" />{productName(entry)}<ArrowRight />
              </button></li>)}
            </ul>}
          </form>
          {searchMessage && <p className="tracker-search-message" role="status">{searchMessage}</p>}
        </div>
        <div className="tracker-lead-quick" role="group" aria-label="Quick search">
          <strong>Quick Search</strong>
          {featured.slice(0, 4).map((entry) => <button type="button" key={entry.id} onClick={() => choose(entry)}>
            <img src={productPhoto(entry)} alt="" />{productName(entry).split(" / ")[0]}
          </button>)}
        </div>
      </section>

      <div className="home-shell tracker-content">
        <section className="tracker-overview" aria-label="Market summary">
          <Metric Icon={Package} value={loading || error ? "—" : String(items.length)} title="Items Tracked" />
          <Metric Icon={ArrowDown} value={stats.drops[0] ? `${Math.abs(priceChange(stats.drops[0]))}%` : "—"} title="Biggest Drop Today" note={stats.drops[0] && productName(stats.drops[0])} />
          <Metric Icon={TrendingUp} value={stats.rises[0] ? `${priceChange(stats.rises[0])}%` : "—"} title="Biggest Rise Today" note={stats.rises[0] && productName(stats.rises[0])} rising />
          <Metric Icon={Tag} value={stats.bestBuy ? `₹${money(stats.bestBuy.price)}/kg` : "—"} title="Best Buy Today" note={stats.bestBuy && productName(stats.bestBuy)} />
          <Metric Icon={Clock3} value={newest ? dateLabel.format(new Date(newest)) : "—"} title={newest ? "Last Price Update" : "Live update unavailable"} />
        </section>

        <section className="tracker-trends" id="price-trend" aria-label="Price charts">
          {item && trend ? <article className="tracker-panel tracker-trend-primary">
            <div className="tracker-trend-header">
              <span><img src={productPhoto(item)} alt="" /><span><h2>{productName(item)} Price Trend</h2><p>Track how the price has changed over time.</p></span></span>
              <div className="tracker-range" role="group" aria-label="Chart time range">
                {ranges.map((days) => <button type="button" key={days} aria-pressed={range === days} onClick={() => setRange(days)}>{days}D</button>)}
              </div>
            </div>
            <PriceTrendChart series={[{ name: productName(item), points: trend.points }]} unit={unitName(item)} title={`${productName(item)}, ${range}-day price trend`} />
            <div className="tracker-trend-actions">
              <button type="button" className="home-pill" aria-pressed={watchlist.includes(item.id)} onClick={() => track(item.id)}>
                <Bell />{watchlist.includes(item.id) ? "Tracking this item" : "Track this item"}
              </button>
            </div>
            <div className="tracker-facts">
              <Metric Icon={Tag} value={`₹${money(item.price)}/${unitName(item)}`} title="Current Price" note={priceChange(item) ? `${priceChange(item) > 0 ? "↑" : "↓"} ${Math.abs(priceChange(item))}%` : undefined} />
              <Metric Icon={ArrowDown} value={timeWindow.length ? `₹${money(Math.min(...timeWindow))}/${unitName(item)}` : "—"} title="Lowest Price" note={`Last ${range} days`} />
              <Metric Icon={ArrowUp} value={timeWindow.length ? `₹${money(Math.max(...timeWindow))}/${unitName(item)}` : "—"} title="Highest Price" note={`Last ${range} days`} rising />
              <Metric Icon={BarChart3} value={timeWindow.length ? `₹${money(average)}/${unitName(item)}` : "—"} title="Average Price" note={`Last ${range} days`} />
            </div>
          </article> : <article className="tracker-panel tracker-empty" role="status">{loading ? "Loading prices…" : error ? "Prices are temporarily unavailable." : "No produce is available to track."}</article>}
          <div className="tracker-side-trends">
            <article className="tracker-panel tracker-comparison">
              <h3>Onion vs Potato Price Trend</h3><p>Compare price changes for two popular items.</p>
              <PriceTrendChart compact unit={compare[0] ? unitName(compare[0]) : "kg"} title="Onion versus potato"
                series={compare.map((entry, index) => ({ name: productName(entry), points: priceSeries(entry, rows, 7).points, color: index === 0 ? "#95309b" : "#b78005" }))} />
            </article>
            <article className="tracker-panel tracker-movement">
              <h3>Category-wise Average Movement</h3><p>Recorded price changes over the last 7 days.</p>
              <BarSummary labels={insight.groups.map((group) => group.name)} values={insight.groups.map((group) => group.movement)} movement />
            </article>
          </div>
        </section>

        <section className="tracker-section">
          <SectionTitle title={<>Today’s Biggest <em>Price Drops</em></>} text="Items with the highest reductions from their previous listed price.">
            <Link className="home-pill" href="/shop?deals=1">View All Price Drops<ArrowRight /></Link>
          </SectionTitle>
          {stats.drops.length ? <div className="tracker-drops">{stats.drops.slice(0, 4).map((entry) => <ProduceCard key={entry.id} product={entry} rows={rows} drop />)}</div> :
            <div className="tracker-panel tracker-empty">No price drops in the latest catalog.</div>}
        </section>

        <section className="tracker-section tracker-popular" id="popular-produce">
          <SectionTitle title={<>Popular Items <em>to Track</em></>} text="Quickly track price trends and watch your regular produce.">
            <button className="home-pill" type="button" onClick={() => searchField.current?.focus()}>Track More Produce<ArrowRight /></button>
          </SectionTitle>
          <div className="tracker-popular-grid">{featured.map((entry) => <ProduceCard key={entry.id} product={entry} rows={rows} tracked={watchlist.includes(entry.id)} onTrack={() => track(entry.id)} />)}</div>
        </section>

        <section className="tracker-section tracker-insights">
          <SectionTitle title={<>Price <em>Insights</em></>} text="Key takeaways to help you shop smarter and save more." />
          <div className="tracker-insight-grid">
            <Metric Icon={BarChart3} value="Market-Linked Updates" title="Compare changes in the latest priced catalog." />
            <Metric Icon={CalendarDays} value="Best Savings Day" title={insight.bestDay ? `${insight.bestDay} had the best observed savings.` : "More price history is needed."} />
            <Metric Icon={ShieldCheck} value="Stable-Price Items" title={insight.stable.length ? insight.stable.slice(0, 3).map((entry) => productName(entry).split(" / ")[0]).join(", ") : "More price history is needed."} />
          </div>
        </section>

        <section className="tracker-section tracker-compare">
          <SectionTitle title={<>Compare <em>Price Trends</em></>} text="See how categories are moving and spot patterns in the recorded prices." />
          <div className="tracker-insight-grid">
            <article className="tracker-panel"><h3><TrendingUp />Vegetables vs Fruits</h3>
              <PriceTrendChart compact title="Vegetables and fruits, sample products" unit="kg" series={["tomato", "apple"].flatMap((id, index) => {
                const entry = items.find((product) => product.id === id && unitName(product) === "kg");
                return entry ? [{ name: productName(entry), points: priceSeries(entry, rows, 7).points, color: index ? "#95309b" : "#229615" }] : [];
              })} /><p>Representative items · Tomato and Apple</p>
            </article>
            <article className="tracker-panel"><h3><LayoutGrid />Weekly Price Heatmap</h3>
              <table className="tracker-heatmap"><thead><tr><th scope="col">Category</th>{weekdays.map((day) => <th scope="col" key={day}>{day}</th>)}</tr></thead>
              <tbody>{insight.groups.map((group) => <tr key={group.name}><th scope="row">{group.name}</th>{group.days.map((value, index) =>
                <td key={weekdays[index]} className={value == null ? "heat-none" : value > 2 ? "heat-low" : value < -2 ? "heat-high" : "heat-mid"}
                  title={value == null ? "No data" : `${Math.abs(Math.round(value))}% ${value >= 0 ? "below" : "above"} average`}>
                  <span className="tracker-sr">{value === null ? "No data" : `${Math.round(value)}%`}</span>
                </td>)}</tr>)}</tbody></table>
              <p className="tracker-heat-legend"><span>Lower price</span><span>Average</span><span>Higher price</span></p>
            </article>
            <article className="tracker-panel tracker-best-time"><h3><CalendarDays />Best Time to Buy</h3>
              <BarSummary labels={weekdays} values={insight.savings} /><p>{insight.bestDay ? `${insight.bestDay} showed the best average savings in the observed prices.` : "More price history is needed to compare days."}</p>
            </article>
          </div>
        </section>

        <section className="tracker-section tracker-alert-section" id="price-alerts">
          <SectionTitle title={<>Set <em>Price Alerts</em></>} text="See when your favourite produce reaches the price you want." />
          {item ? <div className="tracker-alert-layout">
            <TrackerAlerts items={items} featured={item} />
            <div className="tracker-alert-art" aria-hidden="true"><img src="/images/taazivo/tracker/hero.webp" alt="" loading="lazy" />
              <div><Clock3 /><strong>Price alert</strong><span>{productName(item)}</span><b>₹{money(item.price)}/{unitName(item)}</b></div>
            </div>
          </div> : <p role="status">{loading ? "Loading produce…" : "Price alerts are unavailable until produce is loaded."}</p>}
        </section>

        <section className="tracker-section tracker-planner">
          <SectionTitle title={<>Shopping <em>Planner</em></>} text="Plan your purchases with current price drops, stable picks, and your personal watchlist." />
          <div className="tracker-insight-grid">
            <Planner title="Best Buys" Icon={Trophy} products={stats.drops.slice(0, 4)} />
            <Planner title="Stable Price Picks" Icon={ShieldCheck} products={insight.stable.slice(0, 4)} />
            <Planner title="Price Watchlist" Icon={Bell} products={saved} onRemove={track} />
          </div>
        </section>

        <section className="tracker-section tracker-how">
          <SectionTitle title={<>How <em>Price Tracker Works</em></>} text="Track, compare, and shop for fresh produce in a few simple steps." />
          <div className="tracker-how-grid">{how.map(({ Icon, title, text }, index) => <Metric key={title} Icon={Icon} value={`${index + 1}. ${title}`} title={text} />)}</div>
        </section>

        <section className="tracker-section tracker-faq">
          <SectionTitle title={<>Price <em>Tracker FAQs</em></>} text="Quick answers about Taazivo Price Tracker." />
          <div>{faqs.map(([question, answer]) => <details className="tracker-panel" key={question}><summary><CircleHelp /><b>{question}</b><ChevronDown /></summary><p>{answer}</p></details>)}</div>
        </section>
      </div>

      <section className="home-shop-banner home-wide tracker-banner"><h2>Shop Smarter with<br />Taazivo Price Tracker</h2>
        <Link className="home-pill home-white" href="#price-trend"><TrendingUp />Open Price Tracker<ArrowRight /></Link>
        <Link className="home-pill home-on-green" href="/shop"><ShoppingCart />Shop Fresh Produce<ArrowRight /></Link>
      </section>
    </main>
  </div>;
}

function SectionTitle({ title, text, children }: { title: ReactNode; text: string; children?: ReactNode }) {
  return <div className="tracker-section-title"><div><h2>{title}</h2><p>{text}</p></div>{children}</div>;
}

function Metric({ Icon, value, title, note, rising }: { Icon: typeof Package; value: string; title: string; note?: string; rising?: boolean }) {
  return <div className={rising ? "tracker-metric is-rising" : "tracker-metric"}><span><Icon /></span><div><strong>{value}</strong><b>{title}</b>{note && <small>{note}</small>}</div></div>;
}

function ProduceCard({ product, rows, drop, tracked, onTrack }: {
  product: StorefrontProduct; rows: PriceHistoryRow[]; drop?: boolean; tracked?: boolean; onTrack?: () => void;
}) {
  const change = priceChange(product);
  const trend = priceSeries(product, rows, 7);
  return <article className={drop ? "tracker-produce tracker-drop" : "tracker-produce"}>
    {drop && <span className="tracker-drop-badge"><ArrowDown />{Math.abs(change)}%</span>}
    <Link href={productUrl(product)} className="tracker-produce-photo" aria-label={`View ${productName(product)}`}><img src={productPhoto(product)} alt="" loading="lazy" /></Link>
    <div><h3><Link href={productUrl(product)}>{productName(product)}</Link></h3>
      <p><strong>₹{money(product.price)}/{unitName(product)}</strong>{drop ? <del>₹{money(product.previousPrice)}/{unitName(product)}</del> :
        change !== 0 && <small className={change > 0 ? "is-rising" : ""}>{change > 0 ? "↑" : "↓"} {Math.abs(change)}%</small>}</p>
      {drop && <span className="tracker-saving">Save ₹{money(product.previousPrice - product.price)}/{unitName(product)}</span>}
    </div>
    <PriceSparkline points={trend.points} />
    {onTrack && <button type="button" className="home-pill" aria-pressed={tracked} onClick={onTrack}><Bell />{tracked ? "Tracking" : "Track"}</button>}
  </article>;
}

function BarSummary({ labels, values, movement = false }: { labels: string[]; values: (number | null)[]; movement?: boolean }) {
  const max = Math.max(4, ...values.map((value) => Math.abs(value ?? 0)));
  if (values.every((value) => value == null)) return <div className="price-chart-empty">No price history to compare yet.</div>;
  return <div className={movement ? "tracker-bars tracker-bars-movement" : "tracker-bars"}>
    {labels.map((label, index) => {
      const value = values[index];
      const magnitude = value == null ? 0 : Math.round(Math.abs(value) / max * 100);
      return <div key={label} className="tracker-bar-group">
        <div className="tracker-bar-plot"><div style={{ "--bar": magnitude + "%" } as React.CSSProperties}
          className={value != null && value < 0 ? "tracker-bar negative" : "tracker-bar"}>
          <span>{value == null ? "—" : `${value > 0 ? "+" : ""}${Math.round(value)}%`}</span>
        </div></div>
        <span>{label}</span>
      </div>;
    })}
  </div>;
}

function Planner({ title, Icon, products, onRemove }: {
  title: string; Icon: typeof Package; products: StorefrontProduct[]; onRemove?: (id: string) => void;
}) {
  return <article className="tracker-panel tracker-planner-card"><h3><Icon />{title}</h3>
    {products.length ? <div className={onRemove ? "tracker-watch-items" : "tracker-planner-items"}>
      {products.map((product) => <div key={product.id}><Link href={productUrl(product)}>
        <img src={productPhoto(product)} alt="" loading="lazy" /><b>{productName(product).split(" / ")[0]}</b>
        <strong>₹{money(product.price)}/{unitName(product)}</strong>
      </Link>{onRemove && <button type="button" aria-label={`Stop tracking ${productName(product)}`} onClick={() => onRemove(product.id)}>Remove</button>}</div>)}
    </div> : <p>{onRemove ? "Use Track to add produce to your watchlist." : "No matching picks in the available prices."}</p>}
  </article>;
}
