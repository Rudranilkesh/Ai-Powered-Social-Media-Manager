import { Route, Routes } from "react-router-dom";
import Billing from "./pages/Billing";
import Home from "./pages/Home";
import Login from "./pages/Login";
import Layout from "./components/Layout";
import Accountss from "./pages/Accountss";
import Dashboard from "./pages/Dashboard";
import AiComposer from "./pages/AiComposer";
import Scheduler from "./pages/Scheduler";
import ProtectedRoute from "./components/ProtectedRoute";
import AppToaster from "./components/AppToaster";

export default function App() {
    return (
        <>
            <AppToaster />
            <Routes>
                <Route path="/" element={<Home />} />
                <Route path="/billing" element={<Billing />} />
                <Route path="/login/*" element={<Login />} />
                <Route path="/signup/*" element={<Login mode="sign-up" />} />
                <Route element={<ProtectedRoute />}>
                    <Route element={<Layout />}>
                        <Route path="/dashboard" element={<Dashboard />} />
                        <Route path="/accounts" element={<Accountss />} />
                        <Route path="/scheduler" element={<Scheduler />} />
                        <Route path="/ai-composer" element={<AiComposer />} />
                    </Route>
                </Route>
            </Routes>
        </>
    );
}
