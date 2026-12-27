const origin = (import.meta.env.VITE_API_ORIGIN || "").replace(/\/$/, "");
import { useState, useEffect, useRef, type FormEvent } from "react";
import Markdown from "react-markdown";
import breaks from "remark-breaks";
import { createRoot } from "react-dom/client";
import {
  Sparkles,
  ShoppingBag,
  MapPin,
  ArrowUp,
  Plus,
  Minus,
  Flame,
  Clock,
  UserRound,
  Utensils,
  Check,
  Star,
  MessagesSquare,
  X,
  Leaf,
  ArrowRight,
  Package,
  LogOut,
} from "lucide-react";
import "@fontsource-variable/dm-sans";
import { approve } from "./approval.mjs";
import "./style.css";

const money = (n: number) => "₹" + (n / 100).toLocaleString("en-IN");
const titles = [
  "PLACED",
  "ACCEPTED",
  "PREPARING",
  "OUT_FOR_DELIVERY",
  "DELIVERED",
];
const prompts = [
  "Spicy veg under ₹300, no peanuts",
  "Something mild in 30 minutes",
  "Show me South Indian food",
];
const saved = (key: string) => sessionStorage.getItem(key) || "";
type Message = {
  role: "user" | "assistant";
  content: string;
  trace?: string[];
  restaurants?: any[];
};
function MenuCards({
  restaurant,
  call,
  busy,
  edit,
  eta,
}: {
  eta: (n: number) => string;
  restaurant: any;
  call: (name: string, args: object) => Promise<any>;
  busy: boolean;
  edit: (args: any) => void;
}) {
  const [full, setFull] = useState<any[] | null>(null);
  const [expanded, setExpanded] = useState(false);
  const [loading, setLoading] = useState(false);
  const [problem, setProblem] = useState("");
  async function toggle() {
    if (expanded) {
      setExpanded(false);
      return;
    }
    setProblem("");
    setLoading(true);
    try {
      const menus = await call("get_menu", { restaurant_id: restaurant.id });
      const dishes = menus.find(
        (shop: any) => shop.id === restaurant.id,
      )?.dishes;
      if (!dishes?.length)
        throw Error("No matching dishes are available right now.");
      setFull(dishes);
      setExpanded(true);
    } catch (e) {
      setProblem((e as Error).message);
    } finally {
      setLoading(false);
    }
  }
  const r = restaurant;
  return (
    <div className="menu">
      <b>{r.name}</b> · {r.cuisine} <Star size={13} />
      {r.rating}
      {(expanded && full ? full : r.dishes.slice(0, 4)).map((d: any) => (
        <div className="line" key={d.id}>
          <div>
            <b>
              {d.name} · {money(d.pricePaise)}
            </b>
            <small>
              {d.veg_type} · Spice {d.spice_level}/5 · {eta(d.etaMinutes)}
            </small>
            <small>
              Listed allergens · {d.allergens.join(", ") || "none listed"}
            </small>
          </div>
          <button disabled={busy} onClick={() => edit({ dish_id: d.id })}>
            <Plus size={16} /> Add
          </button>
        </div>
      ))}
      {problem && <small role="alert">{problem}</small>}
      <button
        className="expandMenu"
        disabled={busy || loading}
        aria-expanded={expanded}
        onClick={toggle}
      >
        {loading
          ? "Loading menu..."
          : expanded
            ? "Show fewer dishes"
            : "View full menu"}
      </button>
    </div>
  );
}
function Brand() {
  return (
    <strong className="brand">
      <span>
        <Sparkles size={21} />
      </span>
      Twiggy <em>Genie</em>
    </strong>
  );
}
function App() {
  const [token, setToken] = useState(saved("jwt")),
    [user, setUser] = useState<any>(),
    [signup, setSignup] = useState(false),
    [profile, setProfile] = useState(false);
  const [cart, setCart] = useState<any>({ items: [], totalPaise: 0 }),
    [pending, setPending] = useState<any>(),
    [order, setOrder] = useState<any>(),
    [mobile, setMobile] = useState(false);
  const [messages, setMessages] = useState<Message[]>([]),
    [draft, setDraft] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const [switchCart, setSwitchCart] = useState<{
    version: number;
    current: string;
    incoming: string;
    dish: string;
    count: number;
    dish_id: string;
  } | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (switchCart) dialog.current?.showModal();
  }, [switchCart]);
  const end = useRef<HTMLDivElement>(null);
  const orderKey = "order:" + user?.id;
  function logout() {
    sessionStorage.removeItem("jwt");
    location.reload();
  }
  async function api(
    path: string,
    data?: any,
    method = data ? "POST" : "GET",
    authToken = token,
  ) {
    const response = await fetch(origin + "/api/" + path, {
      method,
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer " + authToken,
      },
      body: JSON.stringify(data),
    });
    const body = await response.json();
    if (!response.ok) {
      if (response.status === 401 && token) {
        sessionStorage.removeItem("jwt");
        setToken("");
        setUser(null);
      }
      if (
        response.status === 409 &&
        body.code === "MIXED_RESTAURANT" &&
        path === "commerce/add_to_cart" &&
        !data.mode
      ) {
        setSwitchCart({ ...body, dish_id: data.dish_id });
        return null;
      }
      throw Error(body.issues?.[0]?.message || body.error);
    }
    return body;
  }
  const call = (name: string, args = {}) => api("commerce/" + name, args);
  async function run(fn: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await fn();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  useEffect(() => {
    if (token)
      void run(async () => {
        setUser(await api("profile"));
        setCart(await call("view_cart"));
      });
  }, [token]);
  useEffect(() => {
    if (!user) return;
    const id = saved(orderKey);
    if (!id) return;
    let alive = true;
    const poll = async () => {
      try {
        const next = await call("track_order", { order_id: id });
        if (alive) setOrder(next);
      } catch {
        if (alive) setError("Tracking unavailable. Refresh to retry.");
      }
    };
    void poll();
    const timer = setInterval(poll, 10000);
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, [user, order?.order_id, order?.status]);
  useEffect(() => {
    end.current?.scrollIntoView({ block: "nearest" });
  }, [messages]);
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const data: any = Object.fromEntries(form);
    if (profile || signup) {
      data.allergens = form.getAll("allergens");
      if (data.budget !== "") data.budget = Number(data.budget);
      else delete data.budget;
      if (!data.address) delete data.address;
    }
    void run(async () => {
      if (profile) {
        setPending(null);
        if (data.address !== user.address || data.city !== user.city) {
          data.lat = null;
          data.lng = null;
        }
        setUser(await api("profile", data, "PATCH"));
        setProfile(false);
        setMessages([]);
        setCart(await call("view_cart"));
      } else {
        const result = await api("auth/" + (signup ? "signup" : "login"), data);
        sessionStorage.setItem("jwt", result.token);
        setToken(result.token);
      }
    });
  }
  function tryDemo() {
    void run(async () => {
      const result = await api("eval/token", {
        city: "Bengaluru",
        diet: "veg",
        allergens: [],
        budget: 500,
      });
      const demoProfile = await api(
        "profile",
        { address: "Simulated demo delivery address, Bengaluru" },
        "PATCH",
        result.token,
      );
      const demoCart = await api("commerce/view_cart", {}, "POST", result.token);
      sessionStorage.setItem("jwt", result.token);
      setUser(demoProfile);
      setCart(demoCart);
      setToken(result.token);
    });
  }
  const fields = (
    <>
      <label>
        City
        <select name="city" defaultValue={user?.city}>
          {["Bengaluru", "Mumbai", "Delhi", "Hyderabad", "Chennai", "Pune"].map(
            (c) => (
              <option key={c}>{c}</option>
            ),
          )}
        </select>
      </label>
      <label>
        Delivery address
        <input
          required
          name="address"
          placeholder="Flat, street, locality"
          defaultValue={user?.address}
        />
      </label>
      <div className="row">
        <label>
          Diet
          <select name="diet" defaultValue={user?.diet}>
            {["veg", "jain", "eggetarian", "nonveg"].map((d) => (
              <option key={d}>{d}</option>
            ))}
          </select>
        </label>
        <label>
          Budget (₹)
          <input
            name="budget"
            type="number"
            min="0"
            placeholder="Optional"
            defaultValue={user?.budget}
            required={user?.budget != null}
          />
        </label>
      </div>
      <fieldset>
        <legend>Allergens to exclude</legend>
        {[
          "gluten",
          "tree_nut",
          "peanut",
          "soy",
          "dairy",
          "egg",
          "shellfish",
        ].map((a) => (
          <label key={a}>
            <input
              type="checkbox"
              name="allergens"
              value={a}
              defaultChecked={user?.allergens.includes(a)}
            />
            {a.replace("_", " ")}
          </label>
        ))}
      </fieldset>
    </>
  );
  if (!user || profile)
    return (
      <main className={profile ? "auth" : "auth auth-with-intro"}>
        {!profile && (
          <section className="auth-intro" aria-labelledby="intro-title">
            <p className="auth-eyebrow">Independent India AI Open hackathon demo</p>
            <h1 id="intro-title">Meet Twiggy Genie</h1>
            <p>
              Find meals through a conversation, manage your cart, and review an
              order before placing it.
            </p>
            <p>
              Food orders and delivery updates in this demo are simulated. No
              real payments are collected.
            </p>
            <p>
              Accounts created here are for Twiggy Genie only. This independent
              project is not affiliated with Swiggy or any other commercial food
              platform.
            </p>
          </section>
        )}
        <form onSubmit={submit}>
          <Brand />
          <h1>
            {profile
              ? "Delivery profile"
              : signup
                ? "Create your account"
                : token
                  ? "Opening your kitchen…"
                  : "Welcome back"}
          </h1>
          {!profile && (
            <>
              <label>
                Email
                <input
                  name="email"
                  type="email"
                  required
                  placeholder="you@example.com"
                />
              </label>
              <label>
                Password
                <input type="password" name="password" required minLength={8} />
              </label>
            </>
          )}
          {(signup || profile) && fields}
          {error && <p role="alert">{error}</p>}
          <button className="primary" disabled={busy}>
            {profile ? "Save profile" : signup ? "Sign up" : "Log in"}{" "}
            <ArrowRight size={18} />
          </button>
          <button
            type="button"
            onClick={() => (profile ? setProfile(false) : setSignup(!signup))}
          >
            {profile
              ? "Back"
              : signup
                ? "Already registered? Log in"
                : "Create an account"}
          </button>
          {!profile && (
            <>
              <button
                type="button"
                className="demo-button"
                disabled={busy}
                onClick={tryDemo}
              >
                Try Demo
              </button>
              <small>Start with a fresh simulated profile. No email or password needed.</small>
            </>
          )}
          {profile && (
            <button type="button" onClick={logout}>
              <LogOut size={16} /> Log out
            </button>
          )}
        </form>
      </main>
    );
  function edit(args: any) {
    setPending(null);
    void run(async () => {
      const updated = await call("add_to_cart", args);
      if (updated) setCart(updated);
    });
  }
  function review() {
    setPending(null);
    void run(async () => {
      const p = await call("preview_order");
      setCart(p);
      setPending(p);
    });
  }
  function accept(clicked: any) {
    if (busy) return;
    setPending(null);
    void run(async () => {
      const args = approve(pending, cart, clicked);
      const result = await call("place_order", args);
      if (result.second) {
        setPending(result);
        return;
      }
      sessionStorage.setItem(orderKey, result.order_id);
      setOrder(result);
      setCart(await call("view_cart"));
    });
  }
  function ask(message: string) {
    if (!message.trim() || busy) return;
    setPending(null);
    setDraft("");
    setMobile(false);
    const history = messages
      .slice(-12)
      .map(({ role, content }) => ({ role, content: content.slice(-4000) }));
    const reply: Message = { role: "assistant", content: "", trace: [] };
    const turns: Message[] = [...messages, { role: "user", content: message }];
    const render = () => setMessages([...turns, { ...reply }]);
    render();
    void run(async () => {
      try {
        const response = await fetch(origin + "/api/genie", {
          method: "POST",
          headers: {
            Authorization: "Bearer " + token,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ message, history }),
        });
        if (!response.ok) throw Error((await response.json()).error);
        const reader = response
          .body!.pipeThrough(new TextDecoderStream())
          .getReader();
        let buffer = "";
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          const lines = (buffer + value).split("\n");
          buffer = lines.pop()!;
          for (const line of lines) {
            const event = JSON.parse(line);
            if (event.trace)
              reply.trace!.push(event.trace.replaceAll("_", " "));
            if (event.text) reply.content += event.text;
            if (event.restaurants) reply.restaurants = event.restaurants;
            if (event.cart) setCart(event.cart);
            if (event.error || event.failure)
              reply.trace!.push(event.error || event.failure);
            render();
          }
        }
      } finally {
        setCart(await call("view_cart"));
      }
    });
  }
  const empty = !messages.length;
  const count = cart.items.reduce((s: number, i: any) => s + i.quantity, 0);
  const eta = (n: number) =>
    n == null
      ? "ETA unavailable"
      : "~" +
        n +
        " min · " +
        (user.lat == null || user.lng == null ? "city estimate" : "estimated");
  const lines = (c: any) =>
    c.items.map((i: any) => (
      <div className="line" key={i.dishId}>
        <div>
          <b>{i.name}</b>
          {c === cart ? (
            <div className="step">
              {[-1, 1].map((n) => (
                <button
                  key={n}
                  aria-label={n < 0 ? "Decrease" : "Increase"}
                  disabled={busy}
                  onClick={() =>
                    edit({
                      mode: "set",
                      dish_id: i.dishId,
                      quantity: i.quantity + n,
                    })
                  }
                >
                  {n === 1 ? <Plus size={14} /> : <Minus size={14} />}
                </button>
              ))}
              <span>{i.quantity}</span>
            </div>
          ) : (
            <small>
              {i.quantity} × {money(i.unitPricePaise)}
            </small>
          )}
        </div>
        <b>{money(i.quantity * i.unitPricePaise)}</b>
      </div>
    ));
  return (
    <>
      <header>
        <Brand />
        <button onClick={() => setProfile(true)} disabled={busy}>
          <MapPin size={17} />
          {user.city}
          <UserRound size={17} />
        </button>
        <button className="mobile" onClick={() => setMobile(true)}>
          <ShoppingBag size={18} />
          {count}
        </button>
      </header>
      <main className="layout">
        <section>
          <div className="heading">
            <MessagesSquare size={19} /> Genie chat{" "}
            <button
              disabled={busy}
              onClick={() => {
                setPending(null);
                setMessages([]);
              }}
            >
              New chat
            </button>
          </div>
          <article aria-live="polite">
            {empty && (
              <div className="welcome">
                <div className="mark">
                  <Sparkles size={40} />
                </div>
                <h1>
                  What are you
                  <br />
                  craving <em>today?</em>
                </h1>
                <p>Tell me your mood, budget or favourite cuisine.</p>
                <div className="prompts">
                  {prompts.map((p, i) => (
                    <button disabled={busy} key={p} onClick={() => ask(p)}>
                      {[<Flame />, <Clock />, <Leaf />][i]}
                      {p}
                      <ArrowRight />
                    </button>
                  ))}
                </div>
                <button
                  disabled={busy}
                  onClick={() =>
                    run(async () => {
                      const data = await call("search_restaurants");
                      setMessages([
                        {
                          role: "assistant",
                          content: data.length
                            ? "Open near you"
                            : "No matching menus are open.",
                          restaurants: data,
                        },
                      ]);
                    })
                  }
                >
                  Browse open menus
                </button>
              </div>
            )}
            {messages.map((m, i) => (
              <div className={m.role} key={i}>
                {m.trace?.map((t, j) => (
                  <small key={j}>↳ {t}</small>
                ))}
                {m.role === "assistant" ? (
                  <div className="prose">
                    <Markdown
                      skipHtml
                      remarkPlugins={[breaks]}
                      allowedElements={[
                        "p",
                        "strong",
                        "em",
                        "ul",
                        "ol",
                        "li",
                        "br",
                        "code",
                        "blockquote",
                        "del",
                      ]}
                      unwrapDisallowed
                    >
                      {m.content}
                    </Markdown>
                  </div>
                ) : (
                  <div>{m.content}</div>
                )}
                {m.restaurants?.map((r) => (
                  <MenuCards
                    restaurant={r}
                    eta={eta}
                    key={r.id}
                    call={call}
                    busy={busy}
                    edit={edit}
                  />
                ))}
              </div>
            ))}
            {busy && <small>Working…</small>}
            <div ref={end} />
          </article>
          <form
            className="composer"
            onSubmit={(e) => {
              e.preventDefault();
              ask(draft);
            }}
          >
            <input
              aria-label="Message Genie"
              maxLength={2000}
              placeholder="Ask Genie for a dish or edit your cart…"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
            />
            <button
              className="primary"
              disabled={busy || !draft.trim()}
              aria-label="Send"
            >
              <ArrowUp />
            </button>
          </form>
        </section>
        <aside className={mobile ? "show" : ""}>
          <div className="heading">
            <ShoppingBag size={20} />
            Your cart <span>{count}</span>
            <button className="mobile" onClick={() => setMobile(false)}>
              <X />
            </button>
          </div>
          <p>
            <MapPin size={15} /> {user.address || "Set address in profile"}
          </p>
          {count ? (
            <>
              {lines(cart)}
              <p>{eta(cart.etaMinutes)}</p>
              <div className="line">
                <b>Total</b>
                <b>{money(cart.totalPaise)}</b>
              </div>
              <button className="primary" disabled={busy} onClick={review}>
                Review order <ArrowRight size={18} />
              </button>
            </>
          ) : (
            <div className="blank">
              <Utensils />
              <h3>Your cart is empty</h3>Choose a dish to get started.
            </div>
          )}
          {order && (
            <div className="tracking">
              <h3>
                <Package size={18} /> Order · {money(order.totalPaise)}
              </h3>
              {order.status === "CANCELLED"
                ? "Cancelled"
                : titles.map((s, i) => (
                    <p
                      className={
                        i <= titles.indexOf(order.status) ? "done" : ""
                      }
                      key={s}
                    >
                      <Check size={15} />
                      {s.replaceAll("_", " ")}
                    </p>
                  ))}
              {order.canCancel && (
                <button
                  disabled={busy}
                  onClick={() =>
                    run(async () =>
                      setOrder(
                        await call("cancel_order", {
                          order_id: order.order_id,
                        }),
                      ),
                    )
                  }
                >
                  Cancel order
                </button>
              )}
            </div>
          )}
        </aside>
      </main>
      {switchCart && (
        <dialog
          className="switch"
          aria-labelledby="switchTitle"
          ref={dialog}
          onCancel={() => setSwitchCart(null)}
        >
          <h2 id="switchTitle">Start a new cart?</h2>
          <p>
            Replace your{" "}
            {switchCart.count === 1 ? "item" : switchCart.count + " items"} from{" "}
            <b>{switchCart.current}</b> with one <b>{switchCart.dish}</b> from{" "}
            <b>{switchCart.incoming}</b>?
          </p>
          <button autoFocus disabled={busy} onClick={() => setSwitchCart(null)}>
            Keep my cart
          </button>
          <button
            className="primary"
            disabled={busy}
            onClick={() => {
              const { version, dish_id } = switchCart;
              setSwitchCart(null);
              void run(async () => {
                try {
                  setCart(
                    await call("replace_cart", {
                      version,
                      dish_id,
                      confirmed: true,
                    }),
                  );
                } catch (e) {
                  setCart(await call("view_cart"));
                  throw e;
                }
              });
            }}
          >
            Replace cart
          </button>
        </dialog>
      )}
      {pending && (
        <div className="overlay">
          <div role="dialog" aria-modal="true">
            <h2>
              {pending.second
                ? "Approve again above ₹2,000"
                : "Review your order"}
            </h2>
            {lines(pending)}
            <p>{pending.address}</p>
            <p>
              {eta(pending.etaMinutes)} · Expires{" "}
              {new Date(pending.expiresAt).toLocaleTimeString()}
            </p>
            <h3>Total {money(pending.totalPaise)}</h3>
            <button
              className="primary"
              disabled={busy}
              onClick={(e) => {
                if (e.nativeEvent.isTrusted) accept(pending);
              }}
            >
              {pending.requiresSecond && !pending.second
                ? "Approve first step"
                : "Confirm and place order"}
            </button>
            <button onClick={() => setPending(null)}>
              Reject and return to cart
            </button>
          </div>
        </div>
      )}
      {error && (
        <button className="toast" role="alert" onClick={() => setError("")}>
          {error}
          <X size={16} />
        </button>
      )}
    </>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
