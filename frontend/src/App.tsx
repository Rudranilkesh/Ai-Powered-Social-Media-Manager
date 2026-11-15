import { Route, Routes } from "react-router-dom";
import Home from "./pages/Home";
import Login from "./pages/Login";
import Layout from "./components/Layout";
import Accountss from "./pages/Accountss";
import Dashboard from "./pages/Dashboard";
import AiComposer from "./pages/AiComposer";
import Scheduler from "./pages/Scheduler";
import ProtectedRoute from "./components/ProtectedRoute";

export default function App() {
    return (
        <>
            <Routes>
                <Route path="/" element={<Home />} />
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
