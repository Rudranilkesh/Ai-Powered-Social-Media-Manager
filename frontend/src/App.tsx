import { Navigate, Route, Routes, useLocation } from "react-router-dom";
import Billing from "./pages/Billing";
import Home from "./pages/Home";
import Login from "./pages/Login";
import Layout from "./components/Layout";
import Accountss from "./pages/Accountss";
import Dashboard from "./pages/Dashboard";
import AiComposer from "./pages/AiComposer";
import Scheduler from "./pages/Scheduler";
import PostInsights from "./pages/PostInsights";
import ComposePost from "./pages/ComposePost";
import ProtectedRoute from "./components/ProtectedRoute";
import AppToaster from "./components/AppToaster";

function RedirectDrafts() {
    const { search } = useLocation();
    return <Navigate replace to={{ pathname: "/compose", search }} />;
}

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
                        <Route path="/insights" element={<PostInsights />} />
                        <Route path="/compose" element={<ComposePost />} />
                        <Route path="/drafts" element={<RedirectDrafts />} />
                        <Route path="/ai-composer" element={<AiComposer />} />
                    </Route>
                </Route>
            </Routes>
        </>
    );
}
