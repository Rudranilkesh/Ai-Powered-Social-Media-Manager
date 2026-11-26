import axios from "axios";

const configuredBaseURL = import.meta.env?.VITE_API_BASE_URL || "/api";

function apiURL(baseURL: string, origin: string) {
    const url = new URL(baseURL, origin);
    if (!["http:", "https:"].includes(url.protocol) || url.username || url.password || url.search || url.hash) throw new Error("Invalid API base URL");
    if (url.protocol === "http:" && !["localhost", "127.0.0.1", "[::1]"].includes(url.hostname)) throw new Error("The API must use HTTPS outside local development");
    url.pathname = url.pathname.replace(/\/+$/, "") || "/api";
    return url;
}

export function createAuthenticatedApi(getToken: () => Promise<string | null>, baseURL = configuredBaseURL, origin = window.location.origin) {
    const trusted = apiURL(baseURL, origin);
    const client = axios.create({ baseURL: trusted.href.replace(/\/$/, ""), timeout: 150000, withCredentials: false });
    const defaultAdapters = client.defaults.adapter;
    client.defaults.adapter = config => axios.getAdapter(config.responseType === "stream" ? "fetch" : defaultAdapters, config)(config);
    client.interceptors.request.use(async config => {
        const target = new URL(client.getUri(config), origin);
        if (target.origin !== trusted.origin || target.username || target.password ||
            (target.pathname !== trusted.pathname && !target.pathname.startsWith(`${trusted.pathname}/`))) {
            throw new Error("Refusing to send an authentication token outside the API");
        }
        const token = await getToken();
        if (!token) throw new Error("Sign in to continue");
        config.headers.set("Authorization", `Bearer ${token}`);
        return config;
    });
    return client;
}

// Public client. Authenticated requests use the scoped client from useAuthContext().
const api = axios.create({ baseURL: apiURL(configuredBaseURL, window.location.origin).href.replace(/\/$/, ""), timeout: 150000, withCredentials: false });
export default api;
