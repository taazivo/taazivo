"use client";

import { StoreLoader } from "@/components/StoreLoader";

import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  RefreshCw,
  SlidersHorizontal,
} from "lucide-react";
import { useStore } from "@/components/StoreProvider";
import { useStorefrontCatalog } from "@/components/useStorefrontCatalog";
import { matchesCategory, productForPack, selectedPack, hasPriceDropToday, hasPriceRiseToday, storefrontDay } from "@/lib/storefrontCatalog";
import { ShopCard, ShopHero, ShopSort, ShopTabs, matchesShopProduce, shopFeaturedIds } from "@/components/ShopPresentation";
import { StorefrontDialog, StorefrontService } from "@/components/StorefrontParts";
import { useSiteActions } from "@/components/SiteFrame";
import { CategoryDelivery, CategoryHero, CategoryProductCard, CategorySwitcher, CategoryToolbar } from "@/components/CategoryPresentation";
import type { CatalogItem } from "@/lib/catalogData";
import "./catalog.css";
import "./category-detail.css";
import "../app/home.css";
import "../app/shop/shop.css";

export function CatalogBrowser({
  mode,
  initialCategorySlug,
}: {
  mode: "shop" | "category-detail";
  initialCategorySlug?: string;
}) {
  const { addToCart, wishlist, toggleWishlist } = useStore();
  const isShop = mode === "shop";
  const [filtersOpen, setFiltersOpen] = useState(false);
  const openSitePanel = useSiteActions();
  const [quantities, setQuantities] = useState<Record<string, number>>({});
  const { items, categories, loading, error } = useStorefrontCatalog();
  const [selectedCategory, setSelectedCategory] = useState<string>(
    initialCategorySlug ?? "all"
  );
  const [selectedSubcategories, setSelectedSubcategories] = useState<string[]>([]);
  const [maxPrice, setMaxPrice] = useState<number | null>(null);
  const [inStockOnly, setInStockOnly] = useState<boolean>(true);
  const [outOfStockOnly, setOutOfStockOnly] = useState<boolean>(false);
  const [priceDroppedOnly, setPriceDroppedOnly] = useState<boolean>(false);
  const [priceIncreasedOnly, setPriceIncreasedOnly] = useState<boolean>(false);
  const [seasonalOnly, setSeasonalOnly] = useState<boolean>(false);
  const [wishlistOnly, setWishlistOnly] = useState<boolean>(false);
  const [search, setSearch] = useState<string>("");
  const [sort, setSort] = useState<string>("popularity");
  const [packIds, setPackIds] = useState<Record<string, string>>({});
  const today = storefrontDay();
  const [justAdded, setJustAdded] = useState<string | null>(null);
  const [page, setPage] = useState<number>(1);
  const [compact, setCompact] = useState(false);

  useEffect(() => {
    if (isShop) return;
    const viewport = window.matchMedia("(max-width: 760px)");
    const update = () => {
      setCompact(viewport.matches);
      setPage(1);
    };
    update();
    viewport.addEventListener("change", update);
    return () => viewport.removeEventListener("change", update);
  }, [isShop]);

  const searchParams = useSearchParams();

  useEffect(() => {
    setSelectedCategory(searchParams.get("category") ?? initialCategorySlug ?? "all");
    const subcategory = searchParams.get("subcategory");
    setSelectedSubcategories(subcategory ? [subcategory] : []);
    setSearch(searchParams.get("search") ?? "");
    setWishlistOnly(searchParams.get("wishlist") === "1");
    setPriceDroppedOnly(searchParams.get("deals") === "1");
    setPage(1);
  }, [initialCategorySlug, searchParams]);

  const rangeMax = Math.ceil(Math.max(400, ...items.map((item) => item.price)));
  const activeCategoryMeta = categories.find((c) => c.slug === selectedCategory);

  const categoryFilteredBase = useMemo(
    () =>
      selectedCategory === "all"
        ? items
        : items.filter((item) => matchesCategory(item, selectedCategory, categories)),
    [items, selectedCategory, categories]
  );

  const subCategoryCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const item of categoryFilteredBase) {
      counts[item.subcategory] = (counts[item.subcategory] ?? 0) + 1;
    }
    return counts;
  }, [categoryFilteredBase]);

  const visibleItems = useMemo(() => {
    const query = search.trim().toLowerCase();
    const filtered = categoryFilteredBase.filter((item) => {
      if (
        selectedSubcategories.length > 0 &&
        !selectedSubcategories.includes(item.subcategory)
      ) {
        return false;
      }
      if (maxPrice !== null && item.price > maxPrice) return false;
      if (inStockOnly && !outOfStockOnly && !item.inStock) return false;
      if (!inStockOnly && outOfStockOnly && item.inStock) return false;
      if (priceDroppedOnly && !hasPriceDropToday(item, today)) return false;
      if (priceIncreasedOnly && !hasPriceRiseToday(item, today)) return false;
      if (seasonalOnly && !item.seasonal) return false;
      if (wishlistOnly && !wishlist.includes(item.id)) return false;
      if (query && !matchesShopProduce(item, query)) return false;
      return true;
    });

    const sorted = [...filtered];
    if (sort === "price-low") sorted.sort((a, b) => a.price - b.price);
    else if (sort === "price-high") sorted.sort((a, b) => b.price - a.price);
    else if (sort === "biggest-drop") {
      sorted.sort((a, b) => (a.price - a.previousPrice) - (b.price - b.previousPrice));
    } else if (sort === "name") sorted.sort((a, b) => a.name.localeCompare(b.name));
    else sorted.sort((a, b) => {
      const rank = (item: CatalogItem) => {
        const featured = isShop ? shopFeaturedIds.indexOf(item.id) : -1;
        return featured < 0 ? shopFeaturedIds.length + item.popularRank : featured;
      };
      return rank(a) - rank(b);
    });
    return sorted;
  }, [
    categoryFilteredBase,
    today,
    selectedSubcategories,
    maxPrice,
    inStockOnly,
    outOfStockOnly,
    priceDroppedOnly,
    priceIncreasedOnly,
    seasonalOnly,
    wishlistOnly,
    wishlist,
    search,
    sort,
    isShop,
  ]);

  const pageSize = isShop ? 8 : compact ? 4 : 12;
  const totalPages = Math.max(1, Math.ceil(visibleItems.length / pageSize));
  const currentPage = Math.min(page, totalPages);
  const first = visibleItems.length ? (currentPage - 1) * pageSize + 1 : 0;
  const last = Math.min(currentPage * pageSize, visibleItems.length);
  const pagedItems = visibleItems.slice((currentPage - 1) * pageSize, last);

  const goToPage = (next: number) => {
    setPage(next);
    if (!isShop) document.getElementById("category-results")?.scrollIntoView({ block: "start" });
  };

  const heroTitle = activeCategoryMeta?.name ?? "All Categories";
  const heroDescription =
    activeCategoryMeta?.description ??
    "Explore farm-fresh, quality-checked fruits and vegetables for your daily meals, delivered tomorrow.";
  const sectionHeading = selectedCategory === "all" ? "All Categories" : `All ${activeCategoryMeta?.name ?? "Produce"}`;

  const selectCategory = (category: string) => {
    setSelectedCategory(category);
    setSelectedSubcategories([]);
    setPage(1);
  };

  const clearFilters = () => {
    if (isShop) setSelectedCategory("all");
    setSelectedSubcategories([]);
    setMaxPrice(null);
    setInStockOnly(true);
    setOutOfStockOnly(false);
    setPriceDroppedOnly(false);
    setPriceIncreasedOnly(false);
    setSeasonalOnly(false);
    setWishlistOnly(false);
    setSearch("");
    setPage(1);
  };

  const toggleSub = (sub: string) => {
    setPage(1);
    setSelectedSubcategories((prev) =>
      prev.includes(sub) ? prev.filter((s) => s !== sub) : [...prev, sub]
    );
  };

  const updateSearch = (value: string) => {
    setSearch(value);
    setPage(1);
  };
  const updateSort = (value: string) => {
    setSort(value);
    setPage(1);
  };

  const filters = (
    <>
          <h2 className="sidebar-head">
            <SlidersHorizontal size={19} /> {isShop ? "Filters" : "Filter by"}
            {isShop && <button className="shop-clear" type="button" onClick={clearFilters}>Clear All</button>}
          </h2>

          <details className="filter-section" open>
            <summary className="filter-section-title">
              <span>{isShop ? "Category" : "Categories"}</span>
              <ChevronDown size={15} />
            </summary>
            <div className="filter-options">
              {isShop || selectedCategory === "all" ? (
                <>
                  <label className="filter-check">
                    <input
                      type="checkbox"
                      checked={selectedCategory === "all"}
                      onChange={() => selectCategory("all")}
                    />
                    {isShop ? <><span>All Products</span><small>({items.length})</small></> : <span>All Produce ({items.length})</span>}
                  </label>
                  {categories.map((cat) => (
                    <label className="filter-check" key={cat.slug}>
                      <input
                        type="checkbox"
                        checked={selectedCategory === cat.slug}
                        onChange={() => selectCategory(cat.slug)}
                      />
                      {isShop ? <><span>{cat.name}</span><small>({items.filter((item) => matchesCategory(item, cat.slug, categories)).length})</small></>
                        : <span>{cat.name} ({items.filter((item) => matchesCategory(item, cat.slug, categories)).length})</span>}
                    </label>
                  ))}
                </>
              ) : (
                <>
                  <label className="filter-check">
                    <input
                      type="checkbox"
                      checked={selectedSubcategories.length === 0}
                      onChange={() => {
                        setSelectedSubcategories([]);
                        setPage(1);
                      }}
                    />
                    <span>
                      All {activeCategoryMeta?.name} ({categoryFilteredBase.length})
                    </span>
                  </label>
                  {Object.entries(subCategoryCounts).map(([sub, count]) => (
                    <label className="filter-check" key={sub}>
                      <input
                        type="checkbox"
                        checked={selectedSubcategories.includes(sub)}
                        onChange={() => toggleSub(sub)}
                      />
                      <span>
                        {sub} ({count})
                      </span>
                    </label>
                  ))}
                </>
              )}
            </div>
          </details>

          {isShop && Object.keys(subCategoryCounts).length > 0 && selectedCategory !== "all" && (
            <details className="filter-section">
              <summary>Subcategories</summary>
              <div className="filter-options">
                {Object.entries(subCategoryCounts).map(([sub, count]) => <label className="filter-check" key={sub}>
                  <input type="checkbox" checked={selectedSubcategories.includes(sub)} onChange={() => toggleSub(sub)} />
                  <span>{sub}</span><small>({count})</small>
                </label>)}
              </div>
            </details>
          )}

          <details className="filter-section" open>
            <summary className="filter-section-title">
              <span>Price Range</span>
              <ChevronDown size={15} />
            </summary>
            <input
              type="range"
              min={0}
              max={rangeMax}
              step={10}
              value={maxPrice ?? rangeMax}
              onChange={(e) => {
                setMaxPrice(Number(e.target.value));
                setPage(1);
              }}
              className="price-slider"
              aria-label="Maximum price"
            />
            <div className="price-boxes">
              <span>₹0</span>
              <span>₹{maxPrice ?? rangeMax}</span>
            </div>
          </details>

          <details className="filter-section" open>
            <summary className="filter-section-title">
              <span>Availability</span>
              <ChevronDown size={15} />
            </summary>
            <div className="filter-options">
              <label className="filter-check">
                <input
                  type="checkbox"
                  checked={inStockOnly}
                  onChange={(e) => {
                    setInStockOnly(e.target.checked);
                    setPage(1);
                  }}
                />
                <span>In Stock ({categoryFilteredBase.filter((i) => i.inStock).length})</span>
              </label>
              <label className="filter-check">
                <input
                  type="checkbox"
                  checked={outOfStockOnly}
                  onChange={(e) => {
                    setOutOfStockOnly(e.target.checked);
                    setPage(1);
                  }}
                />
                <span>Out of Stock ({categoryFilteredBase.filter((i) => !i.inStock).length})</span>
              </label>
            </div>
          </details>

          <details className="filter-section" open>
            <summary className="filter-section-title">
              <span>{isShop ? "Today’s Price Drops" : "Price Change"}</span>
              <ChevronDown size={15} />
            </summary>
            <div className="filter-options">
              <label className="filter-check">
                <input
                  type="checkbox"
                  checked={priceDroppedOnly}
                  onChange={(e) => {
                    setPriceDroppedOnly(e.target.checked);
                    setPage(1);
                  }}
                />
                <span>
                  {isShop ? "Show Only Price Drops" : "Price Dropped Today"} (
                  {categoryFilteredBase.filter((i) => hasPriceDropToday(i, today)).length})
                </span>
              </label>
              <label className="filter-check">
                <input
                  type="checkbox"
                  checked={priceIncreasedOnly}
                  onChange={(e) => {
                    setPriceIncreasedOnly(e.target.checked);
                    setPage(1);
                  }}
                />
                <span>
                  Price Increased Today (
                  {categoryFilteredBase.filter((i) => hasPriceRiseToday(i, today)).length})
                </span>
              </label>
            </div>
          </details>

          <details className="filter-section" open>
            <summary className="filter-section-title">
              <span>Seasonal</span>
              <ChevronDown size={15} />
            </summary>
            <div className="filter-options">
              <label className="filter-check">
                <input
                  type="checkbox"
                  checked={seasonalOnly}
                  onChange={(e) => {
                    setSeasonalOnly(e.target.checked);
                    setPage(1);
                  }}
                />
                <span>
                  Seasonal Produce ({categoryFilteredBase.filter((i) => i.seasonal).length})
                </span>
              </label>
            </div>
          </details>

          {!isShop && <button type="button" className="clear-filters-btn" onClick={clearFilters}>
            Clear All Filters <RefreshCw size={15} />
          </button>}
    </>
  );

  return (
    <div className={isShop ? "catalog-page taazivo-home taazivo-shop" : "catalog-page taazivo-home category-detail-page"}>
      {isShop && <StorefrontService />}
      <main>
        {loading && <StoreLoader label="Loading produce" />}

      {isShop ? <ShopHero search={search} onSearch={updateSearch} /> : <>
        <CategoryHero title={heroTitle} description={heroDescription} slug={selectedCategory} desktop={activeCategoryMeta?.desktop_banner} mobile={activeCategoryMeta?.mobile_banner} />
        <CategorySwitcher active={selectedCategory} categories={categories} />
      </>}

      <section className="catalog-layout container" id={isShop ? "shop-results" : "category-results"}>
        <aside className="catalog-sidebar">{filters}</aside>

        <div>
          {isShop ? <>
            <ShopTabs category={selectedCategory} categories={categories} onCategory={selectCategory} />
            <ShopSort sort={sort} onSort={updateSort} onFilters={() => setFiltersOpen(true)}
              count={visibleItems.length} favorites={wishlistOnly}
              range={visibleItems.length ? `${(currentPage - 1) * pageSize + 1} – ${Math.min(currentPage * pageSize, visibleItems.length)}` : "0"} />
          </> : <CategoryToolbar title={sectionHeading} total={visibleItems.length} first={first} last={last}
            favorites={wishlistOnly} search={search} sort={sort} onSearch={updateSearch} onSort={updateSort}
            onFilter={() => setFiltersOpen(true)} />}

          {pagedItems.length ? (
            <div className="catalog-grid">
              {pagedItems.map((product) => {
                const pack = selectedPack(product, packIds[product.id]);
                const shown = productForPack(product, pack);
                const quantity = Math.max(pack.minimum, Math.min(pack.maximum, quantities[product.id] ?? pack.minimum));
                const liked = wishlist.includes(product.id);
                const cartKey = `${product.id}:${pack.id}`;
                const choosePack = (id: string) => setPackIds((previous) => ({ ...previous, [product.id]: id }));
                const add = (count: number) => {
                  if (!pack.available) return;
                  addToCart(cartKey, count, pack.maximum);
                  setJustAdded(cartKey);
                  setTimeout(() => setJustAdded((current) => current === cartKey ? null : current), 1000);
                };

                return isShop ? <ShopCard key={product.id} product={shown} pack={pack} quantity={quantity} onPack={choosePack}
                  onQuantity={(count) => setQuantities((previous) => ({ ...previous, [product.id]: count }))}
                  liked={liked} onWishlist={() => toggleWishlist(product.id)} added={justAdded === cartKey} onAdd={() => add(quantity)} /> :
                  <CategoryProductCard key={product.id} product={shown} pack={pack} liked={liked} added={justAdded === cartKey}
                    onPack={choosePack} onFavorite={() => toggleWishlist(product.id)} onAdd={() => add(pack.minimum)} />;
              })}
            </div>
          ) : (
            <div className="catalog-empty">
              <h3 role="status">{loading ? "Loading fresh produce…" : error ? "The catalog is temporarily unavailable." : "No produce matches those filters"}</h3>
              {!loading && !error && <><p>Try clearing a filter or choosing another category.</p>
              <button type="button" className="soft-btn" onClick={clearFilters}>
                Clear All Filters <RefreshCw size={16} />
              </button></>}
            </div>
          )}

          {totalPages > 1 && (
            <div className="catalog-pagination">
              <button
                type="button"
                className="page-btn"
                aria-label="Previous page"
                disabled={currentPage <= 1}
                onClick={() => goToPage(Math.max(1, currentPage - 1))}
              >
                <ChevronLeft size={16} />
              </button>
              {Array.from({ length: totalPages }).map((_, idx) => {
                const n = idx + 1;
                return (
                  <button
                    type="button"
                    key={n}
                    className={`page-btn ${currentPage === n ? "active" : ""}`}
                    aria-current={currentPage === n ? "page" : undefined}
                    aria-label={`Page ${n}`}
                    onClick={() => goToPage(n)}
                  >
                    {n}
                  </button>
                );
              })}
              <button
                type="button"
                className="page-btn"
                aria-label="Next page"
                disabled={currentPage >= totalPages}
                onClick={() => goToPage(Math.min(totalPages, currentPage + 1))}
              >
                <ChevronRight size={16} />
              </button>
            </div>
          )}
        </div>
      </section>

      {!isShop && <CategoryDelivery onLocation={() => openSitePanel("location")} />}
      </main>
      {filtersOpen && <StorefrontDialog title="Filter produce" className="catalog-filter-dialog" onClose={() => setFiltersOpen(false)}>
        <div className="catalog-sidebar shop-dialog-filters">{filters}</div>
        <form className="catalog-filter-actions" method="dialog"><button type="submit" className="home-button home-primary">Show {visibleItems.length} products</button></form>
      </StorefrontDialog>}
    </div>
  );
}
