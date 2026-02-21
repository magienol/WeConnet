import { useState } from "react";
import { authenticateODK } from "../../api/odkApi";

const ODKLogin = ({ onAuth }) => {
  const [form, setForm] = useState({ url: "", username: "", password: "" });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const login = async () => {
    setLoading(true);
    setError(null);
    const res = await authenticateODK(form);
    setLoading(false);

    if (res.success) {
      onAuth({ ...form, token: res.token });
    } else {
      setError(res.message || 'Failed to authenticate');
    }
  };

  return (
    <section style={{ margin: '1rem 0' }}>
      <h3>ODK Authentication</h3>
      <div style={{ display: 'flex', gap: '8px', maxWidth: 800 }}>
        <input
          placeholder="ODK URL"
          value={form.url}
          onChange={e => setForm({ ...form, url: e.target.value })}
          style={{ flex: 1 }}
        />
        <input
          placeholder="Username"
          value={form.username}
          onChange={e => setForm({ ...form, username: e.target.value })}
          style={{ width: 220 }}
        />
        <input
          type="password"
          placeholder="Password"
          value={form.password}
          onChange={e => setForm({ ...form, password: e.target.value })}
          style={{ width: 220 }}
        />
        <button onClick={login} disabled={loading} style={{ width: 120 }}>
          {loading ? 'Connecting...' : 'Connect'}
        </button>
      </div>

      {error && (
        <div style={{ marginTop: 8, color: '#b91c1c' }}>
          <strong>Connection Error:</strong> {error}
        </div>
      )}
    </section>
  );
};

export default ODKLogin;
