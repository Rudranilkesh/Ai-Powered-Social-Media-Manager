import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import type { ReactNode } from "react";
import axios from "axios";
import { useAuthContext } from "../context/auth-context";

function SessionQueries({ children }: { children: ReactNode }) {
    const [client] = useState(() => new QueryClient({ defaultOptions: {
        queries: {
            staleTime: 15000,
            retry: (count, error) => count < 1 && !(axios.isAxiosError(error) && error.response && error.response.status < 500),
        },
        mutations: { retry: false },
    } }));
    useEffect(() => () => { void client.cancelQueries(); client.clear(); }, [client]);
    return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

export default function ApiQueryProvider({ children }: { children: ReactNode }) {
    const { user } = useAuthContext();
    return <SessionQueries key={user?._id ?? "public"}>{children}</SessionQueries>;
}
