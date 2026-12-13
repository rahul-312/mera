"use client";
import { useState, useEffect, FormEvent, ReactNode } from "react";
import {
  LayoutDashboard,
  Package,
  Boxes,
  ClipboardList,
  Users,
  CreditCard,
  Undo2,
  TicketPercent,
  Mail,
  Palette,
  UserCog,
  LogOut,
  ArrowUpRight,
  Menu,
  X,
  RefreshCw,
  Plus,
  Download,
  Search,
  History,
  ArrowRight,
  ChevronRight,
  TrendingUp,
  TriangleAlert,
  Store,
  SlidersHorizontal,
} from "lucide-react";
import "./dashboard.css";
const sections = [
  ["Overview", LayoutDashboard, ""],
  ["Products", Package, "inventory"],
  ["Inventory", Boxes, "inventory"],
  ["History", History, "inventory"],
  ["Orders", ClipboardList, "sales"],
  ["Customers", Users, "sales"],
  ["Payments", CreditCard, "sales"],
  ["Returns", Undo2, "sales"],
  ["Discounts", TicketPercent, "marketing"],
  ["Subscribers", Mail, "marketing"],
  ["Appearance", Palette, "marketing"],
  ["Staff", UserCog, "owner"],
] as const;
type Row = Record<string, any>;
type Data = {
  user: string;
  rights: string[];
  csrf: string;
  demo: boolean;
  products?: Row[];
  variants?: Row[];
  orders?: Row[];
  customers?: string[];
  history?: Row[];
  store?: Row;
  coupons?: Row[];
  subscribers?: Row[];
  staff?: Row[];
  threshold: number;
};
const money = (n: number) => "₹" + n.toLocaleString("en-IN");
const date = (s: string) =>
  new Date(s).toLocaleString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZone: "Asia/Kolkata",
  });
const day = (d: Date) =>
  d.toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
const clean = (s: string) => s.replaceAll("_", " ");
const transitions: Record<string, string[]> = {
  Confirmed: ["Packed", "Cancelled"],
  Packed: ["Shipped", "Cancelled"],
  Shipped: ["Delivered", "Returned"],
  Delivered: ["Returned"],
  Review: ["Cancelled"],
};
function Brand() {
  return (
    <div className="dbrand">
      <svg viewBox="0 0 60 60">
        {Array.from({ length: 16 }, (_, i) => (
          <ellipse
            key={i}
            fill="#f9b800"
            cx="30"
            cy="15"
            rx="5"
            ry="15"
            transform={"rotate(" + i * 22.5 + " 30 30)"}
          />
        ))}
        <circle cx="30" cy="30" r="10" />
      </svg>{" "}
      MeRa
    </div>
  );
}
function Table({ headers, rows }: { headers: string[]; rows: ReactNode[][] }) {
  return (
    <div className="dtable">
      <table>
        <thead>
          <tr>
            {headers.map((h) => (
              <th key={h}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr key={i}>
              {row.map((el, j) => (
                <td key={j}>{el}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {!rows.length && <div className="dempty">No records to show</div>}
    </div>
  );
}
function field(
  name: string,
  label: string,
  value: any = "",
  type = "text",
  required = true,
) {
  return (
    <label key={name}>
      {label}
      <input
        name={name}
        defaultValue={value ?? ""}
        type={type}
        min={type === "number" && name !== "delta" ? 0 : undefined}
        required={required}
      />
    </label>
  );
}
function flag(name: string, label: string, checked = false, value = "true") {
  return (
    <label className="dcheck">
      <input
        type="checkbox"
        name={name}
        defaultChecked={checked}
        value={value}
      />
      {label}
    </label>
  );
}
function tag(s: string, bad = false) {
  return <span className={"dtag " + (bad ? "bad" : "")}>{s}</span>;
}
export default function Dashboard() {
  const [data, set] = useState<Data | null>(null),
    [csrf, token] = useState(""),
    [loading, load] = useState(true),
    [page, tab] = useState("Overview"),
    [menu, expand] = useState(false),
    [modal, edit] = useState(""),
    [item, pick] = useState<Row>({}),
    [busy, wait] = useState(false),
    [error, warn] = useState(""),
    [toast, notify] = useState(""),
    [q, search] = useState(""),
    [filter, choose] = useState("All"),
    [period, range] = useState(30),
    [test, include] = useState(false);
  const [status, stage] = useState("");
  function go(s: string) {
    tab(s);
    expand(false);
    search("");
    choose("All");
    warn("");
    edit("");
  }
  function show(action: string, r: Row = {}) {
    pick(r);
    stage(r.status);
    edit(action);
    warn("");
  }
  async function call(action: string, body?: FormData | Row) {
    const form = body instanceof FormData;
    const res = await fetch("/api/studio/" + action + "/", {
      method: body ? "POST" : "GET",
      cache: "no-store",
      headers: {
        "X-CSRFToken": csrf,
        ...(form ? {} : { "Content-Type": "application/json" }),
      },
      body: form ? body : JSON.stringify(body),
    });
    const json = await res.json().catch(() => ({}));
    if (res.status === 403 && action === "dashboard") {
      set(null);
      token((await (await fetch("/api/profile/")).json()).csrf);
      return;
    }
    if (!res.ok)
      throw Error(
        json.error ||
          json.detail ||
          "Unable to save. Check the fields or reload.",
      );
    return json;
  }
  async function refresh() {
    const result = await call("dashboard");
    if (result) {
      set(result);
      token(result.csrf);
    }
  }
  async function run(fn: () => Promise<void>) {
    wait(true);
    warn("");
    try {
      await fn();
    } catch (e) {
      warn((e as Error).message);
    } finally {
      wait(false);
      load(false);
    }
  }
  useEffect(() => {
    run(refresh);
  }, []);
  useEffect(() => {
    if (toast) {
      const t = setTimeout(() => notify(""), 2900);
      return () => clearTimeout(t);
    }
  }, [toast]);
  function submit(
    action: string,
    e: FormEvent<HTMLFormElement>,
    record: Row = {},
  ) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    if (record.id) f.set("id", record.id);
    for (const [key, val] of Array.from(f.entries()))
      if (val instanceof File && !val.size) f.delete(key);
    const body: Row = Object.fromEntries(f);
    if (action === "staff") {
      body.rights = f.getAll("rights");
      body.active = f.has("active");
    }
    if (action === "order") body.refunded = f.has("refunded");
    if (action === "coupon") {
      body.expires = body.expires || null;
      body.active = f.has("active");
      body.code = body.code.trim().toUpperCase();
    }
    if (action === "product") f.set("published", String(f.has("published")));
    if (action === "store") f.set("coming_soon", String(f.has("coming_soon")));
    run(async () => {
      await call(
        action,
        ["store", "product", "import"].includes(action) ? f : body,
      );
      await refresh();
      edit("");
      if (action !== "login") notify("Changes saved");
    });
  }
  const issue = error && (
    <div className="derror" role="alert">
      {error}
    </div>
  );
  if (!data)
    return (
      <div className="studio dlogin">
        <div>
          <Brand />
          {loading ? (
            <p>Opening studio…</p>
          ) : (
            <form onSubmit={(e) => submit("login", e)}>
              <small>STAFF ACCESS</small>
              <h1>Store studio</h1>
              <p>Sign in to manage MeRa.</p>
              {field("username", "Username or staff email")}
              {field("password", "Password", "", "password")}
              {issue}
              <button className="primary" disabled={busy || !csrf}>
                Sign in <ArrowRight />
              </button>
              <a href="/">Back to storefront</a>
            </form>
          )}
        </div>
      </div>
    );
  const {
    products = [],
    variants = [],
    orders = [],
    customers = [],
    history = [],
    store = {},
    coupons = [],
    subscribers = [],
    staff = [],
    threshold,
  } = data;
  const can = (s: string) => data.rights.includes(s);
  const units = variants.reduce((a, v) => a + v.stock, 0);
  const low = variants.filter((v) => v.stock > 0 && v.stock <= threshold),
    out = variants.filter((v) => !v.stock);
  const matches = (...texts: any[]) =>
    texts.join(" ").toLowerCase().includes(q.toLowerCase());
  const stockRows = variants.filter(
    (v) =>
      matches(v.product__name, v.sku, v.size, v.product__color) &&
      (filter === "All" || (filter === "Low stock" ? low : out).includes(v)),
  );
  const sales = orders.filter(
    (o) =>
      (test || !o.test) &&
      o.payment &&
      !["Review", "Cancelled", "Returned"].includes(o.status),
  );
  const days = Array.from({ length: period }, (_, i) =>
    day(new Date(Date.now() - (period - 1 - i) * 86400000)),
  );
  const recent = sales.filter((o) => days.includes(day(new Date(o.created))));
  const revenue = recent.reduce((a, o) => a + o.total, 0);
  const gross = recent.some((o) => o.cost == null)
    ? "Cost missing"
    : money(revenue - recent.reduce((a, o) => a + o.cost, 0));
  const bars = days.map((d) =>
    recent.reduce(
      (a, o) => (day(new Date(o.created)) === d ? a + o.total : a),
      0,
    ),
  );
  const peak = Math.max(1, ...bars);
  const people = new Map<string, Row>(
    customers.map((email) => [
      email,
      { email, name: "Registered", orders: 0, total: 0 },
    ]),
  );
  for (const o of sales) {
    const email = o.address.email;
    const p = people.get(email) || { email, orders: 0, total: 0 };
    people.set(email, {
      ...p,
      name: o.address.name,
      orders: p.orders + 1,
      total: p.total + o.total,
    });
  }
  const variantName = (v: Row) =>
    v.product__name + " · " + v.product__color + " / " + v.size;
  function stockTable(list: Row[]) {
    return (
      <Table
        headers={["Product · size", "SKU", "Available", "Status", ""]}
        rows={list.map((v) => [
          variantName(v),
          <button onClick={() => show("size", v)}>{v.sku || "Set SKU"}</button>,
          v.stock,
          tag(
            !v.stock
              ? "Sold out"
              : v.stock <= threshold
                ? "Low stock"
                : "In stock",
            v.stock <= threshold,
          ),
          <button className="secondary" onClick={() => show("stock", v)}>
            Adjust
          </button>,
        ])}
      />
    );
  }
  function orderTable(list: Row[]) {
    return (
      <Table
        headers={["Order", "Placed · IST", "Customer", "Amount", "Status", ""]}
        rows={list.map((o) => [
          o.number + (o.test ? " · Test" : ""),
          date(o.created),
          o.address.name,
          money(o.total),
          tag(o.status, o.status === "Review"),
          <button onClick={() => show("order", o)}>
            Details <ChevronRight />
          </button>,
        ])}
      />
    );
  }
  function tiles(pairs: any[][]) {
    return (
      <div className="dtiles">
        {pairs.map(([name, value, Icon]) => (
          <div key={name}>
            <span>
              {name}
              <Icon />
            </span>
            <b>{value}</b>
          </div>
        ))}
      </div>
    );
  }
  function overview() {
    return (
      <>
        {can("sales") && (
          <>
            <div className="drow">
              <strong>Sales overview</strong>
              <div className="dtools">
                <label className="dcheck">
                  <input
                    type="checkbox"
                    checked={test}
                    onChange={(e) => include(e.target.checked)}
                  />
                  Include test orders
                </label>
                <select
                  aria-label="Reporting period"
                  value={period}
                  onChange={(e) => range(+e.target.value)}
                >
                  {[7, 30, 90].map((d) => (
                    <option key={d} value={d}>
                      Last {d} days
                    </option>
                  ))}
                </select>
              </div>
            </div>
            {tiles([
              ["Revenue", money(revenue), TrendingUp],
              ["Orders", recent.length, ClipboardList],
              ["Gross profit", gross, CreditCard],
              [
                "Customers",
                new Set(recent.map((o) => o.address.email)).size,
                Users,
              ],
            ])}
          </>
        )}
        <div className="dsplit">
          {can("sales") && (
            <section>
              <div className="drow">
                <h2>Daily sales</h2>
                <span>INR · IST</span>
              </div>
              <div className="dchart">
                {bars.map((n, i) => (
                  <div
                    key={i}
                    title={days[i] + " · " + money(n)}
                    style={{ height: Math.max(1, (n / peak) * 100) + "%" }}
                  />
                ))}
                {!revenue && <span>No sales in this period</span>}
              </div>
              <div className="drow">
                <span>{days[0]}</span>
                <span>Today</span>
              </div>
            </section>
          )}
          {can("inventory") && (
            <section>
              <div className="drow">
                <h2>Inventory</h2>
                <button onClick={() => go("Inventory")}>
                  <ArrowUpRight />
                </button>
              </div>
              <div className="dstock">
                <b>{units}</b> available units
              </div>
              {[
                ["Products", products.length],
                ["Low stock", low.length],
                ["Sold out", out.length],
              ].map(([k, v]) => (
                <button
                  className="dstat"
                  key={k}
                  onClick={() => {
                    go(k === "Products" ? "Products" : "Inventory");
                    if (k !== "Products") choose(String(k));
                  }}
                >
                  {k}
                  <strong>
                    {v} <ChevronRight />
                  </strong>
                </button>
              ))}
            </section>
          )}
        </div>
        {can("inventory") && out.length + low.length > 0 && (
          <>
            <h2>Stock alerts</h2>
            {stockTable([...out, ...low].slice(0, 6))}
          </>
        )}
        {can("sales") && (
          <>
            <div className="drow">
              <h2>Recent orders</h2>
              <button onClick={() => go("Orders")}>
                View all <ArrowRight />
              </button>
            </div>
            {orderTable(orders.filter((o) => test || !o.test).slice(0, 5))}
          </>
        )}
        {can("marketing") && !can("inventory") && (
          <section>
            <h2>Storefront</h2>
            <p>
              {subscribers.length} subscribers · {coupons.length} coupons
            </p>
            <button className="primary" onClick={() => go("Appearance")}>
              Edit homepage
            </button>
          </section>
        )}
      </>
    );
  }
  function add(action: string, text: string) {
    return (
      <button className="primary" onClick={() => show(action)}>
        <Plus />
        {text}
      </button>
    );
  }
  function content() {
    switch (page) {
      case "Overview":
        return overview();
      case "Products":
        return (
          <>
            {add("product", "Add product")}
            <Table
              headers={[
                "Product",
                "Collection",
                "Price",
                "Unit cost",
                "Visibility",
                "Sizes",
                "",
              ]}
              rows={products
                .filter((p) => matches(p.name, p.color, p.collection))
                .map((p) => [
                  <div className="dtools">
                    {p.photo && <img src={p.photo} alt="" />}
                    {p.name} · {p.color}
                  </div>,
                  p.collection,
                  money(p.price),
                  p.cost == null ? "Unknown" : money(p.cost),
                  tag(
                    !p.published
                      ? "Hidden"
                      : !p.photo
                        ? "Needs cover"
                        : !p.price || store.coming_soon
                          ? "Notify only"
                          : "Published",
                  ),
                  variants
                    .filter((v) => v.product_id === p.id)
                    .map((v) => v.size)
                    .join(", ") || "—",
                  <div className="dtools">
                    <button onClick={() => show("product", p)}>Edit</button>
                    <button
                      className="secondary"
                      onClick={() => show("size", { product_id: p.id })}
                    >
                      Add size
                    </button>
                  </div>,
                ])}
            />
          </>
        );
      case "Inventory":
        return (
          <>
            {tiles([
              ["Available units", units, Boxes],
              ["Low stock", low.length, TriangleAlert],
              ["Sold out", out.length, Package],
            ])}
            <div className="drow">
              <div className="dtools">
                {["All", "Low stock", "Sold out"].map((s) => (
                  <button
                    key={s}
                    className={filter === s ? "primary" : "secondary"}
                    onClick={() => choose(s)}
                  >
                    {s}
                  </button>
                ))}
              </div>
              <div className="dtools">
                <button onClick={() => show("threshold")}>
                  <SlidersHorizontal /> Alert ≤ {threshold}
                </button>
                <a href="/api/studio/export/">
                  <Download /> Excel
                </a>
                <button className="secondary" onClick={() => show("import")}>
                  Import
                </button>
                {add("size", "Add size")}
              </div>
            </div>
            {stockTable(stockRows)}
          </>
        );
      case "History":
        return (
          <>
            <p>Latest 500 movements · IST</p>
            <Table
              headers={[
                "Date",
                "Product",
                "SKU",
                "Change",
                "Balance",
                "Reason",
                "By",
              ]}
              rows={history
                .filter((v) =>
                  matches(
                    v.variant__sku,
                    v.reason,
                    v.variant__product__name,
                    v.actor,
                  ),
                )
                .map((v) => [
                  date(v.created),
                  v.variant__product__name,
                  v.variant__sku,
                  v.delta > 0 ? "+" + v.delta : v.delta,
                  v.balance,
                  v.reason,
                  v.actor,
                ])}
            />
          </>
        );
      case "Customers":
        return (
          <Table
            headers={["Customer", "Email", "Orders", "Sales"]}
            rows={Array.from(people.values())
              .filter((p) => matches(p.name, p.email))
              .map((p) => [p.name, p.email, p.orders, money(p.total)])}
          />
        );
      case "Payments":
        return (
          <Table
            headers={[
              "Order",
              "Gateway reference",
              "Total",
              "Payment ID",
              "State",
            ]}
            rows={orders
              .filter((o) => matches(o.number, o.provider, o.payment))
              .map((o) => [
                <button onClick={() => show("order", o)}>{o.number}</button>,
                o.provider,
                money(o.total),
                o.payment || "—",
                o.refunded
                  ? "Refund recorded"
                  : o.test
                    ? "Test"
                    : o.payment
                      ? "Captured"
                      : o.status,
              ])}
          />
        );
      case "Orders":
      case "Returns":
        return (
          <>
            {page === "Returns" && (
              <p>
                Mark a shipped or delivered order as Returned only after
                checking all items. Record the refund after processing it
                through the payment provider.
              </p>
            )}
            {orderTable(
              orders.filter(
                (o) =>
                  matches(
                    o.number,
                    o.status,
                    o.address.name,
                    o.address.email,
                  ) &&
                  (page === "Orders" ||
                    ["Delivered", "Shipped", "Returned", "Cancelled"].includes(
                      o.status,
                    )),
              ),
            )}
          </>
        );
      case "Discounts":
        return (
          <>
            {add("coupon", "Create coupon")}
            <Table
              headers={[
                "Code",
                "Offer",
                "Minimum",
                "Expiry · IST",
                "Enabled",
                "",
              ]}
              rows={coupons
                .filter((c) => matches(c.code))
                .map((c) => [
                  c.code,
                  c.percent + "%",
                  money(c.minimum),
                  c.expires || "No expiry",
                  c.active ? "Yes" : "No",
                  <button onClick={() => show("coupon", c)}>Edit</button>,
                ])}
            />
          </>
        );
      case "Subscribers":
        return (
          <Table
            headers={["Email", "Notify about"]}
            rows={subscribers
              .filter((s) => matches(s.email, s.product__name))
              .map((s) => [s.email, s.product__name])}
          />
        );
      case "Staff":
        return (
          <>
            {add("staff", "Add staff")}
            <Table
              headers={["Account", "Permissions", "Status", ""]}
              rows={staff
                .filter((u) => matches(u.name))
                .map((u) => [
                  u.name,
                  u.rights.join(", "),
                  u.active ? "Active" : "Disabled",
                  !u.rights.includes("owner") && (
                    <button onClick={() => show("staff", u)}>Edit</button>
                  ),
                ])}
            />
          </>
        );
      case "Appearance":
        return (
          <section>
            <form
              key={JSON.stringify(store)}
              onSubmit={(e) => submit("store", e)}
            >
              <h2>Homepage</h2>
              {flag(
                "coming_soon",
                "Coming soon · hide prices and pause sales",
                store.coming_soon,
              )}
              <div className="dpair">
                {field("headline", "Heading", store.headline)}
                {field("emphasis", "Italic line", store.emphasis)}
              </div>
              {field("tagline", "Introduction", store.tagline)}
              <label>
                Why MeRa
                <textarea name="story" required defaultValue={store.story} />
              </label>
              {["workwear_cover", "casual_cover", "intro_video"].map((k) =>
                upload(k, store[k]),
              )}
              <button disabled={busy} className="primary">
                Save storefront
              </button>
            </form>
          </section>
        );
    }
  }

  function upload(name: string, url?: string) {
    return (
      <div key={name}>
        <label>
          {clean(name)}
          <input
            name={name}
            type="file"
            multiple={name === "extra"}
            accept={name === "intro_video" ? "video/mp4,video/webm" : "image/*"}
          />
        </label>
        {url && (
          <div className="dtools">
            <a href={url} target="_blank" rel="noreferrer">
              View current
            </a>
            {flag("clear_" + name, "Remove")}
          </div>
        )}
      </div>
    );
  }
  function editor() {
    const r = item;
    switch (modal) {
      case "product":
        return (
          <>
            {field("name", "Product name", r.name)}
            <label>
              Collection
              <select name="collection" defaultValue={r.collection}>
                <option>Workwear</option>
                <option>Casual</option>
              </select>
            </label>
            <div className="dpair">
              {field("color", "Colour", r.color)}
              {field("material", "Material", r.material)}
            </div>
            <label>
              Description
              <textarea
                required
                name="description"
                defaultValue={r.description}
              />
            </label>
            <div className="dpair">
              {field("price", "Price · INR", r.price, "number")}
              {field("cost", "Unit cost · INR", r.cost, "number", false)}
            </div>
            <p>
              Set price to zero for notifications only. Add sizes after saving.
            </p>
            {upload("photo", r.photo)}
            {upload("extra")}
            {r.gallery?.map((g: Row) => (
              <div key={g.id} className="dtools">
                <img src={g.url} alt="" />
                {flag("remove", "Remove gallery photo", false, g.id)}
              </div>
            ))}
            {flag("published", "Publish when cover is available", r.published)}
          </>
        );
      case "size":
        return (
          <>
            {r.id ? (
              <p>{variantName(r)}</p>
            ) : (
              <>
                <label>
                  Product
                  <select name="product" required defaultValue={r.product_id}>
                    {products.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} · {p.color}
                      </option>
                    ))}
                  </select>
                </label>
                {field("size", "Size")}
                {field("stock", "Opening units", 0, "number")}
              </>
            )}
            {field("sku", "Unique SKU", r.sku)}
          </>
        );
      case "stock":
        return (
          <>
            <strong>{variantName(r)}</strong>
            <p>
              {r.sku} · {r.stock} available
            </p>
            <input type="hidden" name="expected" value={r.stock} />
            {field(
              "delta",
              "Units to add or subtract, e.g. 5 or -2",
              "",
              "number",
            )}
            {field("reason", "Reason")}
          </>
        );
      case "threshold":
        return field(
          "low_stock",
          "Alert when units reach",
          threshold,
          "number",
        );
      case "import":
        return (
          <>
            <p>
              Download the current Excel file. Enter positive or negative whole
              numbers in Change. Keep the other columns unchanged. If stock has
              changed, the entire import will be rejected.
            </p>
            <a href="/api/studio/export/">
              <Download /> Download inventory
            </a>
            <input name="file" type="file" required accept=".xlsx" />
          </>
        );
      case "order":
        return (
          <>
            <b>
              {r.number} · {money(r.total)}
            </b>
            <p>{Object.values(r.address).join(", ")}</p>
            {r.items.map((l: Row, i: number) => (
              <div key={i}>
                {l.qty} × {l.name} {l.color} / {l.size} · {money(l.price)} each
              </div>
            ))}
            {r.coupon && (
              <p>
                {r.coupon} · {money(r.discount)} off
              </p>
            )}
            {r.payment ? (
              <>
                <label>
                  Status
                  <select
                    name="status"
                    value={status}
                    onChange={(e) => stage(e.target.value)}
                  >
                    {[r.status, ...(transitions[r.status] || [])].map((s) => (
                      <option key={s}>{s}</option>
                    ))}
                  </select>
                </label>
                {field("tracking", "Tracking URL", r.tracking, "url", false)}
                {["Cancelled", "Returned"].includes(status) && (
                  <>
                    {r.status !== status && r.status !== "Review" && (
                      <p>
                        Saving returns every item to stock immediately. Only
                        proceed if all items are resellable.
                      </p>
                    )}
                    {r.refunded
                      ? "Refund recorded"
                      : flag("refunded", "Refund already processed externally")}
                  </>
                )}
              </>
            ) : (
              <p>{r.status} · no captured payment</p>
            )}
          </>
        );
      case "coupon":
        return (
          <>
            {field("code", "Code", r.code)}
            {field(
              "percent",
              "Discount percentage · 1–99",
              r.percent,
              "number",
            )}
            {field(
              "minimum",
              "Minimum subtotal · INR",
              r.minimum || 0,
              "number",
            )}
            {field("expires", "Valid through", r.expires, "date", false)}
            {flag("active", "Enable coupon", r.active ?? true)}
          </>
        );
      case "staff":
        return (
          <>
            {r.id ? (
              <>
                <b>{r.name}</b>
                {flag("active", "Account enabled", r.active)}
              </>
            ) : (
              <>
                {field("email", "Staff email", "", "email")}
                {field("password", "Initial password", "", "password")}
              </>
            )}
            <p>Choose the areas this person can access.</p>
            {["inventory", "sales", "marketing"].map((s, i) => (
              <div key={s}>
                {flag(
                  "rights",
                  [
                    "Inventory · products, costs and stock",
                    "Sales · orders, reports and customer details",
                    "Marketing · discounts, subscribers and homepage",
                  ][i],
                  r.rights?.includes(s),
                  s,
                )}
              </div>
            ))}
          </>
        );
    }
  }
  return (
    <div className="studio">
      <div className={"dside " + (menu ? "expanded" : "")}>
        <div className="drow">
          <Brand />
          <button
            className="dmobile"
            aria-label="Close menu"
            onClick={() => expand(false)}
          >
            <X />
          </button>
        </div>
        <div className="dlinks" role="navigation" aria-label="Store studio">
          {sections
            .filter(([, , right]) => !right || can(right))
            .map(([name, Icon, right]) => (
              <button
                data-group={
                  right === "sales"
                    ? "sales"
                    : right === "marketing" || right === "owner"
                      ? "manage"
                      : "catalog"
                }
                aria-current={page === name ? "page" : undefined}
                key={name}
                onClick={() => go(name)}
              >
                <Icon />
                {name}
                {name === "Inventory" && low.length + out.length > 0 && (
                  <b>{low.length + out.length}</b>
                )}
              </button>
            ))}
        </div>
        <div className="daccount">
          <a href="/" target="_blank" rel="noopener noreferrer">
            <Store />
            View store
            <ArrowUpRight />
          </a>
          <button
            onClick={() =>
              run(async () => {
                const res = await call("logout", {});
                token(res.csrf);
                set(null);
                go("Overview");
                include(false);
              })
            }
          >
            <LogOut />
            Sign out
          </button>
        </div>
      </div>
      <main>
        <div className="drow">
          <div className="dtools">
            <button
              className="dmobile"
              aria-label="Menu"
              onClick={() => expand(true)}
            >
              <Menu />
            </button>
            <h1>{page}</h1>
          </div>
          <div className="dtools">
            {data.demo && tag("Test checkout")}
            <button
              disabled={busy}
              aria-label="Refresh"
              onClick={() => run(refresh)}
            >
              <RefreshCw />
            </button>
            <strong className="duser">{data.user}</strong>
          </div>
        </div>
        {!modal && issue}
        {page !== "Overview" && page !== "Appearance" && (
          <div className="dsearch">
            <Search />
            <input
              value={q}
              placeholder={"Search " + page.toLowerCase()}
              onChange={(e) => search(e.target.value)}
            />
          </div>
        )}
        {content()}
      </main>
      {modal && (
        <div className="dveil">
          <div className="dsheet" role="dialog" aria-modal="true">
            <div className="drow">
              <h2>
                {
                  (
                    {
                      size: item.id ? "Edit SKU" : "Add size",
                      product: item.id ? "Edit product" : "Add product",
                      order: "Order details",
                      stock: "Adjust stock",
                      threshold: "Stock alerts",
                      import: "Import stock",
                      staff: "Staff access",
                      coupon: "Coupon",
                    } as Row
                  )[modal]
                }
              </h2>
              <button aria-label="Close" onClick={() => edit("")}>
                <X />
              </button>
            </div>
            <form onSubmit={(e) => submit(modal, e, item)}>
              {editor()}
              {issue}
              {(modal !== "order" || item.payment) && (
                <button className="primary" disabled={busy}>
                  {busy ? "Saving…" : "Save changes"}
                </button>
              )}
            </form>
          </div>
        </div>
      )}
      {toast && <div className="dtoast">{toast}</div>}
    </div>
  );
}
