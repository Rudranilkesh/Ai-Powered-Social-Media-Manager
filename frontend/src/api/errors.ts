import axios from "axios";

export function apiErrorMessage(error: unknown, fallback = "Unable to load this information. Please try again."): string {
    if (axios.isAxiosError(error)) {
        if (error.response?.status === 401) return "Your session could not be verified. Please sign out and sign in again.";
        const message = error.response?.data?.message;
        if (typeof message === "string" && message.trim() && error.response && error.response.status < 500) return message.slice(0, 240);
    }
    return fallback;
}
