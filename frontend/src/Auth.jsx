
import { useState } from "react";

const API = import.meta.env.VITE_API_URL || "http://localhost:5000";

export default function Auth({ onLogin }) {
  const [mode, setMode] = useState("login");
  const [form, setForm] = useState({
    name: "",
    email: "",
    password: "",
    city: "Chennai",
    address: "",
    dietary: "veg",
    default_budget: 500
  });
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  function update(e) {
    setForm({ ...form, [e.target.name]: e.target.value });
  }

  async function submit(e) {
    e.preventDefault();
    setLoading(true);
    setError("");

    try {
      const response = await fetch(
        `${API}/api/auth/${mode}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            ...form,
            default_budget: Number(form.default_budget),
            allergens: []
          })
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Authentication failed");
      }

      if (!data.token) {
        throw new Error("Authentication response did not contain a token");
      }

      onLogin(data.token);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="auth-page">
      <div className="auth-card">
        <h1>🍲 Twiggy <span>Genie</span></h1>
        <p>Your AI-powered food ordering assistant</p>

        <div className="auth-tabs">
          <button onClick={() => setMode("login")}
            className={mode === "login" ? "" : "secondary"}>
            Login
          </button>
          <button onClick={() => setMode("signup")}
            className={mode === "signup" ? "" : "secondary"}>
            Sign up
          </button>
        </div>

        <form onSubmit={submit} className="auth-form">
          {mode === "signup" && (
            <>
              <input name="name" placeholder="Full name"
                value={form.name} onChange={update} required />
              <input name="city" placeholder="City"
                value={form.city} onChange={update} required />
              <input name="address" placeholder="Delivery address"
                value={form.address} onChange={update} required />
              <select name="dietary" value={form.dietary} onChange={update}>
                <option value="veg">Vegetarian</option>
                <option value="nonveg">Non-vegetarian</option>
                <option value="jain">Jain</option>
                <option value="eggetarian">Eggetarian</option>
              </select>
              <input name="default_budget" type="number" min="1"
                placeholder="Default budget (₹)"
                value={form.default_budget} onChange={update} />
            </>
          )}

          <input name="email" type="email" placeholder="Email"
            value={form.email} onChange={update} required />

          <input name="password" type="password" placeholder="Password"
            value={form.password} onChange={update} required />

          {error && <p className="error">{error}</p>}

          <button disabled={loading}>
            {loading ? "Please wait..." :
              mode === "login" ? "Login" : "Create account"}
          </button>
        </form>
      </div>
    </div>
  );
}
