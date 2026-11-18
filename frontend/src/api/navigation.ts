export function startOAuth(value: unknown): void {
    if (typeof value !== "string") throw new Error("Invalid connection URL");
    const url = new URL(value);
    if (url.protocol !== "https:" || url.username || url.password) throw new Error("Invalid connection URL");
    window.location.assign(url.href);
}
