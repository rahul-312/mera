"use client";
import { useEffect, useState, FormEvent } from "react";
import {
  Heart,
  ShoppingBag,
  Search,
  UserRound,
  Menu,
  X,
  ArrowUpRight,
  ArrowRight,
  Share2,
  SlidersHorizontal,
  Check,
  Minus,
  Plus,
  ArrowLeft,
} from "lucide-react";
type Variant = { id: number; size: string; stock: number };
type Product = {
  id: number;
  name: string;
  collection: string;
  material: string;
  color: string;
  description: string;
  images: string[];
  price: number;
  sizes: Variant[];
};
type Line = { variant: number; qty: number };
type Address = Record<string, string>;
type Profile = {
  email?: string;
  addresses?: Address[];
  orders?: {
    number: string;
    total: number;
    tracking: string;
    status: string;
    items: { name: string; size: string; qty: number }[];
  }[];
};
const nav = ["New arrivals", "Workwear", "Casual", "Our story"];
const policies: Record<string, string> = {
  "Exchange & returns":
    "Please keep tags attached and retain your order number. Eligibility, timelines and pickup arrangements will be published before live sales begin.",
  Shipping:
    "This preview uses Indian delivery addresses. Delivery areas, shipping fees and dispatch times will be confirmed before launch.",
  Privacy:
    "This store saves your wishlist and bag on this device. Account details, delivery addresses and orders are stored on the server. Razorpay handles payment credentials. Launch alerts use the email address you submit.",
  Terms:
    "Test orders do not create a purchase or shipment. Final sale terms will be published before launch.",
};
const fields = {
  name: "Full name",
  email: "Email",
  phone: "Phone (10 digits)",
  street: "House, street and locality",
  city: "City",
  state: "State",
  pin: "PIN code",
};
const money = (n: number) => "₹" + n.toLocaleString("en-IN");
const slug = (s: string) => s.toLowerCase().replaceAll(" ", "-");
const empty = {
  sizes: [] as string[],
  colors: [] as string[],
  min: "",
  max: "",
};
const toggle = <T,>(a: T[], x: T) =>
  a.includes(x) ? a.filter((y) => y !== x) : [...a, x];
function Sun() {
  return (
    <svg className="sun" viewBox="0 0 64 64" aria-hidden="true">
      {Array.from({ length: 16 }, (_, i) => (
        <ellipse
          key={i}
          cx="32"
          cy="17"
          rx="5.4"
          ry="16"
          fill="#f6b800"
          transform={"rotate(" + 22.5 * i + " 32 32)"}
        />
      ))}
      <circle cx="32" cy="32" r="10" fill="currentColor" />
    </svg>
  );
}
export default function Shop({
  initial,
  catalog,
}: {
  initial: string;
  catalog: {
    products: Product[];
    headline: string;
    emphasis: string;
    tagline: string;
    story: string;
    demo: boolean;
    covers: Record<string, string | null>;
    intro: string | null;
  };
}) {
  const [products, setProducts] = useState(catalog.products),
    [route, setRoute] = useState(initial),
    [panel, open] = useState(""),
    [intro, show] = useState(false),
    [msg, message] = useState(""),
    [query, search] = useState(""),
    [wish, like] = useState<number[]>([]),
    [cart, bag] = useState<Line[]>([]),
    [promo, setPromo] = useState({ code: "", discount: 0 }),
    [single, buy] = useState<Line[]>([]),
    [size, select] = useState(0),
    [photo, view] = useState(0),
    [filters, apply] = useState(empty),
    [draft, edit] = useState(empty),
    [profile, account] = useState<Profile>({}),
    [csrf, token] = useState(""),
    [address, setAddress] = useState<Address>({}),
    [busy, wait] = useState(false),
    [number, confirm] = useState(""),
    [register, signup] = useState(false);
  async function refresh() {
    const r = await fetch("/api/profile/");
    const data = await r.json();
    account(data.profile);
    token(data.csrf);
  }
  useEffect(() => {
    refresh().catch(() => message("Account service unavailable"));
    if (
      !initial &&
      catalog.intro &&
      !sessionStorage.meraIntro &&
      !matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      show(true);
      sessionStorage.meraIntro = "1";
    }
    like(
      (JSON.parse(localStorage.meraWish || "[]") as number[]).filter((id) =>
        products.some((p) => p.id === id),
      ),
    );
    save(
      (JSON.parse(localStorage.meraBag || "[]") as Line[]).filter((l) =>
        products.some((p) => p.sizes.some((v) => v.id === l.variant)),
      ),
    );
    function back() {
      setRoute(decodeURIComponent(location.pathname.slice(1)));
      open("");
      select(0);
      view(0);
      apply(empty);
    }
    window.addEventListener("popstate", back);
    return () => window.removeEventListener("popstate", back);
  }, []);
  useEffect(() => {
    if (intro) {
      const t = setTimeout(() => show(false), 5000);
      return () => clearTimeout(t);
    }
  }, [intro]);
  useEffect(() => {
    if (msg) {
      const t = setTimeout(() => message(""), 2800);
      return () => clearTimeout(t);
    }
  }, [msg]);
  useEffect(() => {
    function close(e: KeyboardEvent) {
      if (e.key === "Escape") {
        open("");
        show(false);
      }
    }
    document.addEventListener("keydown", close);
    return () => document.removeEventListener("keydown", close);
  }, []);
  function go(path: string) {
    history.pushState(null, "", "/" + path);
    setRoute(path);
    open("");
    apply(empty);
    view(0);
    select(0);
    window.scrollTo(0, 0);
  }
  function visit(name: string) {
    if (name === "Our story") {
      go("");
      setTimeout(
        () =>
          document
            .getElementById("story")
            ?.scrollIntoView({ behavior: "smooth" }),
        50,
      );
    } else go(slug(name));
  }
  async function post(action: string, data: unknown) {
    const r = await fetch("/api/" + action + "/", {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-CSRFToken": csrf },
      body: JSON.stringify(data),
    });
    if (r.status === 403)
      throw Error("Refresh the page to renew your session.");
    const result = await r.json();
    if (!r.ok) throw Error(result.error || "Please try again.");
    if (result.csrf) {
      account(result.profile);
      token(result.csrf);
    }
    return result;
  }
  async function task(fn: () => Promise<void>) {
    wait(true);
    try {
      await fn();
    } catch (e) {
      message((e as Error).message);
    } finally {
      wait(false);
    }
  }
  function save(lines: Line[]) {
    bag(lines);
    localStorage.meraBag = JSON.stringify(lines);
  }
  function favorite(p: Product) {
    const next = toggle(wish, p.id);
    like(next);
    localStorage.meraWish = JSON.stringify(next);
    message(
      next.includes(p.id) ? "Added to wishlist" : "Removed from wishlist",
    );
  }
  function actions(p: Product) {
    return (
      <div className="actions">
        <button aria-label="Wishlist product" onClick={() => favorite(p)}>
          <Heart fill={wish.includes(p.id) ? "currentColor" : "none"} />
        </button>
        <button
          aria-label="Share"
          onClick={async () => {
            const url = location.origin + "/product/" + p.id;
            try {
              if (navigator.share)
                await navigator.share({ title: p.name, url });
              else {
                await navigator.clipboard.writeText(url);
                message("Link copied");
              }
            } catch {}
          }}
        >
          <Share2 />
        </button>
      </div>
    );
  }
  function grid(items: Product[]) {
    return items.length ? (
      <div className="grid">
        {items.map((p) => (
          <article key={p.id}>
            <a
              href={"/product/" + p.id}
              onClick={(e) => {
                e.preventDefault();
                go("product/" + p.id);
              }}
            >
              <div className="frame">
                <img src={p.images[0]} alt={p.name} />
              </div>
              <h3>{p.name}</h3>
              {p.price ? money(p.price) : "Price coming soon"}
            </a>
            {actions(p)}
          </article>
        ))}
      </div>
    ) : !products.length ? (
      <p>Our first collection is coming soon.</p>
    ) : (
      <p>
        No pieces here yet.{" "}
        <button className="link" onClick={() => go("new-arrivals")}>
          Explore new arrivals
        </button>
      </p>
    );
  }
  const current = products.find((p) => route === "product/" + p.id);
  const title =
    [...nav, "Wishlist", ...Object.keys(policies)].find(
      (n) => slug(n) === route,
    ) || "New arrivals";
  const listing = products.filter(
    (p) =>
      (title === "Wishlist"
        ? wish.includes(p.id)
        : title === "New arrivals" || p.collection === title) &&
      (!filters.colors.length || filters.colors.includes(p.color)) &&
      (!filters.sizes.length ||
        p.sizes.some((v) => v.stock && filters.sizes.includes(v.size))) &&
      p.price >= +filters.min &&
      (!filters.max || p.price <= +filters.max),
  );
  function update(v: Variant, delta: number) {
    const qty = (cart.find((l) => l.variant === v.id)?.qty || 0) + delta;
    if (qty > v.stock) return message("No more stock in that size");
    save([
      ...cart.filter((l) => l.variant !== v.id),
      ...(qty ? [{ variant: v.id, qty }] : []),
    ]);
    if (delta > 0) message("Added to bag");
  }
  function product(p: Product) {
    const v = p.sizes.find((v) => v.id === size);
    return (
      <>
        <div className="product">
          <div>
            <div className="mainpic">
              <img
                src={p.images[photo] || p.images[0]}
                alt={p.name}
                style={{
                  transform: photo === p.images.length ? "scale(1.8)" : "none",
                  objectPosition: photo ? "center" : "top",
                }}
              />
            </div>
            <div className="thumbs">
              {p.images.map((src, i) => (
                <button key={src} onClick={() => view(i)}>
                  <img src={src} alt={"View " + (i + 1)} />
                </button>
              ))}
              <button
                onClick={() =>
                  view(photo === p.images.length ? 0 : p.images.length)
                }
              >
                View detail
              </button>
            </div>
          </div>
          <div className="info">
            <div className="row">
              <button className="link" onClick={() => visit(p.collection)}>
                {p.collection}
              </button>
              {actions(p)}
            </div>
            <h1>{p.name}</h1>
            <strong>{p.price ? money(p.price) : "Price coming soon"}</strong>
            <p>
              {p.material} · {p.color}
            </p>
            <p>{p.description}</p>
            {p.price ? (
              <>
                <h4>Select size</h4>
                <div className="options">
                  {p.sizes.map((s) => (
                    <button
                      className={size === s.id ? "chosen" : ""}
                      key={s.id}
                      disabled={!s.stock}
                      onClick={() => select(s.id)}
                    >
                      {s.size}
                    </button>
                  ))}
                </div>
                <div className="ctas">
                  <button
                    className="outline"
                    onClick={() =>
                      v ? update(v, 1) : message("Choose a size")
                    }
                  >
                    Add to cart
                  </button>
                  <button
                    className="dark"
                    onClick={() => {
                      if (!v) return message("Choose a size");
                      buy([{ variant: v.id, qty: 1 }]);
                      setPromo({ code: "", discount: 0 });
                      open("Order summary");
                    }}
                  >
                    Buy now
                  </button>
                </div>
              </>
            ) : (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const email = new FormData(e.currentTarget).get("email");
                  task(async () => {
                    await post("notify", { email, product: p.id });
                    message("You’re on the list");
                  });
                }}
              >
                <input
                  name="email"
                  type="email"
                  placeholder="Email address"
                  required
                />
                <button className="dark">Notify me</button>
              </form>
            )}
            <details>
              <summary>Product details</summary>
              {p.material} · {p.color}. Follow the care instructions on the
              garment label.
            </details>
            <details>
              <summary>Exchange policy</summary>
              {policies["Exchange & returns"]}
            </details>
          </div>
        </div>
        <h2>Similar pieces</h2>
        {grid(
          products.filter(
            (o) => o.collection === p.collection && o.id !== p.id,
          ),
        )}
      </>
    );
  }
  const lines = panel === "Shopping bag" || !single.length ? cart : single;
  const rows = lines.flatMap((l) => {
    const p = products.find((p) => p.sizes.some((v) => v.id === l.variant));
    return p
      ? [{ p, v: p.sizes.find((v) => v.id === l.variant)!, qty: l.qty }]
      : [];
  });
  const subtotal = rows.reduce((a, l) => a + l.p.price * l.qty, 0);
  const total = subtotal - promo.discount;
  function done(n: string) {
    if (!single.length) save([]);
    buy([]);
    setPromo({ code: "", discount: 0 });
    confirm(n);
    open("Order confirmed");
    refresh();
    fetch("/api/catalog/")
      .then((r) => r.json())
      .then((c) => setProducts(c.products));
  }
  function pay() {
    task(async () => {
      if (!catalog.demo && !(window as any).Razorpay)
        await new Promise<void>((ok, fail) => {
          const s = document.createElement("script");
          s.src = "https://checkout.razorpay.com/v1/checkout.js";
          s.onload = () => ok();
          s.onerror = () => fail(Error("Cannot load Razorpay"));
          document.head.append(s);
        });
      const order = await post("checkout", {
        items: lines,
        address,
        total,
        code: promo.code,
      });
      if (order.number) return done(order.number);
      await new Promise<void>((resolve, reject) =>
        new (window as any).Razorpay({
          ...order,
          name: "MeRa",
          currency: "INR",
          prefill: { ...address, contact: address.phone },
          modal: { ondismiss: resolve },
          handler: async (data: unknown) => {
            try {
              done((await post("verify", data)).number);
              resolve();
            } catch (e) {
              reject(e);
            }
          },
        }).open(),
      );
    });
  }
  function addressForm(saveOnly: boolean) {
    return (
      <form
        key={JSON.stringify(address)}
        onSubmit={(e) => {
          e.preventDefault();
          const data = Object.fromEntries(
            new FormData(e.currentTarget),
          ) as Address;
          setAddress(data);
          task(async () => {
            if (profile.email) await post("address", { address: data });
            open(saveOnly ? "Profile" : "Payment");
          });
        }}
      >
        {Object.entries(fields).map(([k, label]) => (
          <label key={k}>
            {label}
            <input
              required
              name={k}
              defaultValue={address[k] || (k === "email" ? profile.email : "")}
              type={k === "email" ? "email" : "text"}
              pattern={
                k === "phone"
                  ? "[0-9]{10}"
                  : k === "pin"
                    ? "[1-9][0-9]{5}"
                    : undefined
              }
            />
          </label>
        ))}
        <button disabled={busy} className="dark">
          {saveOnly ? "Save address" : "Continue to payment"}
        </button>
      </form>
    );
  }

  function drawer() {
    switch (panel) {
      case "Menu":
        return nav.map((n) => (
          <button className="menuitem" key={n} onClick={() => visit(n)}>
            {n}
            <ArrowUpRight />
          </button>
        ));
      case "Search":
        return (
          <>
            <input
              autoFocus
              placeholder="Search pieces, colours and fabrics"
              value={query}
              onChange={(e) => search(e.target.value)}
            />
            {grid(
              products.filter((p) =>
                [p.name, p.collection, p.material, p.color]
                  .join(" ")
                  .toLowerCase()
                  .includes(query.toLowerCase()),
              ),
            )}
          </>
        );
      case "Filters":
        return (
          <>
            {(["sizes", "colors"] as const).map((k) => (
              <div key={k}>
                <h3>{k === "sizes" ? "Size" : "Colour"}</h3>
                <div className="options">
                  {Array.from(
                    new Set(
                      products.flatMap((p) =>
                        k === "sizes" ? p.sizes.map((v) => v.size) : [p.color],
                      ),
                    ),
                  ).map((x) => (
                    <button
                      key={x}
                      className={draft[k].includes(x) ? "chosen" : ""}
                      onClick={() =>
                        edit({ ...draft, [k]: toggle(draft[k], x) })
                      }
                    >
                      {x}
                    </button>
                  ))}
                </div>
              </div>
            ))}
            <h3>Price range (₹)</h3>
            <div className="row">
              {(["min", "max"] as const).map((k) => (
                <input
                  key={k}
                  type="number"
                  min="0"
                  placeholder={k}
                  value={draft[k]}
                  onChange={(e) => edit({ ...draft, [k]: e.target.value })}
                />
              ))}
            </div>
            <div className="ctas">
              <button onClick={() => edit(empty)}>Reset</button>
              <button
                className="dark"
                onClick={() => {
                  apply(draft);
                  open("");
                }}
              >
                Apply
              </button>
            </div>
          </>
        );
      case "Profile":
        return profile.email ? (
          <>
            <p>{profile.email}</p>
            <button className="link" onClick={() => go("wishlist")}>
              Wishlist
            </button>
            <h3>Saved addresses</h3>
            {profile.addresses?.map((a, i) => (
              <p key={i}>{Object.values(a).join(", ")}</p>
            ))}
            <button
              className="link"
              onClick={() => {
                setAddress({});
                open("New address");
              }}
            >
              Add address
            </button>
            <h3>My orders</h3>
            {profile.orders?.length ? (
              profile.orders.map((o) => (
                <details key={o.number}>
                  <summary>
                    {o.number} · {o.status}
                  </summary>
                  {o.items.map((l, i) => (
                    <p key={i}>
                      {l.name} · {l.size} × {l.qty}
                    </p>
                  ))}
                  {money(o.total)}{" "}
                  {o.tracking && (
                    <a className="link" href={o.tracking}>
                      Track delivery
                    </a>
                  )}
                </details>
              ))
            ) : (
              <p>No orders yet.</p>
            )}
            <button
              className="outline"
              onClick={() =>
                task(async () => {
                  await post("logout", {});
                  setAddress({});
                  open("");
                })
              }
            >
              Log out
            </button>
          </>
        ) : (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const data = Object.fromEntries(new FormData(e.currentTarget));
              task(async () => {
                await post(register ? "register" : "login", data);
                message("Welcome to MeRa");
              });
            }}
          >
            <input type="email" name="email" placeholder="Email" required />
            <input
              type="password"
              name="password"
              placeholder="Password"
              required
            />
            <button className="dark" disabled={busy}>
              {register ? "Create account" : "Sign in"}
            </button>
            <button
              type="button"
              className="link"
              onClick={() => signup(!register)}
            >
              {register ? "Sign in instead" : "Create an account"}
            </button>
          </form>
        );
      case "Shopping bag":
      case "Order summary":
        return rows.length ? (
          <>
            {rows.map(({ p, v, qty }) => (
              <div key={v.id} className="line">
                <img src={p.images[0]} alt="" />
                <div>
                  <b>{p.name}</b>
                  <p>
                    {v.size} · {p.color}
                  </p>
                  {panel === "Shopping bag" ? (
                    <div className="row">
                      <button
                        aria-label="Decrease"
                        onClick={() => update(v, -1)}
                      >
                        <Minus />
                      </button>
                      {qty}
                      <button
                        aria-label="Increase"
                        onClick={() => update(v, 1)}
                      >
                        <Plus />
                      </button>
                    </div>
                  ) : (
                    "Qty " + qty
                  )}
                </div>
                {money(p.price * qty)}
              </div>
            ))}
            {panel === "Order summary" &&
              (promo.code ? (
                <p>
                  {promo.code} - Saved {money(promo.discount)}{" "}
                  <button
                    className="link"
                    onClick={() => setPromo({ code: "", discount: 0 })}
                  >
                    Remove
                  </button>
                </p>
              ) : (
                <form
                  className="row"
                  onSubmit={(e) => {
                    e.preventDefault();
                    const code = new FormData(e.currentTarget).get("code");
                    task(async () =>
                      setPromo(
                        await post("coupon", { code, amount: subtotal }),
                      ),
                    );
                  }}
                >
                  <input placeholder="Coupon code" name="code" required />
                  <button disabled={busy} className="link">
                    Apply
                  </button>
                </form>
              ))}
            <h3 className="row">
              Total{" "}
              <span>{money(panel === "Shopping bag" ? subtotal : total)}</span>
            </h3>
            <button
              disabled={rows.some((r) => !r.p.price || r.qty > r.v.stock)}
              className="dark"
              onClick={() => {
                if (panel === "Shopping bag") {
                  buy([]);
                  setPromo({ code: "", discount: 0 });
                  open("Order summary");
                } else open("Delivery address");
              }}
            >
              {panel === "Shopping bag" ? "Checkout" : "Continue to address"}{" "}
              <ArrowRight />
            </button>
          </>
        ) : (
          <p>Your bag is empty.</p>
        );
      case "New address":
        return addressForm(true);
      case "Delivery address":
        return (
          <>
            {profile.addresses?.map((a, i) => (
              <button key={i} className="outline" onClick={() => setAddress(a)}>
                {a.street}, {a.city}
              </button>
            ))}
            {addressForm(false)}
          </>
        );
      case "Payment":
        return (
          <>
            <p>{Object.values(address).join(", ")}</p>
            <h3>Total {money(total)}</h3>
            <p>
              {catalog.demo
                ? "Local test checkout. No payment or shipment will be made."
                : "Select UPI, card or net banking in Razorpay."}
            </p>
            <button className="dark" disabled={busy} onClick={pay}>
              {busy
                ? "Processing…"
                : catalog.demo
                  ? "Place test order"
                  : "Pay with Razorpay"}
            </button>
          </>
        );
      case "Order confirmed":
        return (
          <div className="success">
            <Check />
            <h3>{number}</h3>
            <p>
              {catalog.demo
                ? "Test order only. No money was charged."
                : "Thank you for shopping with MeRa."}
            </p>
            <button className="dark" onClick={() => go("")}>
              Continue shopping
            </button>
          </div>
        );
    }
  }
  const back: Record<string, string> = {
    Payment: "Delivery address",
    "Delivery address": "Order summary",
    "New address": "Profile",
  };
  return (
    <>
      <header>
        <button
          className="mobile"
          aria-label="Menu"
          onClick={() => open("Menu")}
        >
          <Menu />
        </button>
        <a className="brand" href="/">
          MeRa
        </a>
        <nav>
          {nav.map((n) => (
            <button key={n} onClick={() => visit(n)}>
              {n}
            </button>
          ))}
        </nav>
        <div className="tools">
          <button aria-label="Search" onClick={() => open("Search")}>
            <Search />
          </button>
          <button aria-label="Wishlist" onClick={() => go("wishlist")}>
            <Heart fill={wish.length ? "currentColor" : "none"} />
          </button>
          <button
            aria-label="Shopping bag"
            onClick={() => open("Shopping bag")}
          >
            <ShoppingBag />
            {cart.length > 0 && <i>{cart.reduce((a, b) => a + b.qty, 0)}</i>}
          </button>
          <button aria-label="Profile" onClick={() => open("Profile")}>
            <UserRound />
          </button>
        </div>
      </header>
      {!route ? (
        <>
          <section className="hero">
            <div className="lead">
              <Sun />
              <h1>
                {catalog.headline}
                <br />
                <em>{catalog.emphasis}</em>
              </h1>
              <p>{catalog.tagline}</p>
              <button className="dark" onClick={() => go("new-arrivals")}>
                Shop new arrivals <ArrowRight />
              </button>
            </div>
            {["Workwear", "Casual"].map((n) => (
              <button className="collection" key={n} onClick={() => visit(n)}>
                {catalog.covers?.[n] && (
                  <img alt="" src={catalog.covers[n] || undefined} />
                )}
                <span>
                  {n}
                  <ArrowUpRight />
                </span>
              </button>
            ))}
          </section>
          <section className="section">
            <div className="row heading">
              <h2>New arrivals</h2>
              <button className="link" onClick={() => go("new-arrivals")}>
                View all <ArrowRight />
              </button>
            </div>
            {grid(products.slice(0, 4))}
          </section>
          <section id="story">
            <Sun />
            <h2>Why MeRa</h2>
            <p>{catalog.story}</p>
          </section>
        </>
      ) : (
        <main className="section">
          <button className="home" onClick={() => go("")}>
            <ArrowLeft /> Home
          </button>
          {current ? (
            product(current)
          ) : policies[title] ? (
            <>
              <h1>{title}</h1>
              <p>{policies[title]}</p>
            </>
          ) : (
            <>
              <div className="row heading">
                <h2>{title}</h2>
                <button
                  className="outline"
                  onClick={() => {
                    edit(filters);
                    open("Filters");
                  }}
                >
                  <SlidersHorizontal /> Filters
                </button>
              </div>
              {grid(listing)}
            </>
          )}
        </main>
      )}
      <footer>
        <a className="brand" href="/">
          MeRa
        </a>
        {Object.keys(policies).map((n) => (
          <button key={n} onClick={() => visit(n)}>
            {n}
          </button>
        ))}
        <small>© MeRa</small>
      </footer>
      {panel && (
        <div className="veil" onClick={() => !busy && open("")}>
          <aside
            role="dialog"
            aria-label={panel}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="row heading">
              {back[panel] && (
                <button onClick={() => open(back[panel])}>
                  <ArrowLeft />
                </button>
              )}
              <h2>{panel}</h2>
              <button
                aria-label="Close"
                disabled={busy}
                onClick={() => open("")}
              >
                <X />
              </button>
            </div>
            {drawer()}
          </aside>
        </div>
      )}
      {msg && <div role="status">{msg}</div>}
      {intro && (
        <div className="intro">
          <video
            src={catalog.intro || undefined}
            muted
            playsInline
            autoPlay
            onEnded={() => show(false)}
          />
          <button className="link" onClick={() => show(false)}>
            Skip <ArrowRight />
          </button>
        </div>
      )}
    </>
  );
}
