import axios from "axios";

export const authenticateODK = async ({ url, username, password }) => {
  const auth = btoa(`${username}:${password}`);
  // Try DHIS2 System Proxy first (production). If it fails (e.g., running locally),
  // fall back to a local dev proxy endpoint provided by `server.js`.
  const projectUrl = `${url.replace(/\/$/, '')}/v1/projects`;

  try {
    const resp = await axios.get('/api/system/proxy', {
      params: { url: projectUrl },
      headers: { Authorization: `Basic ${auth}` }
    });

    return { success: true, data: resp.data, token: auth };
  } catch (err) {
    // If system proxy fails, attempt local dev proxy endpoint
    try {
      const serverType = /kobo|kf\.|koboprojects|kobotoolbox/.test(url.toLowerCase()) ? 'kobo' : 'odk';
      const fallbackResp = await axios.post('/api/fetch-forms', { url, username, password, serverType });
      return { success: true, data: fallbackResp.data, token: auth };
    } catch (err2) {
      const message = err2?.response?.data?.error || err?.response?.data?.message || err?.message || 'Connection failed';
      return { success: false, message };
    }
  }
};
