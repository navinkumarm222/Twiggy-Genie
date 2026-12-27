import { useEffect, useState } from "react";
import "./App.css";
import Auth from "./Auth";

const API = import.meta.env.VITE_API_URL || "http://localhost:5000";

export default function App() {
  const [token, setToken] = useState(
    sessionStorage.getItem("token") || ""
  );
  const [message, setMessage] = useState("");
  const [messages, setMessages] = useState([]);
  const [history, setHistory] = useState([]);
  const [trace, setTrace] = useState([]);
  const [cart, setCart] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  function handleLogin(newToken) {
    sessionStorage.setItem("token", newToken);
    setToken(newToken);
  }

  async function refreshCart() {
    if (!token) return;

    try {
      const response = await fetch(`${API}/api/cart`, {
        headers: { Authorization: `Bearer ${token}` }
      });

      if (response.ok) setCart(await response.json());
    } catch {
      // Cart refresh can be retried on the next interaction.
    }
  }

  useEffect(() => {
    refreshCart();
  }, [token]);

  async function sendMessage(e) {
    e.preventDefault();
    if (!message.trim() || !token || loading) return;

    const currentMessage = message.trim();
    setMessage("");
    setError("");
    setMessages(prev => [...prev, {
      role: "user",
      text: currentMessage
    }]);
    setLoading(true);

    try {
      const response = await fetch(`${API}/api/genie/chat`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({
          message: currentMessage,
          history
        })
      });

      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Request failed");

      setMessages(prev => [...prev, {
        role: "assistant",
        text: data.answer
      }]);

      setHistory(data.history || []);
      setTrace(data.toolTrace || []);
      await refreshCart();
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  if (!token) {
    return <Auth onLogin={handleLogin} />;
  }

  return (
    <div className="app">
      <header>
        <div>
          <h1>🍲 Twiggy <span>Genie</span></h1>
          <p>Your AI-powered food ordering assistant</p>
        </div>



        <button onClick={() => {
          sessionStorage.removeItem("token");
          setToken("");
          setHistory([]);
          setMessages([]);
          setCart(null);
        }}>
          Logout
        </button>



        <input
          className="token"
          type="password"
          placeholder="Paste your eval token"
          value={token}
          onChange={e => setToken(e.target.value)}
        />
      </header>

      <main>
        <section className="chat panel">
          <h2>Chat with Genie</h2>

          <div className="messages">
            {messages.length === 0 && (
              <div className="welcome">
                <h3>What are you craving today?</h3>
                <p>Try: "Find spicy vegetarian food under ₹300"</p>
              </div>
            )}

            {messages.map((m, i) => (
              <div key={i} className={`message ${m.role}`}>
                <strong>{m.role === "user" ? "You" : "Genie"}</strong>
                <p>{m.text}</p>
              </div>
            ))}

            {loading && <div className="message assistant">Genie is thinking...</div>}
          </div>

          {error && <p className="error">{error}</p>}

          <form onSubmit={sendMessage}>
            <input
              value={message}
              onChange={e => setMessage(e.target.value)}
              placeholder={token ? "Tell Genie what you'd like..." : "Enter your eval token first"}
              disabled={!token || loading}
            />
            <button disabled={!token || loading || !message.trim()}>
              Send
            </button>
          </form>
        </section>

        <aside>
          <section className="panel">
            <div className="section-title">
              <h2>🛒 Live Cart</h2>
              <button className="secondary" onClick={refreshCart}>Refresh</button>
            </div>

            {!cart?.items?.length ? (
              <p className="muted">Your cart is empty.</p>
            ) : (
              <>
                {cart.items.map((item, i) => (
                  <div className="cart-item" key={item.dish_id || i}>
                    <span>{item.name} × {item.quantity}</span>
                    <strong>₹{Number(item.price * item.quantity).toFixed(2)}</strong>
                  </div>
                ))}
                <div className="total">
                  <span>Total</span>
                  <strong>₹{Number(cart.total).toFixed(2)}</strong>
                </div>
              </>
            )}
          </section>

          <section className="panel">
            <h2>⚙️ Tool Calls</h2>
            {!trace.length ? (
              <p className="muted">Tool calls will appear here.</p>
            ) : trace.map((t, i) => (
              <div className="tool" key={i}>
                <div>
                  <strong>{t.tool}</strong>
                  <span className={t.success ? "success" : "error"}>
                    {t.success ? "Success" : "Failed"}
                  </span>
                </div>
                <details>
                  <summary>View details</summary>
                  <pre>{t.result}</pre>
                </details>
              </div>
            ))}
          </section>
        </aside>
      </main>
    </div>
  );
}