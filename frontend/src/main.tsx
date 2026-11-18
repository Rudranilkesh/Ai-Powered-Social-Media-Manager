import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
import App from "./App.tsx";
import { BrowserRouter } from "react-router-dom";
import AuthProvider from "./components/AuthProvider";
import { AuthProvider as AuthContextProvider } from "./context/AuthContext";
import ApiQueryProvider from "./components/ApiQueryProvider";

createRoot(document.getElementById("root")!).render(
    <StrictMode>
        <BrowserRouter>
            <AuthProvider>
                <AuthContextProvider>
                    <ApiQueryProvider>
                        <App />
                    </ApiQueryProvider>
                </AuthContextProvider>
            </AuthProvider>
        </BrowserRouter>
    </StrictMode>
);
